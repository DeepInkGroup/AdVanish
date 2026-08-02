// Shared storage/settings helpers used by background, content scripts, popup and options.
// Loaded as a plain classic script (no ES module syntax) so it works as a content script too.

const AdVanish = (() => {
  const DEFAULTS = {
    enabled: true,
    notifications: true,
    darkMode: false,      // manual dark theme override for the popup and settings page
    showBadge: true,       // show the blocked-ads count on the toolbar icon
    whitelist: [],       // array of hostnames where blocking is paused
    blacklist: [],        // array of hostnames that are fully blocked (site won't load)
    customRules: [],      // array of { id, pattern } custom domain/urlFilter blocks
  };

  const STATS_DEFAULTS = {
    totalBlocked: 0,
    todayBlocked: 0,
    todayKey: "",
    perDomain: {},        // { hostname: count }
  };

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  async function getSettings() {
    const stored = await chrome.storage.sync.get(DEFAULTS);
    return stored;
  }

  async function setSettings(partial) {
    await chrome.storage.sync.set(partial);
  }

  async function getStats() {
    const stored = await chrome.storage.local.get(STATS_DEFAULTS);
    if (stored.todayKey !== todayKey()) {
      stored.todayKey = todayKey();
      stored.todayBlocked = 0;
      await chrome.storage.local.set({ todayKey: stored.todayKey, todayBlocked: 0 });
    }
    return stored;
  }

  async function recordBlocked(hostname, amount = 1) {
    const stats = await getStats();
    stats.totalBlocked += amount;
    stats.todayBlocked += amount;
    stats.perDomain[hostname] = (stats.perDomain[hostname] || 0) + amount;
    await chrome.storage.local.set(stats);
    return stats;
  }

  function isWhitelisted(hostname, whitelist) {
    if (!hostname || !whitelist || !whitelist.length) return false;
    return whitelist.some((w) => hostname === w || hostname.endsWith(`.${w}`));
  }

  return { getSettings, setSettings, getStats, recordBlocked, isWhitelisted, DEFAULTS, STATS_DEFAULTS, todayKey };
})();
