// VK (vk.com), OK.ru (Odnoklassniki), and Yandex Zen (dzen.ru) ad blocking: hides feed
// posts labeled "Реклама" (Russian for "Advertisement"), hides banner/sidebar ad slots,
// and mutes video pre-roll ads. These sites don't publish their DOM structure and change
// it often, so container/player detection stays conservative — no guessing an ancestor
// when nothing recognizable matches, to avoid hiding unrelated content.
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

  const AD_LABELS = ["Реклама"];
  const POST_CONTAINER_SELECTORS = [
    ".post",
    ".wall_item",
    ".feed_row",
    "[data-post-id]",
    ".feed-w",
    ".post_item",
    '[data-l*="postView" i]',
    "article",
    ".card",
    ".feed-card",
  ];

  const DISPLAY_AD_SELECTORS = [
    ".ads_module",
    ".AdsBanner",
    '[class*="banner-ad" i]',
    '[id*="ad-banner" i]',
    "ins.adsbygoogle",
    ".ads_left",
    ".side_ads",
    ".MarketAdvertBlock",
    ".ad_left_column",
    ".b-banner",
    ".vp-do-banner",
    '[class*="adsWidget" i]',
  ];

  const PLAYER_SELECTORS = ['[class*="videoplayer" i]', '[class*="VideoPlayer" i]', ".video_ads_block"];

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

  function findAdLabels(root) {
    const candidates = root.querySelectorAll?.("span, a, div") || [];
    const labels = [];
    candidates.forEach((el) => {
      if (el.childElementCount === 0 && AD_LABELS.includes(el.textContent.trim())) {
        labels.push(el);
      }
    });
    return labels;
  }

  function hidePost(container) {
    if (!container || container.dataset.advanishHidden) return false;
    container.dataset.advanishHidden = "1";
    container.style.setProperty("display", "none", "important");
    return true;
  }

  function hideAdPosts(root) {
    let found = 0;
    findAdLabels(root).forEach((label) => {
      for (const selector of POST_CONTAINER_SELECTORS) {
        const container = label.closest(selector);
        if (container && hidePost(container)) {
          found++;
          break;
        }
      }
    });
    return found;
  }

  function isVisible(el) {
    return !!el && (el.offsetParent !== null || el.getClientRects().length > 0);
  }

  function findVideoAdIndicator() {
    for (const selector of PLAYER_SELECTORS) {
      const player = document.querySelector(selector);
      if (!player) continue;
      const adEl = player.querySelector('[class*="ads" i], [class*="Ads" i]');
      if (isVisible(adEl)) return player;
    }
    return null;
  }

  let mutedForAd = false;
  function handleVideoAdState() {
    const adPlayer = findVideoAdIndicator();
    const video = adPlayer ? adPlayer.querySelector("video") || document.querySelector("video") : null;

    if (adPlayer) {
      if (!mutedForAd) {
        mutedForAd = true;
        reportBlocked(1);
      }
      if (video) video.muted = true;
    } else if (mutedForAd) {
      mutedForAd = false;
      document.querySelectorAll("video").forEach((el) => (el.muted = false));
    }
  }

  const initialHidden = sweepDisplayAds(document) + hideAdPosts(document);
  if (initialHidden) reportBlocked(initialHidden);

  const observer = new MutationObserver((mutations) => {
    let hidden = 0;
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        hidden += sweepDisplayAds(node) + hideAdPosts(node);
      });
    }
    if (hidden) reportBlocked(hidden);
    handleVideoAdState();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  setInterval(handleVideoAdState, 500);
})();
