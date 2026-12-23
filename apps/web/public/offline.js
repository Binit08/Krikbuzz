// Keep only the public, static demo and its immutable build assets.
const version = "krikbuzz-shell-v4";
const publicFiles = [
  "/cricket.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.webmanifest",
];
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
      await cache.addAll([...assets, ...publicFiles]);
      await cache.put("/", response);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("krikbuzz-shell-") && key !== version)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (url.origin !== location.origin || req.method !== "GET") return;
  const shell = req.mode === "navigate" && url.pathname === "/";
  if (!(
    shell ||
    url.pathname.startsWith("/_next/static/") ||
    publicFiles.includes(url.pathname)
  ))
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(version);
      const saved = await cache.match(shell ? "/" : req);
      if (saved && !shell) return saved;
      try {
        const response = await fetch(req);
        if (saved && response.status >= 500) return saved;
        return response;
      } catch {
        return saved || Response.error();
      }
    })(),
  );
});
self.addEventListener("push", (event) => {
  if (!event.data) return;
  const { title, body, url } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      data: { url },
      tag: url,
      icon: "/icon-192.png",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.url;
  const target =
    typeof path === "string" && /^\/#ball-\d+$/.test(path)
      ? path
      : "/#notifications";
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const match = clients.find(
        (client) => new URL(client.url).origin === location.origin,
      );
      if (match) {
        await match.navigate(target);
        await match.focus();
      } else await self.clients.openWindow(target);
    })(),
  );
});
