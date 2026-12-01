/**
 * Service Worker for the PEN&PAD Clinical Workbench PWA.
 *
 * Lives at the site root (<base>/sw.js) so its scope covers both:
 *   - <base>/remake/ (HTML, manifests, generated JSON catalogues, language packs, image packs)
 *   - <base>/assets/ (Vite content-hashed JS/CSS bundles)
 *
 * Caching policy:
 *   - Immutable Vite bundles (/assets/*): cache-first with network fill.
 *   - Images & pack media (/remake/packs/*, /remake/pwa/*, /remake/placeholders/*):
 *     stale-while-revalidate for instant loads plus background updates.
 *   - Navigations, HTML, manifests, and JSON catalogues/packs: network-first
 *     with cache fallback so online users always receive fresh deploys immediately
 *     while offline / airplane-mode launches continue to work.
 */

const CACHE_PREFIX = "penpad-pwa-";
const CACHE_NAME = `${CACHE_PREFIX}v1`;

const CORE_SHELL = [
  "./remake/",
  "./remake/manifest.webmanifest",
  "./remake/pwa/icon.svg",
  "./remake/pwa/icon-192.png",
  "./remake/pwa/icon-512.png",
  "./remake/pwa/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        CORE_SHELL.map(async (url) => {
          const req = new Request(url, { cache: "reload" });
          const res = await fetch(req);
          if (res.ok) await cache.put(url, res);
        }),
      );
    }).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k)),
      ),
    ).then(() => self.clients.claim()),
  );
});

function isHashedAsset(pathname) {
  return pathname.includes("/assets/");
}

function isMediaAsset(pathname) {
  return (
    pathname.includes("/remake/packs/") ||
    pathname.includes("/remake/pwa/") ||
    pathname.includes("/remake/placeholders/")
  ) && !pathname.endsWith(".json") && !pathname.endsWith(".yaml");
}

function isCacheableResponse(res) {
  return res && res.ok && (res.type === "basic" || res.type === "default");
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (isCacheableResponse(res)) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(request);
  const fetched = fetch(request)
    .then((res) => {
      if (isCacheableResponse(res)) cache.put(request, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) return hit;
  const fresh = await fetched;
  if (fresh) return fresh;
  return new Response("Offline", { status: 503, statusText: "Offline" });
}

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(request);
    if (isCacheableResponse(res)) cache.put(request, res.clone());
    return res;
  } catch {
    const hit = await cache.match(request);
    if (hit) return hit;
    if (fallbackUrl) {
      const shell = await cache.match(fallbackUrl);
      if (shell) return shell;
    }
    return new Response("Offline", { status: 503, statusText: "Offline" });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("/local-originals/")) return;

  if (request.mode === "navigate") {
    const fallback = url.pathname.includes("/remake/") ? "./remake/" : "./";
    event.respondWith(networkFirst(request, fallback));
    return;
  }

  if (isHashedAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (isMediaAsset(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  event.respondWith(networkFirst(request));
});
