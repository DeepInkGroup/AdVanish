// Generic ad blocking for HTML5 video sites and the general web: cosmetic hiding,
// mutation-based cleanup, and best-effort "Skip Ad" auto-clicking.
(async function () {
  const settings = await AdVanish.getSettings();
  if (!settings.enabled) return;
  if (AdVanish.isWhitelisted(location.hostname, settings.whitelist)) return;

  const AD_SELECTORS = [
    ".adsbygoogle",
    "ins.adsbygoogle",
    '[id^="google_ads_iframe"]',
    '[id^="div-gpt-ad"]',
    ".ima-ad-container",
    ".ima-ad-overlay",
    ".ad-container",
    ".ads-container",
    ".advertisement",
    ".ad-banner",
    ".ad-slot",
    ".sponsor-banner",
    '[class*="banner-ad"]',
    '[id*="taboola"]',
    ".OUTBRAIN",
    '[id^="outbrain"]',
    'iframe[src*="doubleclick"]',
    'iframe[src*="googlesyndication"]',
    'iframe[src*="amazon-adsystem"]',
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
  style.textContent = `${AD_SELECTORS.join(",\n")} { display: none !important; visibility: hidden !important; }`;
  document.documentElement.appendChild(style);

  function sweep(root) {
    let found = 0;
    AD_SELECTORS.forEach((selector) => {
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

  function clickSkipButtons(root) {
    const candidates = root.querySelectorAll?.(
      'button, [role="button"], div[class*="skip"], span[class*="skip"]'
    );
    let clicked = 0;
    candidates?.forEach((el) => {
      const text = (el.textContent || "").trim().toLowerCase();
      if (/^skip( ad)?s?( in \d+)?$/.test(text) || text === "skip ad" || text === "skip ads") {
        el.click();
        clicked++;
      }
    });
    return clicked;
  }

  const initialHidden = sweep(document);
  const initialSkipped = clickSkipButtons(document);
  if (initialHidden || initialSkipped) reportBlocked(initialHidden + initialSkipped);

  const observer = new MutationObserver((mutations) => {
    let hidden = 0;
    let skipped = 0;
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        hidden += sweep(node);
        skipped += clickSkipButtons(node);
      });
    }
    if (hidden || skipped) reportBlocked(hidden + skipped);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
