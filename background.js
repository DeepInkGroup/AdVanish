importScripts("lib/storage.js");

const tabBlockCounts = new Map(); // tabId -> count blocked on current page

const BADGE_COLOR = "#10B981";
let showBadgeSetting = true;

chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });

AdVanish.getSettings().then((settings) => {
  showBadgeSetting = settings.showBadge !== false;
});

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await AdVanish.getSettings();
  await AdVanish.setSettings(settings); // ensures defaults are persisted
  showBadgeSetting = settings.showBadge !== false;
  rebuildDynamicRules(settings);
  ensureFilterAlarm(settings);
});

chrome.runtime.onStartup.addListener(async () => {
  const settings = await AdVanish.getSettings();
  showBadgeSetting = settings.showBadge !== false;
  rebuildDynamicRules(settings);
  ensureFilterAlarm(settings);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-blocking") return;
  const settings = await AdVanish.getSettings();
  await AdVanish.setSettings({ enabled: !settings.enabled });
});

function hostnameFromUrl(url) {
  try {
    return new URL(url).hostname;
  } catch (e) {
    return "";
  }
}

function bumpBadge(tabId, delta) {
  if (tabId === undefined || tabId < 0) return;
  const current = (tabBlockCounts.get(tabId) || 0) + delta;
  tabBlockCounts.set(tabId, current);
  const text = showBadgeSetting && current > 0 ? String(current) : "";
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
}

// Approximate network-level block counting: declarativeNetRequest doesn't report which
// rule matched in a published (packed) extension, so instead we watch for requests that
// fail with ERR_BLOCKED_BY_CLIENT — Chrome's error for "cancelled by an extension" — which
// is what a declarativeNetRequest block produces. This works in both dev and store builds.
chrome.webRequest.onErrorOccurred.addListener(
  async (details) => {
    if (details.error !== "net::ERR_BLOCKED_BY_CLIENT") return;
    const hostname = hostnameFromUrl(details.url);
    await AdVanish.recordBlocked(hostname || "unknown", 1);
    bumpBadge(details.tabId, 1);
  },
  { urls: ["<all_urls>"] }
);

// DOM-level blocks reported by content scripts (skip-button clicks, hidden ad elements, muted ad breaks)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (message?.type === "AD_BLOCKED") {
      const hostname = hostnameFromUrl(sender.tab?.url || "");
      await AdVanish.recordBlocked(hostname || "unknown", message.amount || 1);
      bumpBadge(sender.tab?.id, message.amount || 1);
      sendResponse({ ok: true });
    } else if (message?.type === "GET_TAB_COUNT") {
      sendResponse({ count: tabBlockCounts.get(message.tabId) || 0 });
    } else if (message?.type === "SETTINGS_CHANGED") {
      const settings = await AdVanish.getSettings();
      rebuildDynamicRules(settings);
      sendResponse({ ok: true });
    } else if (message?.type === "RESET_STATS") {
      await chrome.storage.local.set(AdVanish.STATS_DEFAULTS);
      sendResponse({ ok: true });
    } else if (message?.type === "UPDATE_FILTER_LIST_NOW") {
      const settings = await AdVanish.getSettings();
      const result = await updateRemoteFilterList(settings.remoteFilterListUrl);
      sendResponse(result);
    }
  })();
  return true; // keep the message channel open for the async response
});

// Reset the per-page badge counter whenever a tab navigates to a new top-level page
chrome.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId !== 0) return;
  tabBlockCounts.set(details.tabId, 0);
  chrome.action.setBadgeText({ tabId: details.tabId, text: "" }).catch(() => {});
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabBlockCounts.delete(tabId);
});

// Keep declarativeNetRequest dynamic rules (whitelist allow-rules + custom block rules) in sync with settings.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync") return;
  if (changes.whitelist || changes.customRules || changes.blacklist || changes.enabled) {
    AdVanish.getSettings().then(rebuildDynamicRules);
  }
  if (changes.showBadge) {
    showBadgeSetting = changes.showBadge.newValue !== false;
    tabBlockCounts.forEach((count, tabId) => {
      const text = showBadgeSetting && count > 0 ? String(count) : "";
      chrome.action.setBadgeText({ tabId, text }).catch(() => {});
    });
  }
  if (changes.remoteFilterListUrl) {
    AdVanish.getSettings().then(ensureFilterAlarm);
  }
});

const WHITELIST_RULE_ID_BASE = 20000;
const CUSTOM_RULE_ID_BASE = 30000;
const BLACKLIST_RULE_ID_BASE = 40000;
const REMOTE_RULE_ID_BASE = 50000;
const MAX_REMOTE_DOMAINS = 3000;
const FILTER_ALARM_NAME = "advanish-filter-update";

