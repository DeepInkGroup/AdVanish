// YouTube-specific ad blocking: hides feed/display ads and auto-skips or fast-forwards video ads.
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

  const FEED_AD_SELECTORS = [
    "ytd-display-ad-renderer",
    "ytd-promoted-sparkles-web-renderer",
    "ytd-promoted-video-renderer",
    "ytd-in-feed-ad-layout-renderer",
    "ytd-ad-slot-renderer",
    "ytd-banner-promo-renderer",
    "ytd-statement-banner-renderer",
    "ytd-companion-slot-renderer",
    "ytd-action-companion-ad-renderer",
    "#masthead-ad",
    ".ytp-ad-overlay-container",
    ".ytp-ad-image-overlay",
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
  style.textContent = `${FEED_AD_SELECTORS.join(",\n")} { display: none !important; }`;
  document.documentElement.appendChild(style);

  function sweepFeedAds(root) {
    let found = 0;
    FEED_AD_SELECTORS.forEach((selector) => {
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
      ".ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button"
    );
    if (skipBtn) {
      skipBtn.click();
      return true;
    }
    return false;
  }

  let fastForwarding = false;
  function handlePlayerAdState() {
    const player = document.querySelector("#movie_player, .html5-video-player");
    const video = document.querySelector("video.html5-main-video, video");
    if (!player || !video) return;

    const adShowing = player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting");

    if (adShowing) {
      const skipped = clickSkipButton();
      if (!fastForwarding) {
        fastForwarding = true;
        video.muted = true;
        try {
          video.playbackRate = 16;
        } catch (e) {}
        reportBlocked(skipped ? 1 : 0);
      }
      if (video.duration && isFinite(video.duration)) {
        video.currentTime = video.duration;
      }
    } else if (fastForwarding) {
      fastForwarding = false;
      video.muted = false;
      try {
        video.playbackRate = 1;
      } catch (e) {}
    }
  }

  const initialHidden = sweepFeedAds(document);
  if (initialHidden) reportBlocked(initialHidden);

  const observer = new MutationObserver((mutations) => {
    let hidden = 0;
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        hidden += sweepFeedAds(node);
      });
    }
    if (hidden) reportBlocked(hidden);
    handlePlayerAdState();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  setInterval(handlePlayerAdState, 300);
})();
