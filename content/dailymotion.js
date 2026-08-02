// Dailymotion-specific ad blocking: hides display ads and mutes + fast-forwards video ad
// breaks. Dailymotion's player is IMA SDK-based like many video sites, so this reuses the
// generic ".ima-ad-*" markers plus a resilient text/class heuristic as a fallback, since
// Dailymotion's own player class names aren't publicly documented.
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

  const DISPLAY_AD_SELECTORS = [
    ".ima-ad-container",
    ".ima-ad-overlay",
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

  function clickSkipButton() {
    const skipBtn = document.querySelector(
      '.ima-skip-button, [class*="skip-ad" i], [class*="ad-skip" i]'
    );
    if (skipBtn) {
      skipBtn.click();
      return true;
    }
    return false;
  }

  let fastForwarding = false;
  function handlePlayerAdState() {
    const video = document.querySelector("video");
    if (!video) return;

    const adContainer = document.querySelector(".ima-ad-container, [class*=\"ad-container\" i]");
    const adShowing = !!adContainer && adContainer.offsetParent !== null;

    if (adShowing) {
      const skipped = clickSkipButton();
      if (!fastForwarding) {
        fastForwarding = true;
        video.muted = true;
        reportBlocked(skipped ? 1 : 0);
      }
    } else if (fastForwarding) {
      fastForwarding = false;
      video.muted = false;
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
    handlePlayerAdState();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  setInterval(handlePlayerAdState, 300);
})();