async function ensureFilterAlarm(settings) {
  if (settings.remoteFilterListUrl) {
    chrome.alarms.create(FILTER_ALARM_NAME, { periodInMinutes: 1440 });
  } else {
    chrome.alarms.clear(FILTER_ALARM_NAME);
  }
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== FILTER_ALARM_NAME) return;
  const settings = await AdVanish.getSettings();
  if (settings.remoteFilterListUrl) updateRemoteFilterList(settings.remoteFilterListUrl);
});

// Accepts plain domain-per-line lists, hosts-file format ("0.0.0.0 domain.com"), and
// simple Adblock-style "||domain.com^" lines. Anything else (cosmetic rules, regex,
// exception rules, etc.) is intentionally ignored rather than guessed at.
function parseFilterListText(text) {
  const domains = new Set();
  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("!")) continue;

    let domain = null;
    const hostsMatch = line.match(/^(?:0\.0\.0\.0|127\.0\.0\.1)\s+([^\s#]+)/);
    const abpMatch = line.match(/^\|\|([a-z0-9.-]+)\^?$/i);
    if (hostsMatch) domain = hostsMatch[1];
    else if (abpMatch) domain = abpMatch[1];
    else if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(line)) domain = line;

    if (domain) {
      domain = domain.toLowerCase().replace(/^www\./, "");
      if (domain !== "localhost" && domain !== "local") domains.add(domain);
    }
    if (domains.size >= MAX_REMOTE_DOMAINS) break;
  }
  return Array.from(domains);
}

async function updateRemoteFilterList(url) {
  if (!url) return { ok: false, error: "No URL configured" };
  await AdVanish.setRemoteFilterList({ remoteFilterLastAttempt: Date.now() });
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.length > 5_000_000) throw new Error("List too large (over 5 MB)");
    const domains = parseFilterListText(text);
    if (!domains.length) throw new Error("No valid domains found in that list");

    await AdVanish.setRemoteFilterList({
      remoteFilterDomains: domains,
      remoteFilterLastUpdated: Date.now(),
      remoteFilterLastError: "",
      remoteFilterSourceUrl: url,
    });
    const settings = await AdVanish.getSettings();
    await rebuildDynamicRules(settings);
    return { ok: true, count: domains.length };
  } catch (err) {
    const message = String(err?.message || err);
    await AdVanish.setRemoteFilterList({ remoteFilterLastError: message });
    return { ok: false, error: message };
  }
}

// rebuildDynamicRules can be triggered from several places in quick succession
// (onInstalled, onStartup, the SETTINGS_CHANGED message, and storage.onChanged all fire
// around the same time on install/reload). Each run does a read-then-write against
// chrome.declarativeNetRequest, so overlapping runs race and Chrome throws "Rule with id
// ... does not have a unique ID". Queue every call so only one runs at a time.
let rebuildQueue = Promise.resolve();
function rebuildDynamicRules(settings) {
  rebuildQueue = rebuildQueue.then(() => applyDynamicRules(settings)).catch((err) => {
    console.error("Ad Vanish: failed to rebuild dynamic rules", err);
  });
  return rebuildQueue;
}

async function applyDynamicRules(settings) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);

  const addRules = [];

  if (settings.enabled) {
    (settings.whitelist || []).forEach((domain, i) => {
      addRules.push({
        id: WHITELIST_RULE_ID_BASE + i,
        priority: 2,
        action: { type: "allow" },
        condition: { requestDomains: [domain] },
      });
    });

    (settings.customRules || []).forEach((rule, i) => {
      addRules.push({
        id: CUSTOM_RULE_ID_BASE + i,
        priority: 1,
        action: { type: "block" },
        condition: {
          urlFilter: rule.pattern,
          resourceTypes: ["script", "xmlhttprequest", "image", "media", "sub_frame", "ping", "other"],
        },
      });
    });

    const remote = await AdVanish.getRemoteFilterList();
    (remote.remoteFilterDomains || []).forEach((domain, i) => {
      addRules.push({
        id: REMOTE_RULE_ID_BASE + i,
        priority: 1,
        action: { type: "block" },
        condition: {
          requestDomains: [domain],
          resourceTypes: ["script", "xmlhttprequest", "image", "media", "sub_frame", "ping", "other"],
        },
      });
    });
  }

  // Blacklisted sites are fully blocked regardless of the master ad-blocking switch.
  (settings.blacklist || []).forEach((domain, i) => {
    addRules.push({
      id: BLACKLIST_RULE_ID_BASE + i,
      priority: 3,
      action: { type: "block" },
      condition: { requestDomains: [domain], resourceTypes: ["main_frame"] },
    });
  });

  // Safety margin under Chrome's ~5000 dynamic-rule quota, in case the remote list plus
  // a large user-managed whitelist/blacklist/custom-rules set ever adds up close to it.
  if (addRules.length > 4900) addRules.length = 4900;

  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });

  // Master on/off switch: toggle the entire static ruleset.
  await chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds: settings.enabled ? ["ads_ruleset"] : [],
    disableRulesetIds: settings.enabled ? [] : ["ads_ruleset"],
  });
}
