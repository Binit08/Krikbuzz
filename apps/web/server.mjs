import { createServer } from "node:http";
import next from "next";
import { database, migrate } from "./server/db.mjs";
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
await migrate(pool, authSchema + matchSchema + predictionSchema + chatSchema);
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
    if (await advance(pool, interval, settlePredictions)) stream.pump();
  } catch (error) {
    console.error("Simulator could not advance", error.message);
  } finally {
    stepping = false;
  }
}, 150).unref();
server.listen(port, hostname, () =>
  console.log(`Krikbuzz listening on ${hostname}:${port}`),
);
