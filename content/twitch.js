// Twitch-specific ad blocking: hides banner/display ads and mutes the player during video ad breaks
// (Twitch stitches stream ads into the video itself, so they can't be removed — only muted/hidden).
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

  const DISPLAY_AD_SELECTORS = [
    ".tw-ad",
    '[data-a-target="top-nav-ad-banner"]',
    '[data-test-selector="ax-overlay"]',
    '[class*="ad-banner"]',
    ".communities-ad",
  ];

  let blockedThisLoad = 0;
  let reportTimer = null;
  function reportBlocked(amount) {
    blockedThisLoad += amount;
    clearTimeout(reportTimer);
    reportTimer = setTimeout(() => {
      chrome.runtime.sendMessage({ type: "AD_BLOCKED", amount: blockedThisLoad }).catch(() => {});
      blockedThisLoad = 0;
    }, 400);
  }

  const style = document.createElement("style");
  style.textContent = `${DISPLAY_AD_SELECTORS.join(",\n")} { display: none !important; }`;
  document.documentElement.appendChild(style);

  function sweepDisplayAds(root) {
    let found = 0;
    DISPLAY_AD_SELECTORS.forEach((selector) => {
      root.querySelectorAll?.(selector).forEach((el) => {
        if (!el.dataset.advanishHidden) {
          el.dataset.advanishHidden = "1";
          el.style.setProperty("display", "none", "important");
          found++;
        }
      });
    });
    return found;
  }

  let mutedForAd = false;
  let savedVolume = null;
  function handleVideoAdState() {
    const video = document.querySelector("video");
    if (!video) return;

    const adIndicator = document.querySelector(
      '[data-a-target="video-ad-countdown"], [data-a-target="video-ad-label"]'
    );

    if (adIndicator) {
      if (!mutedForAd) {
        mutedForAd = true;
        savedVolume = video.volume;
        video.muted = true;
        reportBlocked(1);
      }
    } else if (mutedForAd) {
      mutedForAd = false;
      video.muted = false;
      if (savedVolume !== null) video.volume = savedVolume;
    }
  }

  const initialHidden = sweepDisplayAds(document);
  if (initialHidden) reportBlocked(initialHidden);

  const observer = new MutationObserver((mutations) => {
    let hidden = 0;
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        hidden += sweepDisplayAds(node);
      });
    }
    if (hidden) reportBlocked(hidden);
    handleVideoAdState();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  setInterval(handleVideoAdState, 300);
})();
