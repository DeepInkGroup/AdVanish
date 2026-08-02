// Telegram Web sponsored-message hiding: conservative, label-based, same approach as
// social.js — only hides a message bubble when an exact "Sponsored"/"Реклама" label is
// found inside a recognized message container. Telegram ships three different web clients
// (a/k/z) with different DOM, so several container selectors are tried.
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

  const AD_LABELS = ["Sponsored", "Sponsored Message", "Реклама"];
  const MESSAGE_CONTAINER_SELECTORS = [
    ".message",
    ".Message",
    "[data-mid]",
    ".bubble",
    ".history-message",
    ".message-list-item",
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

  function hideMessage(container) {
    if (!container || container.dataset.advanishHidden) return false;
    container.dataset.advanishHidden = "1";
    container.style.setProperty("display", "none", "important");
    return true;
  }

  function hideAdMessages(root) {
    let found = 0;
    findAdLabels(root).forEach((label) => {
      for (const selector of MESSAGE_CONTAINER_SELECTORS) {
        const container = label.closest(selector);
        if (container && hideMessage(container)) {
          found++;
          break;
        }
      }
    });
    return found;
  }

  const initialHidden = hideAdMessages(document);
  if (initialHidden) reportBlocked(initialHidden);

  const observer = new MutationObserver((mutations) => {
    let hidden = 0;
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        hidden += hideAdMessages(node);
      });
    }
    if (hidden) reportBlocked(hidden);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
