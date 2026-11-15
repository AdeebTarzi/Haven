/**
 * Registers the offline service worker (public/sw.js).
 *
 * Production only: in `npm run dev` a cache-first worker would serve stale modules and break hot
 * reload. Registration waits for the load event so it never competes with the first render.
 */

/** The same-origin URLs among a batch of resource-timing entries, without duplicates. */
function sameOriginUrls(entries: PerformanceEntryList): string[] {
  const urls = entries.map((entry) => entry.name).filter((url) => new URL(url).origin === location.origin);
  return [...new Set(urls)];
}

/**
 * Tells the worker about every asset this page loads, so it can cache the ones it never saw.
 *
 * Why an observer and not one snapshot: on the first visit the bundles load before the worker
 * exists, and the map image and fonts can finish after the load event, so a single snapshot taken
 * at registration misses them. `buffered: true` replays what already loaded and then reports
 * later resources as they arrive. The worker skips URLs it already holds.
 */
function shareLoadedAssets(worker: ServiceWorker): void {
  const observer = new PerformanceObserver((list) => {
    const urls = sameOriginUrls(list.getEntries());
    if (urls.length > 0) worker.postMessage({ type: "CACHE_URLS", urls });
  });
  observer.observe({ type: "resource", buffered: true });
}

/**
 * Registers sw.js (under Vite's base path, so it also works on GitHub Pages) after page load, then
 * hands it the assets the first visit fetched, so a single online visit is enough to work offline.
 * Failure only means no offline support, so it is logged quietly.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        if (registration.active) shareLoadedAssets(registration.active);
      })
      .catch((error: unknown) => {
        console.warn("Offline mode unavailable: service worker registration failed.", error);
      });
  });
}
