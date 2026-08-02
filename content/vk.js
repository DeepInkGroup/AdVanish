// VK (vk.com) and OK.ru (Odnoklassniki) sponsored-post hiding: same conservative approach
// as social.js — only hides a feed item when an exact "Реклама" (Russian for
// "Advertisement") label is found inside a recognized post-container element. Falls back
// to doing nothing (rather than guessing an ancestor) when no known container matches, to
// avoid hiding unrelated content on these sites' undocumented, frequently-changing DOM.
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
  ];

  const DISPLAY_AD_SELECTORS = [
    ".ads_module",
    ".AdsBanner",
    '[class*="banner-ad" i]',
    '[id*="ad-banner" i]',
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
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
