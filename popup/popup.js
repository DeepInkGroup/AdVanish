(async function () {
  const masterToggle = document.getElementById("masterToggle");
  const siteToggle = document.getElementById("siteToggle");
  const siteDomain = document.getElementById("siteDomain");
  const siteStatus = document.getElementById("siteStatus");
  const siteCard = document.querySelector(".site-card");
  const statPage = document.getElementById("statPage");
  const statToday = document.getElementById("statToday");
  const statTotal = document.getElementById("statTotal");
  const openOptions = document.getElementById("openOptions");
  const versionTag = document.getElementById("versionTag");

  versionTag.textContent = `V ${chrome.runtime.getManifest().version}`;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let hostname = "";
  try {
    hostname = tab?.url ? new URL(tab.url).hostname : "";
  } catch (e) {}

  siteDomain.textContent = hostname || "This page";

  async function render() {
    const settings = await AdVanish.getSettings();
    const stats = await AdVanish.getStats();

    document.documentElement.setAttribute("data-theme", settings.darkMode ? "dark" : "light");

    masterToggle.checked = !!settings.enabled;

    const whitelisted = AdVanish.isWhitelisted(hostname, settings.whitelist);
    siteToggle.checked = settings.enabled && !whitelisted;
    siteToggle.disabled = !settings.enabled || !hostname;
    siteCard.classList.toggle("disabled", !settings.enabled || !hostname);

    if (!hostname) {
      siteStatus.textContent = "Not available on this page";
    } else if (!settings.enabled) {
      siteStatus.textContent = "Ad Vanish is turned off";
    } else if (whitelisted) {
      siteStatus.textContent = "Paused on this site";
    } else {
      siteStatus.textContent = "Protecting this site";
    }

    statToday.textContent = stats.todayBlocked || 0;
    statTotal.textContent = stats.totalBlocked || 0;

    if (tab?.id !== undefined) {
      chrome.runtime.sendMessage({ type: "GET_TAB_COUNT", tabId: tab.id }, (res) => {
        statPage.textContent = res?.count || 0;
      });
    }
  }

  masterToggle.addEventListener("change", async () => {
    await AdVanish.setSettings({ enabled: masterToggle.checked });
    chrome.runtime.sendMessage({ type: "SETTINGS_CHANGED" });
    await render();
  });

  siteToggle.addEventListener("change", async () => {
    if (!hostname) return;
    const settings = await AdVanish.getSettings();
    let whitelist = settings.whitelist || [];
    if (siteToggle.checked) {
      whitelist = whitelist.filter((w) => w !== hostname);
    } else if (!whitelist.includes(hostname)) {
      whitelist = [...whitelist, hostname];
    }
    await AdVanish.setSettings({ whitelist });
    chrome.runtime.sendMessage({ type: "SETTINGS_CHANGED" });
    await render();
    if (tab?.id !== undefined) chrome.tabs.reload(tab.id);
  });

  openOptions.addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });

  await render();
})();
