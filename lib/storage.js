// Shared storage/settings helpers used by background, content scripts, popup and options.
// Loaded as a plain classic script (no ES module syntax) so it works as a content script too.

const AdVanish = (() => {
  const DEFAULTS = {
    enabled: true,
    notifications: true,
    darkMode: false,      // manual dark theme override for the popup and settings page
    showBadge: true,       // show the blocked-ads count on the toolbar icon
    blockAdImages: true,   // hide standalone <img> ads and broken images left by blocked ad requests
    hideCookieBanners: false, // experimental: hide common cookie-consent banners
    whitelist: [],       // array of hostnames where blocking is paused
    blacklist: [],        // array of hostnames that are fully blocked (site won't load)
    customRules: [],      // array of { id, pattern } custom domain/urlFilter blocks
    remoteFilterListUrl: "", // optional URL of an auto-updating domain block list
  };

  // The parsed remote filter list itself lives in chrome.storage.local (not sync) since it
  // can hold thousands of domains, far past chrome.storage.sync's per-item/total quota.
  const REMOTE_FILTER_DEFAULTS = {
    remoteFilterDomains: [],
    remoteFilterLastUpdated: 0,
    remoteFilterLastAttempt: 0,
    remoteFilterLastError: "",
    remoteFilterSourceUrl: "",
  };

  async function getRemoteFilterList() {
    return chrome.storage.local.get(REMOTE_FILTER_DEFAULTS);
  }

  async function setRemoteFilterList(partial) {
    await chrome.storage.local.set(partial);
  }

  // Hostnames of known ad-image servers, reused by content scripts to catch standalone
  // <img> ads that aren't wrapped in a recognizable ad container.
  const AD_IMAGE_HOST_PATTERN = /doubleclick\.net|googlesyndication\.com|amazon-adsystem\.com|adnxs\.com|rubiconproject\.com|pubmatic\.com|openx\.net|casalemedia\.com|criteo\.(net|com)|taboola\.com|outbrain\.com|adzerk\.net|flashtalking\.com|moatads\.com|2mdn\.net|adsafeprotected\.com|adform\.net|smartadserver\.com/i;

  function isAdImageUrl(src) {
    return !!src && AD_IMAGE_HOST_PATTERN.test(src);
  }

  function isAdImageElement(img) {
    if (isAdImageUrl(img.currentSrc || img.src)) return true;
    const alt = (img.alt || "").toLowerCase();
    return alt.includes("advertisement") || alt === "ad" || alt.includes("sponsored");
  }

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

  return {
    getSettings,
    setSettings,
    getStats,
    recordBlocked,
    isWhitelisted,
    isAdImageUrl,
    isAdImageElement,
    getRemoteFilterList,
    setRemoteFilterList,
    DEFAULTS,
    STATS_DEFAULTS,
    REMOTE_FILTER_DEFAULTS,
    todayKey,
  };
})();
