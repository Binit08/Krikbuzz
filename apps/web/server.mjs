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
import { authSchema } from "./server/auth.mjs";
import { advance, initialiseMatch, matchSchema } from "./server/matches.mjs";
import { predictionSchema, settlePredictions } from "./server/predictions.mjs";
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
    pushSchema,
);
await initialiseMatch(pool);
await app.prepare();
const handle = app.getRequestHandler();
const dispatch = api(pool);
const server = createServer((request, response) => {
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
let stepping = false;
const interval = 2800;
setInterval(async () => {
  if (stepping) return;
  stepping = true;
  try {
    if (
      await advance(pool, interval, async (db, ball) => {
        await settlePredictions(db, ball);
        await enqueueCommentary(db, ball);
        await enqueuePush(db, ball);
      })
    )
      stream.pump();
  } catch (error) {
    console.error("Simulator could not advance", error.message);
  } finally {
    stepping = false;
  }
}, 150).unref();
const commentaryMetrics = { aiFailures: 0, aiLatencyMs: null };
let commenting = false;
setInterval(async () => {
  if (commenting) return;
  commenting = true;
  try {
    await processCommentary(pool, commentaryMetrics);
  } catch (error) {
    console.error("Commentary worker unavailable", error.message);
  } finally {
    commenting = false;
  }
}, 500).unref();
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
server.listen(port, hostname, () =>
  console.log(`Krikbuzz listening on ${hostname}:${port}`),
);
