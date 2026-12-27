import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { WebSocket } from "ws";
import { database, migrate } from "../server/db.mjs";
import { api } from "../server/api.mjs";
import { authSchema, expireCredentials } from "../server/auth.mjs";
import { adminSchema } from "../server/admin.mjs";
import { matchSchema, initialiseMatch, advance } from "../server/matches.mjs";
import { chatSchema } from "../server/chat.mjs";
import { predictionSchema, settlePredictions } from "../server/predictions.mjs";
import { summarySchema } from "../server/summaries.mjs";
import { realtime } from "../server/realtime.mjs";

test(
  "two API listeners share the public match, chat events, identity and private operations",
  { skip: !process.env.TEST_DATABASE_URL, timeout: 20000 },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL);
    const owner = database(url.toString());
    const schema = "contract_" + randomUUID().replaceAll("-", "");
    await owner.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const pool = database(url.toString());
    const servers = [],
      clients = [];
    t.after(async () => {
      for (const ws of clients) ws.terminate();
      for (const { http, stream } of servers) {
        await stream.close();
        await new Promise((resolve) => http.close(resolve));
      }
      await pool.end();
      await owner.query("DROP SCHEMA " + schema + " CASCADE");
      await owner.end();
    });
    await migrate(
      pool,
      authSchema +
        matchSchema +
        adminSchema +
        chatSchema +
        predictionSchema +
        summarySchema,
    );
    await initialiseMatch(pool);
    for (let i = 0; i < 2; i++) {
      const serve = api(pool, {
        deliver: (gap) => advance(pool, gap, settlePredictions),
      });
      const http = createServer((req, res) =>
        serve(req, res, new URL(req.url, "http://localhost")),
      );
      const stream = realtime(http, pool, (_req, socket) => socket.destroy());
      http.listen(0, "127.0.0.1");
      await once(http, "listening");
      servers.push({
        http,
        stream,
        origin: "http://127.0.0.1:" + http.address().port,
      });
    }
    const path = "/api/matches/demo";
    async function call(route, body, token, status = 200, instance = 0) {
      const res = await fetch(servers[instance].origin + route, {
        method: body ? "POST" : "GET",
        body: body && JSON.stringify(body),
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: "Bearer " + token } : {}),
        },
      });
      assert.equal(res.status, status, route);
      assert.match(res.headers.get("content-type"), /application\/json/);
      assert.equal(res.headers.get("cache-control"), "no-store");
      return res.json();
    }
    assert.deepEqual(await call("/api/health"), { status: "ok" });
    assert.equal((await call("/api/matches")).matches[0].id, "demo");
    const earlier = { cycle: 1, result: "Australia won by 16 runs" };
    const latest = { cycle: 12, result: "India won by 4 wickets" };
    await pool.query(
      "INSERT INTO match_results VALUES ('demo', 1, $1), ('demo', 12, $2)",
      [earlier, latest],
    );
    assert.deepEqual((await call(path + "/results")).results, [
      latest,
      earlier,
    ]);
    assert.deepEqual((await call(path + "/results?cycle=1")).results, [
      earlier,
    ]);
    assert.deepEqual((await call(path + "/results?cycle=99")).results, []);
    const identity = {
      email: "contract@example.test",
      name: "Cricket fan",
      password: randomUUID(),
    };
    const { token, user } = await call(
      "/api/auth/signup",
      identity,
      undefined,
      201,
    );
    assert.equal(user.role, "fan");
    assert.equal(
      (await call("/api/auth/login", identity, undefined, 200, 1)).user.id,
      user.id,
    );
    await call(path + "/simulate", {}, token, 403);
    await call(path + "/ask", { question: "Score?" }, undefined, 401);
    const pick = { innings: 1, over: 1, bucket: "6-10" };
    assert.equal(
      (await call(path + "/predictions", pick, token, 201)).prediction.bucket,
      pick.bucket,
    );
    await call(path + "/predictions", pick, token, 409, 1);
    for (const { origin } of servers) {
      const ws = new WebSocket(
        origin.replace("http:", "ws:") + "/ws?matchId=demo&since=0",
      );
      clients.push(ws);
      assert.equal(
        JSON.parse((await once(ws, "message"))[0]).type,
        "score_update",
      );
    }
    const messages = clients.map((ws) => once(ws, "message"));
    await call(path + "/chat", { text: "Good bowling!" }, token, 201);
    for (const message of await Promise.all(messages))
      assert.equal(JSON.parse(message[0]).type, "chat_message");
    assert.equal(
      (await call(path + "/chat", undefined, undefined, 200, 1)).messages[0]
        .text,
      "Good bowling!",
    );
    await pool.query("UPDATE users SET role='admin' WHERE id=$1", [user.id]);
    const deliveries = clients.map(
      (ws) =>
        new Promise((resolve) => {
          const onMessage = (raw) => {
            const event = JSON.parse(raw);
            if (event.type === "ball") {
              ws.off("message", onMessage);
              resolve(event);
            }
          };
          ws.on("message", onMessage);
        }),
    );
    await call(path + "/simulate", { action: "step" }, token, 200, 1);
    for (const event of await Promise.all(deliveries)) {
      assert.equal(event.type, "ball");
      assert.equal(event.seq, 1);
    }
    let row;
    do {
      row = await advance(pool, 0, settlePredictions);
    } while (row.score.legal < 6);
    const { match } = await call(path + "/scorecard");
    const { balls } = await call(path + "/balls?since=1");
    assert.deepEqual(
      balls.map((b) => b.seq),
      Array.from({ length: match.seq - 1 }, (_, i) => i + 2),
    );
    assert.equal((await call(path + "/leaderboard")).leaderboard[0].settled, 1);
    const answer = await call(
      path + "/ask",
      { question: "How many runs in the last one over?" },
      token,
    );
    assert.ok(answer.answer.includes(match.innings[0].runs + " runs"));
    assert.equal(answer.evidence.at(-1).href, "#ball-" + match.seq);
    assert.equal(
      (await call(path + "/rewind?since=1")).deliveries,
      balls.length,
    );
    assert.equal((await call(path + "/summary")).highlights.length, 3);
    await call("/api/auth/logout", {}, token);
    await call("/api/me", undefined, token, 401, 1);
    await pool.query("UPDATE sessions SET expires_at=now()");
    await expireCredentials(pool);
    assert.equal((await pool.query("SELECT * FROM sessions")).rowCount, 0);
  },
);
