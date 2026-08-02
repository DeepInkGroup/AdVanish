// SoundCloud-specific ad blocking: hides banner/companion ads and mutes + skips past
// audio ad breaks between tracks (SoundCloud stitches ad audio into the same player).
// SoundCloud's class names are hashed/change over time, so ad-break detection combines
// several signals (known/likely class fragments, ARIA labels, and a text heuristic on the
// now-playing bar) rather than relying on one exact selector.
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

  const AD_STATE_SELECTORS = [
    ".playbackSoundBadge__adOverlay",
    ".audioAdsWrapper",
    '[class*="adsWizz" i]',
    '[class*="AudioAd" i]',
    '[class*="audio-ad" i]',
    '[data-testid*="audio-ad" i]',
    ".adsWrapper",
    ".companionAd",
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

  function isVisible(el) {
    return !!el && (el.offsetParent !== null || el.getClientRects().length > 0);
  }

  function adIndicatorPresent() {
    for (const selector of AD_STATE_SELECTORS) {
      const el = document.querySelector(selector);
      if (isVisible(el)) return true;
    }
    const playerRegion = document.querySelector(
      '[class*="playControls" i], [class*="PlayControls" i], footer'
    );
    if (playerRegion && /\badvertisement\b/i.test(playerRegion.textContent || "")) return true;
    return false;
  }

  const originalVolume = new WeakMap();
  function muteMedia(muted) {
    document.querySelectorAll("audio, video").forEach((el) => {
      if (muted) {
        if (!originalVolume.has(el)) originalVolume.set(el, el.volume);
        el.muted = true;
        el.volume = 0;
      } else {
        el.muted = false;
        el.volume = originalVolume.has(el) ? originalVolume.get(el) : 1;
      }
    });
  }

  function tryClickSkip() {
    const playerRegion =
      document.querySelector('[class*="playControls" i], [class*="PlayControls" i], footer') || document;
    const candidates = playerRegion.querySelectorAll('button, [role="button"], a');
    for (const el of candidates) {
      const label = `${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""} ${el.textContent || ""}`;
      if (/skip/i.test(label)) {
        el.click();
        return true;
      }
    }
    return false;
  }

  let mutedForAd = false;
  let lastSkipAttempt = 0;
  function handleAudioAdState() {
    const isAd = adIndicatorPresent();

    if (isAd) {
      if (!mutedForAd) {
        mutedForAd = true;
        reportBlocked(1);
      }
      muteMedia(true);

      // Best-effort: nudge to the next track so the ad break is skipped quickly.
      const now = Date.now();
      if (now - lastSkipAttempt > 2000) {
        lastSkipAttempt = now;
        tryClickSkip();
      }
    } else if (mutedForAd) {
      mutedForAd = false;
      muteMedia(false);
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

  setInterval(handleAudioAdState, 300);
})();
