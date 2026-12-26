/* Daily Expressions service worker (PWA, 2026-12-26 Joshua).
   Offline: app shell + daily-expressions.json are cached, so cards
   open without a network after the first visit. MP3 listening keeps
   using the app's own Cache Storage (ej-cards-audio-v2 in
   src/lib/audio.js) — this worker never intercepts /audio/ and
   never deletes the audio cache.
   Freshness: navigations and daily-expressions.json are
   network-first (daily cards show up immediately when online),
   hashed JS/CSS bundles are cache-first (immutable file names).
   Version id: 20261226-215503 below is replaced with the build
   time (KST) by vite.config.js on every build, so each deploy
   ships a byte-different sw.js and the browser update check on
   load always finds the new worker. The page then shows an
   "Updating..." toast, activates the new worker, and reloads
   (src/main.jsx). Activation deletes older ej-shell / ej-runtime
   caches so nobody is stuck on an old version. */
const VERSION = "20261226-215503";
const SHELL_CACHE = "ej-shell-" + VERSION;
const RUNTIME_CACHE = "ej-runtime-" + VERSION;
const KEEP = [SHELL_CACHE, RUNTIME_CACHE];

const PRECACHE = [
  "./",
  "./index.html",
  "./daily-expressions.json",
  "./assets/manifest.webmanifest",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/apple-touch-icon.png",
  "./assets/app-icon.png",
  "./assets/og-thumbnail.png",
  "./assets/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(PRECACHE).catch(() => {});
    /* Precache the hashed JS/CSS bundle referenced by index.html,
       so the very first visit is already offline-capable. */
    try {
      const res = await fetch("./index.html", { cache: "reload" });
      const html = await res.text();
      const assets = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.(?:js|css))"/g)]
        .map((m) => "./" + m[1]);
      if (assets.length) await cache.addAll(assets).catch(() => {});
    } catch (e) { /* runtime caching will fill in on first load */ }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => (n.startsWith("ej-shell-") || n.startsWith("ej-runtime-"))
        && !KEEP.includes(n))
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
  /* The page asks the controlling worker for its version id on
     load and compares it with the build version baked into the
     bundle; a mismatch means a newer deploy is waiting. */
  if (event.data === "GET_VERSION" && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ type: "SW_VERSION", version: VERSION });
  }
});

function networkFirst(request, cacheName, fallbackUrl) {
  return fetch(request).then((res) => {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(cacheName).then((c) => c.put(request, copy)).catch(() => {});
    }
    return res;
  }).catch(async () => {
    const hit = await caches.match(request, { ignoreSearch: true })
      || (fallbackUrl && await caches.match(fallbackUrl));
    if (hit) return hit;
    throw new Error("offline and not cached: " + request.url);
  });
}

function cacheFirst(request, cacheName) {
  return caches.match(request).then((hit) => {
    if (hit) return hit;
    return fetch(request).then((res) => {
      if (res && (res.ok || res.type === "opaque")) {
        const copy = res.clone();
        caches.open(cacheName).then((c) => c.put(request, copy)).catch(() => {});
      }
      return res;
    });
  });
}

function staleWhileRevalidate(request, cacheName) {
  return caches.open(cacheName).then(async (cache) => {
    const hit = await cache.match(request);
    const network = fetch(request).then((res) => {
      if (res && (res.ok || res.type === "opaque")) {
        cache.put(request, res.clone()).catch(() => {});
      }
      return res;
    }).catch(() => hit);
    return hit || network;
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  /* MP3s: the app manages its own audio cache; do not intercept. */
  if (url.pathname.includes("/audio/") && url.pathname.endsWith(".mp3")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, SHELL_CACHE, "./index.html"));
    return;
  }
  if (url.origin === self.location.origin) {
    if (url.pathname.endsWith("/daily-expressions.json")) {
      event.respondWith(networkFirst(request, SHELL_CACHE));
      return;
    }
    /* Hashed bundles, icons, manifest, thumbnail: cache-first. */
    event.respondWith(cacheFirst(request, RUNTIME_CACHE));
    return;
  }
  /* Google Fonts etc.: stale-while-revalidate. */
  event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
});
