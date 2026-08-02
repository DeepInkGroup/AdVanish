// Facebook/Instagram/Twitter(X)/Reddit sponsored-post hiding: a conservative, best-effort
// filter that only hides a feed item when it finds an exact "Sponsored" or "Promoted" label
// inside it — deliberately narrow to avoid hiding real content. English-language UI only
// for now; these sites restructure their DOM often, so this needs occasional upkeep.
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

  const AD_LABELS = ["Sponsored", "Promoted"];
  const DIRECT_AD_SELECTORS = ["shreddit-ad-post"];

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

  function findAdLabels(root) {
    const candidates = root.querySelectorAll?.("span, a") || [];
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

    DIRECT_AD_SELECTORS.forEach((selector) => {
      root.querySelectorAll?.(selector).forEach((el) => {
        if (hidePost(el)) found++;
      });
    });

    findAdLabels(root).forEach((label) => {
      const container =
        label.closest('[role="article"]') ||
        label.closest("article") ||
        label.closest("shreddit-post");
      if (hidePost(container)) found++;
    });

    return found;
  }

  const initialHidden = hideAdPosts(document);
  if (initialHidden) reportBlocked(initialHidden);

  const observer = new MutationObserver((mutations) => {
    let hidden = 0;
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        hidden += hideAdPosts(node);
      });
    }
    if (hidden) reportBlocked(hidden);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
