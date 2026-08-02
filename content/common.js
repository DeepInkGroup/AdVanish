// Generic ad blocking for HTML5 video sites and the general web: cosmetic hiding,
// mutation-based cleanup, best-effort "Skip Ad" auto-clicking, standalone ad-image
// removal, and an optional cookie-banner hider.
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

  const COOKIE_BANNER_SELECTORS = [
    "#onetrust-banner-sdk",
    "#onetrust-consent-sdk",
    ".cookie-consent",
    ".cookie-banner",
    ".cookie-notice",
    '[id*="cookie-consent" i]',
    '[class*="cookie-consent" i]',
    ".qc-cmp2-container",
    "#CybotCookiebotDialog",
    ".fc-consent-root",
    ".truste_box_overlay",
    "#trustarc-banner-overlay",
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

  const hiddenSelectors = [...AD_SELECTORS];
  if (settings.hideCookieBanners) hiddenSelectors.push(...COOKIE_BANNER_SELECTORS);

  const style = document.createElement("style");
  style.textContent = `${hiddenSelectors.join(",\n")} { display: none !important; visibility: hidden !important; }`;
  document.documentElement.appendChild(style);

  function sweep(root, selectors) {
    let found = 0;
    selectors.forEach((selector) => {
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

  function hideAdImage(img) {
    if (img.dataset.advanishHidden) return false;
    // If the image is the only content of its link wrapper, hide the wrapper too
    // so it doesn't leave an empty clickable box behind.
    const link = img.closest("a");
    const target = link && link.textContent.trim() === "" && link.querySelectorAll("img").length === 1 ? link : img;
    target.dataset.advanishHidden = "1";
    target.style.setProperty("display", "none", "important");
    return true;
  }

  function sweepAdImages(root) {
    if (!settings.blockAdImages) return 0;
    let found = 0;
    root.querySelectorAll?.("img").forEach((img) => {
      if (AdVanish.isAdImageElement(img) && hideAdImage(img)) found++;
    });
    return found;
  }

  if (settings.blockAdImages) {
    // A blocked ad-image network request still fires a DOM "error" event on the <img>;
    // catch that so no broken-image icon is left behind.
    document.addEventListener(
      "error",
      (e) => {
        const el = e.target;
        if (el && el.tagName === "IMG" && AdVanish.isAdImageUrl(el.src) && hideAdImage(el)) {
          reportBlocked(1);
        }
      },
      true
    );
  }

  const initialHidden = sweep(document, hiddenSelectors);
  const initialSkipped = clickSkipButtons(document);
  const initialAdImages = sweepAdImages(document);
  if (initialHidden || initialSkipped || initialAdImages) {
    reportBlocked(initialHidden + initialSkipped + initialAdImages);
  }

  const observer = new MutationObserver((mutations) => {
    let hidden = 0;
    let skipped = 0;
    let adImages = 0;
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        hidden += sweep(node, hiddenSelectors);
        skipped += clickSkipButtons(node);
        adImages += sweepAdImages(node);
      });
    }
    if (hidden || skipped || adImages) reportBlocked(hidden + skipped + adImages);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
