// SoundCloud-specific ad blocking: hides banner/companion ads and mutes + skips past
// audio ad breaks between tracks (SoundCloud stitches ad audio into the same player).
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

  const DISPLAY_AD_SELECTORS = [
    ".adsWrapper",
    ".companionAd",
    '[class*="AdBanner"]',
    '[id*="ad-container"]',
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
  let lastSkipAttempt = 0;
  function handleAudioAdState() {
    const adOverlay = document.querySelector(".playbackSoundBadge__adOverlay, .audioAdsWrapper");
    const media = document.querySelectorAll("audio, video");

    if (adOverlay) {
      if (!mutedForAd) {
        mutedForAd = true;
        reportBlocked(1);
      }
      media.forEach((el) => (el.muted = true));

      // Best-effort: nudge to the next track so the ad break is skipped quickly.
      const now = Date.now();
      if (now - lastSkipAttempt > 2000) {
        lastSkipAttempt = now;
        const nextBtn = document.querySelector('.skipControl__next, [title="Skip"]');
        nextBtn?.click();
      }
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
