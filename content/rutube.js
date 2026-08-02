// Rutube-specific ad blocking: hides display ads and mutes video ad breaks. Like
// Dailymotion, Rutube's own player class names aren't publicly documented, so this checks
// generic IMA-style markers plus a class-fragment heuristic scoped to the player container.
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

  const PLAYER_SELECTORS = ['[class*="player" i]', '[class*="Player" i]'];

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

  function isVisible(el) {
    return !!el && (el.offsetParent !== null || el.getClientRects().length > 0);
  }

  function clickSkipButton(scope) {
    const skipBtn = scope.querySelector('[class*="skip-ad" i], [class*="ad-skip" i], .ima-skip-button');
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

    let adPlayer = document.querySelector(".ima-ad-container");
    if (!isVisible(adPlayer)) {
      adPlayer = null;
      for (const selector of PLAYER_SELECTORS) {
        const player = document.querySelector(selector);
        const adEl = player?.querySelector('[class*="ads" i], [class*="Ads" i]');
        if (isVisible(adEl)) {
          adPlayer = player;
          break;
        }
      }
    }

    if (adPlayer) {
      const skipped = clickSkipButton(adPlayer);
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
