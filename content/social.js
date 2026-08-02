// Facebook/Instagram sponsored-post hiding: a conservative, best-effort filter that only
// hides a feed item when it finds an exact "Sponsored" label inside it — deliberately
// narrow to avoid hiding real content. English-language UI only for now; Facebook and
// Instagram both restructure their DOM often, so this needs occasional upkeep.
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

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

  function findSponsoredLabels(root) {
    const candidates = root.querySelectorAll?.("span, a") || [];
    const labels = [];
    candidates.forEach((el) => {
      if (el.childElementCount === 0 && el.textContent.trim() === "Sponsored") {
        labels.push(el);
      }
    });
    return labels;
  }

  function hideSponsoredPosts(root) {
    let found = 0;
    findSponsoredLabels(root).forEach((label) => {
      const container = label.closest('[role="article"]') || label.closest("article");
      if (container && !container.dataset.advanishHidden) {
        container.dataset.advanishHidden = "1";
        container.style.setProperty("display", "none", "important");
        found++;
      }
    });
    return found;
  }

  const initialHidden = hideSponsoredPosts(document);
  if (initialHidden) reportBlocked(initialHidden);

  const observer = new MutationObserver((mutations) => {
    let hidden = 0;
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        hidden += hideSponsoredPosts(node);
      });
    }
    if (hidden) reportBlocked(hidden);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
