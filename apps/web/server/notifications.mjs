import { sendNotification } from "web-push";
import { requireUser } from "./auth.mjs";
import { HttpError, json, readJson, string } from "./http.mjs";

export const pushSchema = `
  CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint text PRIMARY KEY, user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subscription jsonb NOT NULL
  );
  CREATE TABLE IF NOT EXISTS push_jobs (
    endpoint text NOT NULL REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE,
    seq integer NOT NULL, body jsonb NOT NULL, attempts integer NOT NULL DEFAULT 0,
    due_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(endpoint, seq)
  );
  CREATE INDEX IF NOT EXISTS push_due ON push_jobs(due_at);
  CREATE INDEX IF NOT EXISTS balls_wickets ON balls(match_id, seq DESC) WHERE data->>'wicket' IS NOT NULL;
`;

export const pushEnabled = () =>
  Boolean(
    process.env.VAPID_PUBLIC_KEY &&
    process.env.VAPID_PRIVATE_KEY &&
    process.env.VAPID_SUBJECT,
  );

export function validEndpoint(endpoint) {
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    !url.hash &&
    ([
      "fcm.googleapis.com",
      "updates.push.services.mozilla.com",
      "web.push.apple.com",
    ].includes(url.hostname) ||
      url.hostname.endsWith(".push.apple.com") ||
      url.hostname.endsWith(".notify.windows.com"))
  );
}

function key(value, length) {
  return (
    typeof value === "string" &&
    /^[\w-]+$/.test(value) &&
    Buffer.from(value, "base64url").length === length
  );
}

export async function enqueuePush(db, ball) {
  if (!ball.wicket || !pushEnabled()) return;
  const payload = {
    title: "Wicket · " + ball.batsman,
    body:
      ball.wicket +
      " at " +
      ball.delivery +
      ". " +
      ball.score.runs +
      "/" +
      ball.score.wickets +
      ".",
    url: "/#ball-" + ball.seq,
  };
  await db.query(
    "INSERT INTO push_jobs(endpoint, seq, body) SELECT endpoint, $1, $2 FROM push_subscriptions ON CONFLICT DO NOTHING",
    [ball.seq, payload],
  );
}

const pushRejectionReasons = new Set([
  "BadTtl",
  "BadUrgency",
  "BadWebPushRequest",
  "BadWebPushTopic",
  "VapidPkHashMismatch",
  "BadAuthorizationHeader",
  "BadJwtToken",
  "BadVapidPublicKey",
  "BadPath",
  "PayloadTooLarge",
  "INVALID_ARGUMENT",
  "UNAUTHENTICATED",
  "PERMISSION_DENIED",
  "SENDER_ID_MISMATCH",
]);

export function pushRejectionReason(body) {
  try {
    const result = JSON.parse(body);
    const reason = result?.reason ?? result?.error?.status;
    if (pushRejectionReasons.has(reason)) return reason;
  } catch {
    // Only known provider codes are safe to include in application logs.
  }
  return "unknown";
}

export async function deliverPush(pool, send = sendNotification) {
  if (!pushEnabled()) return;
  const { rows: jobs } = await pool.query(`
    WITH due AS (
      SELECT endpoint, seq FROM push_jobs WHERE due_at <= now() ORDER BY due_at FOR UPDATE SKIP LOCKED LIMIT 12
    )
    UPDATE push_jobs j SET attempts=j.attempts+1, due_at=now()+interval '45 seconds'
    FROM due JOIN push_subscriptions s ON s.endpoint=due.endpoint
    WHERE j.endpoint=due.endpoint AND j.seq=due.seq RETURNING j.*, s.subscription
  `);
  await Promise.allSettled(
    jobs.map(async ({ endpoint, seq, body, attempts, subscription }) => {
      try {
        await send(subscription, JSON.stringify(body), {
          timeout: 8000,
          TTL: 600,
          vapidDetails: {
            subject: process.env.VAPID_SUBJECT,
            publicKey: process.env.VAPID_PUBLIC_KEY,
            privateKey: process.env.VAPID_PRIVATE_KEY,
          },
        });
        console.info("Push provider accepted", new URL(endpoint).hostname);
      } catch (error) {
        if ([404, 410].includes(error.statusCode)) {
          await pool.query("DELETE FROM push_subscriptions WHERE endpoint=$1", [
            endpoint,
          ]);
          return;
        }
        if (attempts === 1 || attempts >= 3)
          console.error(
            "Push delivery failed",
            Number.isInteger(error.statusCode) ? error.statusCode : "transport",
            new URL(endpoint).hostname,
            pushRejectionReason(error.body),
          );
        if (attempts < 3) return;
      }
      await pool.query("DELETE FROM push_jobs WHERE endpoint=$1 AND seq=$2", [
        endpoint,
        seq,
      ]);
    }),
  );
}

export async function notificationRoute(pool, request, response, url) {
  if (
    url.pathname !== "/api/notifications" &&
    url.pathname !== "/api/notifications/subscriptions"
  )
    return false;
  if (request.method === "GET" && url.pathname === "/api/notifications") {
    const { rows } = await pool.query(
      "SELECT data FROM balls WHERE match_id='demo' AND data->>'wicket' IS NOT NULL ORDER BY seq DESC LIMIT 12",
    );
    json(response, {
      publicKey: pushEnabled() ? process.env.VAPID_PUBLIC_KEY : null,
      wickets: rows.map(({ data }) => data),
    });
    return true;
  }
  if (
    url.pathname !== "/api/notifications/subscriptions" ||
    !["POST", "DELETE"].includes(request.method)
  )
    return false;
  const user = await requireUser(pool, request);
  const body = await readJson(request);
  const endpoint = string(body.endpoint, 2048);
  if (!validEndpoint(endpoint))
    throw new HttpError(400, "This push endpoint is unsupported.");
  if (request.method === "DELETE") {
    await pool.query(
      "DELETE FROM push_subscriptions WHERE endpoint=$1 AND user_id=$2",
      [endpoint, user.id],
    );
  } else {
    if (!pushEnabled())
      throw new HttpError(503, "Web push is unavailable on this server.");
    if (!key(body.keys?.p256dh, 65) || !key(body.keys?.auth, 16))
      throw new HttpError(400, "Invalid push subscription.");
    const subscription = {
      endpoint,
      keys: { p256dh: body.keys.p256dh, auth: body.keys.auth },
    };
    const saved = await pool.query(
      `
      INSERT INTO push_subscriptions VALUES ($1,$2,$3)
      ON CONFLICT(endpoint) DO UPDATE SET subscription=excluded.subscription
      WHERE push_subscriptions.user_id=excluded.user_id
    `,
      [endpoint, user.id, subscription],
    );
    if (!saved.rowCount)
      throw new HttpError(409, "This subscription belongs to another account.");
  }
  json(response, { status: "ok" });
  return true;
}
