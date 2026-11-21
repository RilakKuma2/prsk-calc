const RETRY_QUERY_PARAM = '__asset_retry';
const STYLESHEET_RETRY_PARAM = '__css_retry';
const STYLESHEET_CHECK_DELAY_MS = 3_000;
const CACHE_PURGE_TIMEOUT_MS = 4_000;
const RETRY_STORAGE_KEY = 'prsk-calc:stale-asset-retry-at';
// Right after a deploy the edge can serve old and new files for a few seconds,
// so one immediate reload may hit the same mix. Retry a few times with backoff.
const RETRY_WINDOW_MS = 120_000;
const RETRY_DELAYS_MS = [0, 3_000, 8_000];

const readRetryState = (storage, now) => {
  try {
    const state = JSON.parse(storage.getItem(RETRY_STORAGE_KEY) || 'null');
    if (state && Number.isFinite(state.firstAt) && Number.isFinite(state.count) && now - state.firstAt < RETRY_WINDOW_MS) {
      return state;
    }
  } catch {
    // Older builds stored a bare timestamp; start a fresh retry window.
  }
  return { firstAt: now, count: 0 };
};

export const isStaleAssetError = (error) => {
  const message = typeof error === 'string'
    ? error
    : error?.message || '';

  return /(?:failed to fetch dynamically imported module|loading chunk \d+ failed|chunkloaderror|importing a module script failed|failed to load module script|unable to preload css)/i.test(message);
};

const isStaticUrl = (windowObject, value) => {
  try {
    const url = new URL(value, windowObject.location.href);
    return url.origin === windowObject.location.origin && url.pathname.includes('/static/');
  } catch {
    return false;
  }
};

// During a deploy rollout a /static/* request can get the SPA fallback HTML,
// and the immutable header keeps that HTML in the browser cache for a year.
// A plain reload would reuse it, so overwrite such entries before reloading.
// `force` re-downloads every /static/ file this page used (manual recovery).
export const purgeStaticAssetCache = async (windowObject = window, extraUrls = [], { force = false } = {}) => {
  if (typeof windowObject.fetch !== 'function') return;
  const urls = new Set(extraUrls.filter(url => isStaticUrl(windowObject, url)));
  try {
    (windowObject.performance?.getEntriesByType?.('resource') || [])
      .forEach(entry => { if (isStaticUrl(windowObject, entry.name)) urls.add(entry.name); });
  } catch {
    // Resource timing is optional.
  }
  const isHtml = response => (response.headers.get('content-type') || '').includes('text/html');
  await Promise.all(Array.from(urls).map(async (url) => {
    if (!force) {
      let cached = null;
      try {
        cached = await windowObject.fetch(url, { cache: 'only-if-cached', mode: 'same-origin' });
      } catch {
        // Not cached, or only-if-cached unsupported: nothing poisoned to fix.
        return;
      }
      if (cached.ok && !isHtml(cached)) return;
    }
    try {
      await windowObject.fetch(url, { cache: 'reload' });
    } catch {
      // The reload that follows still gets a fresh document.
    }
  }));
};

