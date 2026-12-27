# Troubleshooting

## App does not start

- Confirm Node.js 24 or newer is installed.
- Confirm `DATABASE_URL` is set and PostgreSQL is reachable.
- Check that the selected port is available.
- Review startup logs for migration or schema errors; the server must connect
  to PostgreSQL before it starts listening.

## `/api/health` is not `{"status":"ok"}`

The health route runs `SELECT 1` against PostgreSQL. Check the URL, credentials,
network access, and database availability. Redis and Gemini are not required
for this endpoint.

## Live status keeps reconnecting

- Confirm the browser can connect to `/ws` using `ws://` locally or `wss://`
  over HTTPS.
- Check browser and proxy logs for origin rejection, closed sockets, or
  oversized send buffers.
- Verify PostgreSQL notifications/polling and inspect service metrics.
- Redis may be degraded without stopping local polling; treat it as a hint
  channel, not the match database.

## A prediction is rejected

The server accepts a pick only for the current open over. The first delivery
closes the window, including a wide or no-ball. A fan can only submit one
bucket per user/cycle/innings/over. Refresh the live state before retrying.

## Ask returns a sign-in or refusal message

Ask requires a signed-in fan. It only answers supported questions about stored
match data; it refuses unsupported, ambiguous, or unrelated requests. Confirm
that the requested player is in the simulated match roster and that the
question refers to the current match.

## Gemini features are unavailable

- Confirm `GEMINI_API_KEY` is configured in the server environment.
- Confirm the relevant `GEMINI_*_DAILY_LIMIT` is a positive integer. An omitted
  limit disables new attempts in production.
- Check provider connectivity and quota. Failures count toward configured
  attempt limits.
- Score-based commentary and highlights continue to work without Gemini.
- If chat moderation is configured but unavailable, chat posting fails closed
  with a retryable error.

## Radio clip does not play

Check that Gemini is configured, the requested sequence is within the audio
window, and the browser can play WAV audio. Browser speech is the fallback.
New clips can be generated only for recent deliveries; older audio may be
available only if already cached.

## Push alerts are disabled

Confirm all VAPID variables are set, the page is HTTPS, the browser supports
Push, and the user granted notification permission. On iOS/iPadOS, install the
site to the Home Screen and open it there. A missing VAPID public key causes the
UI to report push unavailable.

## No wicket notification appears

- Open Krikbuzz on the affected device and check that **Notifications** shows
  **Disable alerts**. If it shows **Allow alerts**, select it and grant permission.
- Check the browser's site permissions for Krikbuzz and the computer's
  notification settings for that browser. Check whether **Do Not Disturb**
  or **Focus** is suppressing banners.
- Leave the browser running in the background and wait for a new wicket.
  Earlier wickets appear in the **Match inbox**.

Operators can check the Railway logs for `Push provider accepted` and
`Push delivery failed`. Provider acceptance confirms that the push service
received the request. The device controls whether a banner appears.

## Offline view has no snapshot or stale score

Open the app online and wait until the connection status is Live so the client
can save a score snapshot. Offline mode shows only the latest snapshot stored
in that browser's IndexedDB; it does not fetch new match data while offline.
