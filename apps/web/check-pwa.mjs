// Run in a temporary Chrome profile. The push event is local to this browser.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const origin = new URL(process.env.TEST_ORIGIN || "http://127.0.0.1:3103")
  .origin;
const browser = await chromium.launch({ channel: "chrome" });
try {
  const context = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  await context.grantPermissions(["notifications"], { origin });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  let registrationId;
  session.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
    for (const r of registrations)
      if (r.scopeURL === origin + "/" && !r.isDeleted)
        registrationId = r.registrationId;
  });
  await session.send("ServiceWorker.enable");
  await page.addInitScript(() => {
    // Stall the first handshake, then let the app reconnect with a native socket.
    const Native = window.WebSocket;
    window.WebSocket = new Proxy(Native, {
      construct(target, args) {
        window.WebSocket = Native;
        return {
          close() {
            window.handshakeCancelled = true;
            this.onclose({ code: 1006 });
          },
        };
      },
    });
  });
  await page.goto(origin);
  await page.waitForFunction(() => window.handshakeCancelled, null, {
    timeout: 8000,
  });
  await page.waitForFunction(
    () =>
      document.querySelector("header .status")?.textContent === "Live" &&
      navigator.serviceWorker.controller !== null,
  );
  const { manifest, configured } = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    const manifest = await (await fetch(link.href)).json();
    const { publicKey } = await (await fetch("/api/notifications")).json();
    return { manifest, configured: !!publicKey };
  });
  assert.equal(manifest.display, "standalone");
  assert.deepEqual(
    manifest.icons.map((icon) => icon.sizes),
    ["192x192", "512x512"],
  );
  console.log("Manifest verified. Server Web Push configured:", configured);
  assert.ok(registrationId);
  const payload = {
    title: "Wicket test",
    body: "Test delivery",
    url: "/#ball-1",
  };
  await session.send("ServiceWorker.deliverPushMessage", {
    origin,
    registrationId,
    data: JSON.stringify(payload),
  });
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    const alerts = await reg.getNotifications();
    return alerts.some(
      (n) => n.title === "Wicket test" && n.data.url === "/#ball-1",
    );
  });
  await page.evaluate(async () => {
    for (const n of await (
      await navigator.serviceWorker.ready
    ).getNotifications())
      n.close();
  });
  console.log(
    "Chrome displayed the local test notification with the delivery link.",
  );
  await context.setOffline(true);
  await page.reload();
  await page.locator(".snapshot table").first().waitFor();
  assert.ok(await page.evaluate(async () => (await fetch("/icon-512.png")).ok));
  console.log("Offline mobile reload, scorecard and icon passed.");
} finally {
  await browser.close();
}
