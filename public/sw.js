const REPORT_LOGOS = [
  "/reports%20logo/logo_pilares_piaui.png",
  "/reports%20logo/logo_gov_piaui.png",
];
const CACHE_NAME = "siga-shell-v6";
const APP_SHELL = [
  "/",
  "/login",
  "/manifest.webmanifest",
  "/logo_sigfa.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icon.svg",
  ...REPORT_LOGOS,
];

function isCacheableAsset(url) {
  if (url.origin !== self.location.origin) return false;
  return url.pathname.startsWith("/_next/static/") ||
    [
      "/manifest.webmanifest",
      "/logo_sigfa.png",
      "/icon-192.png",
      "/icon-512.png",
      "/icon.svg",
      ...REPORT_LOGOS,
    ].includes(url.pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("siga-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () =>
        (await caches.match(request)) || caches.match("/"),
      ),
    );
    return;
  }
  if (!isCacheableAsset(url)) return;
  event.respondWith(
    caches.match(request).then((cached) =>
      cached ||
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => cached),
    ),
  );
});
