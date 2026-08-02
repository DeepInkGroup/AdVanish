(async function () {
  const enabledToggle = document.getElementById("enabledToggle");
  const notifToggle = document.getElementById("notifToggle");
  const darkModeToggle = document.getElementById("darkModeToggle");
  const badgeToggle = document.getElementById("badgeToggle");
  const adImagesToggle = document.getElementById("adImagesToggle");
  const cookieBannerToggle = document.getElementById("cookieBannerToggle");
  const openShortcuts = document.getElementById("openShortcuts");
  const statTotal = document.getElementById("statTotal");
  const statToday = document.getElementById("statToday");
  const statSites = document.getElementById("statSites");
  const topDomains = document.getElementById("topDomains");
  const resetStats = document.getElementById("resetStats");
  const whitelistInput = document.getElementById("whitelistInput");
  const addWhitelist = document.getElementById("addWhitelist");
  const whitelistList = document.getElementById("whitelistList");
  const whitelistSearch = document.getElementById("whitelistSearch");
  const blacklistInput = document.getElementById("blacklistInput");
  const addBlacklist = document.getElementById("addBlacklist");
  const blacklistList = document.getElementById("blacklistList");
  const blacklistSearch = document.getElementById("blacklistSearch");
  const customInput = document.getElementById("customInput");
  const addCustom = document.getElementById("addCustom");
  const customList = document.getElementById("customList");
  const remoteFilterInput = document.getElementById("remoteFilterInput");
  const saveRemoteFilter = document.getElementById("saveRemoteFilter");
  const updateRemoteFilter = document.getElementById("updateRemoteFilter");
  const removeRemoteFilter = document.getElementById("removeRemoteFilter");
  const remoteFilterStatus = document.getElementById("remoteFilterStatus");
  const exportBtn = document.getElementById("exportBtn");
  const importBtn = document.getElementById("importBtn");
  const importFile = document.getElementById("importFile");
  const importStatus = document.getElementById("importStatus");

  function notifySettingsChanged() {
    chrome.runtime.sendMessage({ type: "SETTINGS_CHANGED" });
  }

  function applyTheme(darkMode) {
    document.documentElement.setAttribute("data-theme", darkMode ? "dark" : "light");
  }

  function filterChipList(listEl, query) {
    const q = query.trim().toLowerCase();
    Array.from(listEl.children).forEach((li) => {
      const text = li.textContent.toLowerCase();
      li.style.display = !q || text.includes(q) ? "" : "none";
    });
  }

  function cleanDomain(value) {
    return value
      .trim()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "")
      .toLowerCase();
  }

  async function renderRemoteFilterStatus() {
    const remote = await AdVanish.getRemoteFilterList();
    if (!remote.remoteFilterSourceUrl && !remoteFilterInput.value) {
      remoteFilterStatus.textContent = "Not configured.";
    } else if (remote.remoteFilterLastError) {
      const lastGood = remote.remoteFilterLastUpdated
        ? `last successful update ${new Date(remote.remoteFilterLastUpdated).toLocaleString()}`
        : "never updated successfully";
      remoteFilterStatus.textContent = `Error: ${remote.remoteFilterLastError} (${lastGood})`;
    } else if (remote.remoteFilterLastUpdated) {
      remoteFilterStatus.textContent = `${remote.remoteFilterDomains.length} domains loaded — last updated ${new Date(remote.remoteFilterLastUpdated).toLocaleString()}`;
    } else {
      remoteFilterStatus.textContent = "Configured, not updated yet — click \"Update now\".";
    }
  }

  async function renderStats() {
    const stats = await AdVanish.getStats();
    statTotal.textContent = stats.totalBlocked || 0;
    statToday.textContent = stats.todayBlocked || 0;
    const domains = Object.entries(stats.perDomain || {}).sort((a, b) => b[1] - a[1]);
    statSites.textContent = domains.length;
    topDomains.innerHTML = "";
    domains.slice(0, 5).forEach(([domain, count]) => {
      const li = document.createElement("li");
      li.textContent = `${domain} — ${count} blocked`;
      topDomains.appendChild(li);
    });
  }

  async function renderSettings() {
    const settings = await AdVanish.getSettings();
    enabledToggle.checked = !!settings.enabled;
    notifToggle.checked = !!settings.notifications;
    darkModeToggle.checked = !!settings.darkMode;
    badgeToggle.checked = settings.showBadge !== false;
    adImagesToggle.checked = settings.blockAdImages !== false;
    cookieBannerToggle.checked = !!settings.hideCookieBanners;
    remoteFilterInput.value = settings.remoteFilterListUrl || "";
    applyTheme(settings.darkMode);

    whitelistList.innerHTML = "";
    (settings.whitelist || []).forEach((domain) => {
      const li = document.createElement("li");
      li.innerHTML = `<span>${domain}</span>`;
      const btn = document.createElement("button");
      btn.className = "chip-remove";
      btn.textContent = "×";
      btn.addEventListener("click", async () => {
        const s = await AdVanish.getSettings();
        await AdVanish.setSettings({ whitelist: (s.whitelist || []).filter((d) => d !== domain) });
        notifySettingsChanged();
        renderSettings();
      });
      li.appendChild(btn);
      whitelistList.appendChild(li);
    });
    filterChipList(whitelistList, whitelistSearch.value);

    blacklistList.innerHTML = "";
    (settings.blacklist || []).forEach((domain) => {
      const li = document.createElement("li");
      li.innerHTML = `<span>${domain}</span>`;
      const btn = document.createElement("button");
      btn.className = "chip-remove";
      btn.textContent = "×";
      btn.addEventListener("click", async () => {
        const s = await AdVanish.getSettings();
        await AdVanish.setSettings({ blacklist: (s.blacklist || []).filter((d) => d !== domain) });
        notifySettingsChanged();
        renderSettings();
      });
      li.appendChild(btn);
      blacklistList.appendChild(li);
    });
    filterChipList(blacklistList, blacklistSearch.value);

    customList.innerHTML = "";
    (settings.customRules || []).forEach((rule, idx) => {
      const li = document.createElement("li");
      li.innerHTML = `<span>${rule.pattern}</span>`;
      const btn = document.createElement("button");
      btn.className = "chip-remove";
      btn.textContent = "×";
      btn.addEventListener("click", async () => {
        const s = await AdVanish.getSettings();
        const rules = [...(s.customRules || [])];
        rules.splice(idx, 1);
        await AdVanish.setSettings({ customRules: rules });
        notifySettingsChanged();
        renderSettings();
      });
      li.appendChild(btn);
      customList.appendChild(li);
    });
  }

  enabledToggle.addEventListener("change", async () => {
    await AdVanish.setSettings({ enabled: enabledToggle.checked });
    notifySettingsChanged();
  });

  notifToggle.addEventListener("change", async () => {
    await AdVanish.setSettings({ notifications: notifToggle.checked });
  });

  darkModeToggle.addEventListener("change", async () => {
    await AdVanish.setSettings({ darkMode: darkModeToggle.checked });
    applyTheme(darkModeToggle.checked);
    notifySettingsChanged();
  });

  badgeToggle.addEventListener("change", async () => {
    await AdVanish.setSettings({ showBadge: badgeToggle.checked });
    notifySettingsChanged();
  });

  adImagesToggle.addEventListener("change", async () => {
    await AdVanish.setSettings({ blockAdImages: adImagesToggle.checked });
    notifySettingsChanged();
  });

  cookieBannerToggle.addEventListener("change", async () => {
    await AdVanish.setSettings({ hideCookieBanners: cookieBannerToggle.checked });
    notifySettingsChanged();
  });

  openShortcuts.addEventListener("click", () => {
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  });

  addWhitelist.addEventListener("click", async () => {
    const domain = cleanDomain(whitelistInput.value);
    if (!domain) return;
    const settings = await AdVanish.getSettings();
    const whitelist = settings.whitelist || [];
    if (!whitelist.includes(domain)) {
      await AdVanish.setSettings({ whitelist: [...whitelist, domain] });
      notifySettingsChanged();
    }
    whitelistInput.value = "";
    renderSettings();
  });
  whitelistInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addWhitelist.click();
  });
  whitelistSearch.addEventListener("input", () => filterChipList(whitelistList, whitelistSearch.value));

  addBlacklist.addEventListener("click", async () => {
    const domain = cleanDomain(blacklistInput.value);
    if (!domain) return;
    const settings = await AdVanish.getSettings();
    const blacklist = settings.blacklist || [];
    if (!blacklist.includes(domain)) {
      await AdVanish.setSettings({ blacklist: [...blacklist, domain] });
      notifySettingsChanged();
    }
    blacklistInput.value = "";
    renderSettings();
  });
  blacklistInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addBlacklist.click();
  });
  blacklistSearch.addEventListener("input", () => filterChipList(blacklistList, blacklistSearch.value));

  addCustom.addEventListener("click", async () => {
    const pattern = customInput.value.trim();
    if (!pattern) return;
    const settings = await AdVanish.getSettings();
    const customRules = settings.customRules || [];
    customRules.push({ pattern });
    await AdVanish.setSettings({ customRules });
    notifySettingsChanged();
    customInput.value = "";
    renderSettings();
  });
  customInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addCustom.click();
  });

  async function triggerFilterUpdate() {
    const url = remoteFilterInput.value.trim();
    if (!url) {
      remoteFilterStatus.textContent = "Enter a URL first.";
      return;
    }
    await AdVanish.setSettings({ remoteFilterListUrl: url });
    remoteFilterStatus.textContent = "Updating…";
    chrome.runtime.sendMessage({ type: "UPDATE_FILTER_LIST_NOW" }, (result) => {
      if (chrome.runtime.lastError) {
        remoteFilterStatus.textContent = `Error: ${chrome.runtime.lastError.message}`;
        return;
      }
      if (result?.ok) {
        remoteFilterStatus.textContent = `${result.count} domains loaded — last updated ${new Date().toLocaleString()}`;
      } else {
        renderRemoteFilterStatus();
      }
    });
  }

  saveRemoteFilter.addEventListener("click", triggerFilterUpdate);
  updateRemoteFilter.addEventListener("click", triggerFilterUpdate);

  removeRemoteFilter.addEventListener("click", async () => {
    await AdVanish.setSettings({ remoteFilterListUrl: "" });
    await chrome.storage.local.set(AdVanish.REMOTE_FILTER_DEFAULTS);
    notifySettingsChanged();
    remoteFilterInput.value = "";
    renderRemoteFilterStatus();
  });

  resetStats.addEventListener("click", async () => {
    chrome.runtime.sendMessage({ type: "RESET_STATS" }, () => renderStats());
  });

  exportBtn.addEventListener("click", async () => {
    const settings = await AdVanish.getSettings();
    const stats = await AdVanish.getStats();
    const blob = new Blob([JSON.stringify({ settings, stats }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ad-vanish-settings.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  importBtn.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", async () => {
    const file = importFile.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (data.settings) await AdVanish.setSettings(data.settings);
      if (data.stats) await chrome.storage.local.set(data.stats);
      notifySettingsChanged();
      importStatus.textContent = "Settings imported successfully.";
      renderSettings();
      renderStats();
      renderRemoteFilterStatus();
    } catch (e) {
      importStatus.textContent = "Import failed: invalid file.";
    }
    importFile.value = "";
  });

  await renderSettings();
  await renderStats();
  await renderRemoteFilterStatus();
})();
