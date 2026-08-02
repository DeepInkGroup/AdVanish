// Deezer-specific ad blocking: hides banner/companion ad slots and mutes audio during ad
// breaks. Deezer's web player DOM isn't publicly documented, so this leans on a resilient
// text heuristic (checking the now-playing area for "advertisement"/"publicité") rather
// than brittle exact class names.
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

  const DISPLAY_AD_SELECTORS = [
    "#ad_container",
    ".ads-container",
    '[class*="AdBanner"]',
    '[id*="google_ads"]',
    "ins.adsbygoogle",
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
  function handleAudioAdState() {
    const player = document.querySelector('[class*="Player"], [class*="player"]');
    const isAd = !!player && /advertisement|publicit[ée]/i.test(player.textContent || "");
    const media = document.querySelectorAll("audio, video");

    if (isAd) {
      if (!mutedForAd) {
        mutedForAd = true;
        reportBlocked(1);
      }
      media.forEach((el) => (el.muted = true));
    } else if (mutedForAd) {
      mutedForAd = false;
      media.forEach((el) => (el.muted = false));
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
    handleAudioAdState();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  setInterval(handleAudioAdState, 500);
})();
