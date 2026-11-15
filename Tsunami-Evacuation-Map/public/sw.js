/**
 * Service worker: keeps the evacuation map usable when the network drops.
 *
 * Why hand-written: the app has no backend and every route is computed in the browser, so offline
 * support only needs the static files cached. A small worker avoids a build plugin dependency
 * (vite-plugin-pwa may not support Vite 8 yet) and is easy to explain.
 *
 * Strategy:
 * - install: pre-cache the app shell so the very first offline navigation has a page to show.
 * - navigation: network first (pick up new deploys when online), cached index.html when offline.
 * - other same-origin GETs (hashed JS/CSS, fonts, the map image): cache first, and store every
 *   network response, so after ONE online load every asset the page used is available offline.
 */

// Bump the version whenever caching rules change; activate deletes every older cache.
const CACHE_NAME = "crest-v4";

/*
 * The app may be served from a sub-path (GitHub Pages: /ec-2026/), so the shell URLs are resolved
 * against this worker's own location instead of the site root. At "/" they are the same as before.
 */
const SHELL_ROOT = new URL("./", self.location).href;
const SHELL_PAGE = new URL("./index.html", self.location).href;
const APP_SHELL = [SHELL_ROOT, SHELL_PAGE];

self.addEventListener("install", (event) => {
  // skipWaiting: an evacuation app should not wait for every tab to close before going offline-ready.
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  // Old versions may hold stale hashed bundles; delete them, then take control of open tabs now.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Stores a copy of a successful response. Opaque or error responses are never cached. */
function remember(request, response) {
  if (response.ok && response.type === "basic") {
    const copy = response.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
  }
  return response;
}

/*
 * Servers may send "Vary: Origin", and module-script requests carry an Origin header that our
 * cached copies lack, so a strict lookup misses. Every cached URL is same-origin and content-hashed,
 * so ignoring Vary cannot return the wrong file.
 */
const MATCH_OPTIONS = { ignoreVary: true };

// A dead network often hangs instead of failing; after this long, show the cached page instead.
const NAVIGATION_TIMEOUT_MS = 3000;

/** Rejects after `ms`, so a hanging request can lose a race against the cache. */
function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("network timeout")), ms));
}

/** Navigation: fresh page when online; the cached shell when the network fails or hangs. */
function networkFirstPage(request) {
  return Promise.race([fetch(request), timeout(NAVIGATION_TIMEOUT_MS)])
    .then((response) => remember(SHELL_PAGE, response))
    .catch(() =>
      caches.match(SHELL_PAGE, MATCH_OPTIONS).then((cached) => cached || caches.match(SHELL_ROOT, MATCH_OPTIONS)),
    );
}

/** Assets: Vite file names contain a content hash, so a cached copy is never stale. */
function cacheFirstAsset(request) {
  return caches
    .match(request, MATCH_OPTIONS)
    .then((cached) => cached || fetch(request).then((response) => remember(request, response)));
}

/**
 * The first visit loads the JS, CSS, fonts and map image BEFORE this worker controls the page, so
 * the fetch handler never sees them. The page posts their URLs here once the worker is ready;
 * each is cached on its own so one failure does not lose the rest.
 */
self.addEventListener("message", (event) => {
  const { type, urls } = event.data || {};
  if (type !== "CACHE_URLS" || !Array.isArray(urls)) return;
  const sameOrigin = urls.filter((url) => new URL(url, self.location.origin).origin === self.location.origin);
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        sameOrigin.map((url) =>
          cache.match(url, MATCH_OPTIONS).then((hit) => hit || cache.add(url).catch(() => undefined)),
        ),
      ),
    ),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Only same-origin GETs: POSTs cannot be cached, and third-party responses are not ours to store.
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === "navigate" ? networkFirstPage(request) : cacheFirstAsset(request));
});
