import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { database, migrate } from "../server/db.mjs";
import { adminSchema } from "../server/admin.mjs";
import { authSchema } from "../server/auth.mjs";
import { advance, initialiseMatch, matchSchema } from "../server/matches.mjs";
import { commentarySchema } from "../server/intelligence.mjs";
import { pushSchema } from "../server/notifications.mjs";
import { api } from "../server/api.mjs";

test(
  "admin controls are protected and pauses expire",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL);
    const schema = "admin_" + randomUUID().replaceAll("-", "");
    const admin = database(url.toString());
    await admin.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const pool = database(url.toString());
    const dispatch = api(pool, {
      deliver: (interval) => advance(pool, interval),
      interval: 2800,
    });
    const server = createServer((req, res) =>
      dispatch(req, res, new URL(req.url, "http://localhost")),
    );
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
      await admin.query("DROP SCHEMA " + schema + " CASCADE");
      await admin.end();
    });
    await migrate(
      pool,
      authSchema + matchSchema + commentarySchema + pushSchema + adminSchema,
    );
    await initialiseMatch(pool);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    const simulate = "/api/matches/demo/simulate";
    function call(path, body, token) {
      return fetch(origin + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: body && JSON.stringify(body),
      });
    }
    assert.equal((await call(simulate, { action: "step" })).status, 401);
    const { token, user } = await (
      await call("/api/auth/signup", {
        email: "admin@example.test",
        password: "password!1",
        name: "Operator",
      })
    ).json();
    assert.equal((await call(simulate, { action: "step" }, token)).status, 403);
    await pool.query("UPDATE users SET role='admin' WHERE id=$1", [user.id]);
    assert.equal(
      (await call(simulate, { action: "pause" }, token)).status,
      200,
    );
    const audit = await pool.query(
      "SELECT actor_id,action,target,outcome FROM admin_audit",
    );
    assert.equal(audit.rows.at(-1).actor_id, user.id);
    assert.equal(audit.rows.at(-1).action, "pause");
    assert.equal(audit.rows.at(-1).target, "demo");
    assert.equal(audit.rows.at(-1).outcome, "success");
    assert.equal((await call(simulate, { action: "step" }, token)).status, 409);
    assert.equal(
      (await call(simulate, { action: "pause" }, token)).status,
      409,
    );
    assert.equal(
      (await (await call("/api/admin/metrics", undefined, token)).json())
        .running,
      false,
    );
    await pool.query(
      "UPDATE matches SET paused_until=now()-interval '1 second' WHERE id='demo'",
    );
    assert.equal((await call(simulate, {}, token)).status, 200);
    const status = await (
      await call("/api/admin/metrics", undefined, token)
    ).json();
    assert.equal(status.running, true);
    assert.equal(status.seq, 1);
    await pool.query(`INSERT INTO balls(match_id,seq,data)
      SELECT 'demo',i,jsonb_build_object('seq',i) FROM generate_series(2,1103) i`);
    await pool.query("UPDATE matches SET seq=1103 WHERE id='demo'");
    const replay = await call("/api/matches/demo/balls?since=3");
    assert.equal(replay.status, 200);
    const { balls } = await replay.json();
    assert.deepEqual(
      balls.map((b) => b.seq),
      Array.from({ length: 1100 }, (_, i) => i + 4),
    );
    assert.equal((await call("/api/matches/demo/balls?since=-1")).status, 400);
    assert.deepEqual(await (await call("/api/health")).json(), {
      status: "ok",
    });
  },
);
