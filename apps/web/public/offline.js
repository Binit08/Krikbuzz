// Keep only the public, static demo and its immutable build assets.
const version = "krikbuzz-shell-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      const response = await fetch("/", { cache: "reload" });
      if (!response.ok) throw Error("Shell unavailable");
      const html = await response.clone().text();
      const assets = new Set(
        Array.from(
          html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g),
          (m) => m[1],
        ),
      );
      await cache.addAll([...assets, "/cricket.svg"]);
      await cache.put("/", response);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (url.origin !== location.origin || req.method !== "GET") return;
  const shell = req.mode === "navigate" && url.pathname === "/";
  if (!(
    shell ||
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/cricket.svg"
  ))
    return;
  event.respondWith(
    fetch(req).catch(
      async () => (await caches.match(shell ? "/" : req)) || Response.error(),
    ),
  );
});
