# Offline, alerts, and accounts

## Offline scorecard

In production, the service worker caches the app shell, immutable Next.js
static assets, icons, and manifest. The client stores the latest public match
snapshot and recent delivery window in IndexedDB. If the network is unavailable,
the Offline scorecard view displays that saved snapshot and its last-updated
time.

The snapshot can be stale. Offline mode does not provide live updates, submit
predictions, send chat, or guarantee access to all historical deliveries.

### Session recovery

When a signed-in fan reloads offline, the app keeps the tab’s saved token.
It checks the session again when connectivity returns. Temporary server errors
trigger retries with increasing delays. An HTTP 401 clears the saved session
and the fan must sign in again.

If the browser blocks web storage, preferences and session changes stay in
memory for the current page. Reloading can lose those changes. If IndexedDB
is unavailable, the live feed still works online but the app cannot save a
fresh offline scorecard.

## Wicket alerts

Wicket alerts use the browser's Web Push API and require:

1. A signed-in fan.
2. A browser that supports service workers, notifications, and push.
3. Granted notification permission.
4. Server configuration for all three VAPID settings.

### Desktop browsers

1. Open Krikbuzz in Chrome, Edge, or Firefox on your computer and sign in.
2. Select the **Notifications** bell, then **Allow alerts**. Allow
   notifications when the browser prompts you.
3. Keep the browser running, minimize it, and wait for the next wicket to
   check for a desktop notification. Selecting the notification opens the
   delivery.

Enable alerts separately in each browser profile where you want them.
Permission granted on a phone does not carry over to a desktop browser.

### Phones and tablets

On Android, open Krikbuzz in Chrome and follow the same steps from the bell.
On iPhone or iPad, use Safari's **Add to Home Screen** option, then open
Krikbuzz from its Home Screen icon before enabling alerts.

Select **Disable alerts** on the same screen to unsubscribe. The **Match
inbox** shows recent wickets even when device notifications are off. Only
new wickets trigger alerts after you subscribe. If a banner is missing, see
[notification troubleshooting](../troubleshooting.md#no-wicket-notification-appears).

## Profile and roles

Fans can create an account, log in, review profile statistics, and log out.
Personal picks and achievements require a fan account. Public match data,
history, and leaderboard are available without signing in.

The server has two roles:

- `fan`: ordinary signed-in user.
- `admin`: can view service diagnostics and use simulator controls.

Admin roles are assigned operationally with the `grant-admin` script, not by
registration. The demo environment also provisions a public judge account; its
credentials are intentionally exposed in the demo UI and README. It is not a
secret and must never be treated as protection for sensitive systems.

## Admin diagnostics and controls

The Admin diagnostics screen refreshes every five seconds and reports recent
instance count, WebSocket clients, replay count, delivery latency, database and
Redis status, AI configuration/queue/failures, and push queue depth.

An administrator may:

- Pause the simulator for up to ten seconds (with a cooldown).
- Resume an active pause.
- Request one delivery step while the simulator is running.

These controls are server-validated and recorded in the admin audit table.
They do not grant control to ordinary fans. Simulator control requests return
conflict errors when the action is not currently allowed.

See [Security](../security.md) before enabling admin access outside the demo.