// A tab can keep an old main bundle open while a Pages deployment removes its
// old, content-hashed lazy chunks. Reload with a cache-busting document URL
// (a few times, with backoff) instead of leaving the route blank or unstyled.
export const installStaleAssetRecovery = (windowObject = window) => {
  if (!windowObject?.addEventListener) return () => {};

  try {
    const initialUrl = new URL(windowObject.location.href);
    if (initialUrl.searchParams.has(RETRY_QUERY_PARAM)) {
      initialUrl.searchParams.delete(RETRY_QUERY_PARAM);
      windowObject.history.replaceState(null, '', initialUrl.toString());
    }
  } catch {
    // URL cleanup is cosmetic; error recovery below still works without it.
  }

  const purgePoisonedStaticCache = (extraUrls = []) => purgeStaticAssetCache(windowObject, extraUrls);

  const withTimeout = (promise, ms) => Promise.race([
    promise,
    new Promise(resolve => windowObject.setTimeout(resolve, ms)),
  ]);

  let retryScheduled = false;
  const reloadDocument = (failedUrls = []) => {
    if (retryScheduled) return;
    try {
      const now = Date.now();
      const state = readRetryState(windowObject.sessionStorage, now);
      if (state.count >= RETRY_DELAYS_MS.length) return;

      windowObject.sessionStorage.setItem(RETRY_STORAGE_KEY, JSON.stringify({ firstAt: state.firstAt, count: state.count + 1 }));
      retryScheduled = true;
      const retryUrl = new URL(windowObject.location.href);
      retryUrl.searchParams.set(RETRY_QUERY_PARAM, String(now));
      const delay = RETRY_DELAYS_MS[state.count];
      withTimeout(purgePoisonedStaticCache(failedUrls), CACHE_PURGE_TIMEOUT_MS)
        .catch(() => {})
        .then(() => windowObject.setTimeout(() => windowObject.location.replace(retryUrl.toString()), delay));
    } catch {
      // Do not turn an already failed chunk load into an error loop.
    }
  };
  const recover = (error) => {
    if (!isStaleAssetError(error)) return;
    const message = typeof error === 'string' ? error : error?.message || '';
    reloadDocument(message.match(/https?:\/\/\S+/g) || []);
  };

  // A missing /static/*.css is answered by the SPA fallback (index.html), and the
  // browser may even keep that HTML under the immutable CSS URL. JS still runs,
  // so the page renders unstyled. Re-fetch the sheet past the cache; if the server
  // really has no such file, this HTML is stale and the document is reloaded.
  const healStylesheet = async (link) => {
    if (!link?.isConnected || link.dataset?.cssHealing) return;
    link.dataset.cssHealing = '1';
    // A re-fetched sheet that still fails means this document itself is stale.
    if (link.dataset.cssRetried) {
      reloadDocument([link.href]);
      return;
    }
    try {
      const response = await windowObject.fetch(link.href, { cache: 'reload' });
      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('text/css')) {
        const freshUrl = new URL(link.href);
        freshUrl.searchParams.set(STYLESHEET_RETRY_PARAM, String(Date.now()));
        const freshLink = link.cloneNode();
        freshLink.removeAttribute('data-css-healing');
        freshLink.dataset.cssRetried = '1';
        freshLink.href = freshUrl.toString();
        freshLink.addEventListener('load', () => link.remove(), { once: true });
        link.after(freshLink);
        return;
      }
    } catch {
      // Network trouble: fall through to a fresh document.
    }
    reloadDocument([link.href]);
  };

  const isAppStylesheet = (node) => {
    if (node?.tagName !== 'LINK' || node.rel !== 'stylesheet') return false;
    try {
      const url = new URL(node.href, windowObject.location.href);
      return url.origin === windowObject.location.origin && url.pathname.includes('/static/');
    } catch {
      return false;
    }
  };

  const hasLoadedRules = (link) => {
    try {
      return Boolean(link.sheet && link.sheet.cssRules.length > 0);
    } catch {
      return Boolean(link.sheet);
    }
  };

  const checkStylesheets = () => {
    const links = Array.from(windowObject.document?.querySelectorAll?.('link[rel="stylesheet"]') || [])
      .filter(isAppStylesheet);
    links.forEach(link => {
      if (hasLoadedRules(link)) return;
      // Still loading: give it a moment before treating it as broken.
      windowObject.setTimeout(() => {
        if (!hasLoadedRules(link)) healStylesheet(link);
      }, STYLESHEET_CHECK_DELAY_MS);
    });
  };
  checkStylesheets();

  const onError = (event) => {
    if (isAppStylesheet(event?.target)) {
      healStylesheet(event.target);
      return;
    }
    recover(event.error || event.message);
  };
  const onUnhandledRejection = (event) => recover(event.reason);
  windowObject.addEventListener('error', onError, true);
  windowObject.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    windowObject.removeEventListener('error', onError, true);
    windowObject.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
};
