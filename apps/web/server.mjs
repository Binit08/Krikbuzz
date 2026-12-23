import { securityHeaders } from "./server/http.mjs";
import { randomUUID } from "node:crypto";
import { adminSchema, updateMetrics } from "./server/admin.mjs";
import { createServer } from "node:http";
import next from "next";
import { database, migrate } from "./server/db.mjs";
import {
  commentarySchema,
  enqueueCommentary,
  processCommentary,
} from "./server/intelligence.mjs";
import {
  pushSchema,
  enqueuePush,
  deliverPush,
} from "./server/notifications.mjs";
import { chatSchema } from "./server/chat.mjs";
import {
  enqueueInningsSummary,
  processSummary,
  summarySchema,
} from "./server/summaries.mjs";
import { authSchema, expireCredentials } from "./server/auth.mjs";
import { advance, initialiseMatch, matchSchema } from "./server/matches.mjs";
import { predictionSchema, settlePredictions } from "./server/predictions.mjs";
import { radioSchema } from "./server/radio.mjs";
import { redisBus } from "./server/redis.mjs";
import { realtime } from "./server/realtime.mjs";
import { api } from "./server/api.mjs";

const dev = process.argv.includes("--dev");
const hostname = process.env.HOST || "0.0.0.0";
const port = Number(process.env.PORT || 3000);
const app = next({ dev, hostname, port, webpack: true });
const pool = database(process.env.DATABASE_URL);
await migrate(
  pool,
  authSchema +
    matchSchema +
    predictionSchema +
    chatSchema +
    commentarySchema +
    summarySchema +
    radioSchema +
    pushSchema +
    adminSchema,
);
await initialiseMatch(pool);
await app.prepare();
const handle = app.getRequestHandler();
const interval = 2800;
const dispatch = api(pool, { deliver, interval });
const server = createServer((request, response) => {
  securityHeaders(response);
  let url;
  try {
    url = new URL(request.url, "http://localhost");
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (url.pathname.startsWith("/api/")) void dispatch(request, response, url);
  else
    void handle(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
});
const stream = realtime(server, pool, app.getUpgradeHandler());
const bus = redisBus(process.env.REDIS_URL, stream.pump);
async function deliver(gap) {
  const ball = await advance(pool, gap, async (db, ball, state) => {
    await settlePredictions(db, ball);
    await enqueueCommentary(db, ball);
    await enqueuePush(db, ball);
    await enqueueInningsSummary(db, ball, state);
  });
  if (ball) {
    stream.pump();
    void bus.publication(ball.seq);
  }
  return ball;
}
let stepping = false;
setInterval(async () => {
  if (stepping) return;
  stepping = true;
  try {
    await deliver(interval);
  } catch (error) {
    console.error("Simulator could not advance", error.message);
  } finally {
    stepping = false;
  }
}, 150).unref();
const commentaryMetrics = { aiFailures: 0, aiLatencyMs: null };
let commentariesInFlight = 0;
setInterval(async () => {
  if (commentariesInFlight >= 3) return;
  commentariesInFlight++;
  try {
    await processCommentary(pool, commentaryMetrics);
  } catch (error) {
    console.error("Commentary worker unavailable", error.message);
  } finally {
    commentariesInFlight--;
  }
}, 500).unref();
let summarising = false;
setInterval(async () => {
  if (summarising) return;
  summarising = true;
  try {
    await processSummary(pool, commentaryMetrics);
  } catch (error) {
    console.error("Innings summary worker unavailable", error.message);
  } finally {
    summarising = false;
  }
}, 1000).unref();
let pushing = false;
setInterval(async () => {
  if (pushing) return;
  pushing = true;
  try {
    await deliverPush(pool);
  } catch (error) {
    console.error("Push worker unavailable", error.message);
  } finally {
    pushing = false;
  }
}, 1000).unref();
const instance = process.env.RAILWAY_REPLICA_ID || randomUUID();
function recordMetrics() {
  void updateMetrics(pool, instance, stream, commentaryMetrics, bus).catch(
    (error) =>
      console.error("Could not record instance metrics", error.message),
  );
}
recordMetrics();
setInterval(
  () =>
    void expireCredentials(pool).catch(() =>
      console.error("Could not clear expired records"),
    ),
  15 * 60 * 1000,
).unref();
setInterval(recordMetrics, 5000).unref();
server.listen(port, hostname, () =>
  console.log(`Krikbuzz listening on ${hostname}:${port}`),
);
