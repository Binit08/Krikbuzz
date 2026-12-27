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

On iOS/iPadOS, install the site to the Home Screen and open it there before
enabling push. Alerts link back to the delivery. Users can disable alerts from
the same screen; expired push endpoints are removed by the server.

The match inbox lists recent wickets even when push is unavailable. Push
delivery is best-effort and may be delayed or rejected by the browser's push
service.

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
