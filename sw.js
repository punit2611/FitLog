// Increment the release on every deployment, including changes to data files.
const scope = self.registration.scope;
const prefix = "fitlog:" + scope + ":";
const version = prefix + "9";
const files = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "catalog.js",
  "progress.js",
  "landscape.svg",
  "quotes.js",
  "fonts/cormorant-garamond.woff2",
  "fonts/cormorant-italic.woff2",
  "fonts/inter.woff2",
  "fonts/jetbrains-mono.woff2",
  "192.png",
  "512.png",
  "manifest.webmanifest",
].map((p) => new URL(p, scope).href);
self.oninstall = (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      await cache.addAll(
        files.map((url) => new Request(url, { cache: "no-cache" })),
      );
      await self.skipWaiting();
    })(),
  );
self.onactivate = (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) {
        if (k.startsWith(prefix) && k !== version) await caches.delete(k);
        if (
          k === "pulse-fitlog-7" &&
          (await (await caches.open(k)).match(scope))
        )
          await caches.delete(k);
      }
      await self.clients.claim();
    })(),
  );
self.onfetch = (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (e.request.mode === "navigate") url.search = "";
  if (!files.includes(url.href)) return;
  e.respondWith(
    caches
      .open(version)
      .then((c) => c.match(url.href))
      .then((r) => r || fetch(e.request)),
  );
};
