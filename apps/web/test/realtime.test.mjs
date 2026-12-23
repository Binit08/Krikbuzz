import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { performance } from "node:perf_hooks";
import { WebSocket } from "ws";
import { database, migrate } from "../server/db.mjs";
import {
  advance,
  initialiseMatch,
  matchSchema,
  getBalls,
} from "../server/matches.mjs";
import { redisBus } from "../server/redis.mjs";
import { realtime } from "../server/realtime.mjs";

const fanCount = Number(process.env.TEST_FAN_COUNT ?? 50);
test(
  fanCount +
    " clients receive each delivery within one second and replay in order",
  { skip: !process.env.TEST_DATABASE_URL, timeout: 12000 },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL);
    const schema = "realtime_" + randomBytes(6).toString("hex");
    const admin = database(url.toString());
    await admin.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const pool = database(url.toString());
    const servers = [];
    const clients = [];
    t.after(async () => {
      for (const client of clients) client.terminate();
      for (const { server, stream, bus } of servers) {
        await stream.close();
        await bus.close();
        await new Promise((resolve) => server.close(resolve));
      }
      await pool.end();
      await admin.query("DROP SCHEMA " + schema + " CASCADE");
      await admin.end();
    });
    await migrate(pool, matchSchema);
    await initialiseMatch(pool);
    for (let i = 0; i < 2; i++) {
      const server = createServer();
      const stream = realtime(server, pool, (request, socket) =>
        socket.destroy(),
      );
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const bus = redisBus(process.env.TEST_REDIS_URL, stream.pump, schema);
      servers.push({ server, stream, bus });
    }
    function connect(index, since = 0) {
      const port = servers[index].server.address().port;
      const ws = new WebSocket(
        "ws://127.0.0.1:" + port + "/ws?matchId=demo&since=" + since,
      );
      const received = [];
      clients.push(ws);
      return new Promise((resolve, reject) => {
        ws.on("error", reject);
        ws.on("message", (input) => {
          const event = JSON.parse(input);
          if (event.type === "ball")
            received.push({
              seq: event.seq,
              at: performance.now(),
              dispatch: event.dispatchAtMs,
            });
          if (event.type === "score_update") resolve({ received, ws });
        });
      });
    }
    const fans = await Promise.all(
      Array.from({ length: fanCount }, (_, index) => connect(index % 2)),
    );
    const latencies = [];
    for (let seq = 1; seq <= 5; seq++) {
      const at = performance.now();
      const timing = {};
      await advance(pool, 0, undefined, undefined, timing);
      assert.ok(Number.isFinite(timing.commitMs) && timing.commitMs >= 0);
      assert.ok(Number.isSafeInteger(timing.committedAtMs));
      if (seq <= 3) void servers[0].bus.publication(seq);
      if (seq === 3) await Promise.all(servers.map(({ bus }) => bus.close()));
      await Promise.all(
        fans.map(({ received, ws }) =>
          received.length >= seq
            ? null
            : new Promise((resolve) => {
                function receive() {
                  if (received.length >= seq) {
                    ws.off("message", receive);
                    resolve();
                  }
                }
                ws.on("message", receive);
              }),
        ),
      );
      for (const { received } of fans) {
        assert.deepEqual(
          received.map((ball) => ball.seq),
          Array.from({ length: seq }, (_, index) => index + 1),
        );
        assert.ok(Number.isSafeInteger(received.at(-1).dispatch));
        latencies.push(received.at(-1).at - at);
      }
    }
    assert.ok(
      (await getBalls(pool, "demo", 0)).every(
        (ball) => !("dispatchAtMs" in ball),
      ),
    );
    const replay = await connect(1, 2);
    assert.deepEqual(
      replay.received.map((ball) => ball.seq),
      [3, 4, 5],
    );
    const max = Math.max(...latencies);
    const p95 = latencies.sort((a, b) => a - b)[
      Math.ceil(latencies.length * 0.95) - 1
    ];
    t.diagnostic(
      "All " +
        latencies.length +
        " receives, max " +
        max.toFixed(1) +
        " ms, p95 " +
        p95.toFixed(1) +
        " ms",
    );
    assert.ok(max < 1000);
  },
);
