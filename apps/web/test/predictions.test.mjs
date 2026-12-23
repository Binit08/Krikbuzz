import test from "node:test";
import assert from "node:assert/strict";
import { award } from "../server/predictions.mjs";

test("prediction ranges and incomplete overs", () => {
  const buckets = ["0-5", "6-10", "11+"];
  assert.deepEqual(
    buckets.map((pick) =>
      [5, 6, 10, 11].map((runs) => award(pick, runs, true).points),
    ),
    [
      [10, 3, 3, 0],
      [3, 10, 10, 3],
      [0, 3, 3, 10],
    ],
  );
  assert.deepEqual(award("0-5", 1, false), { status: "void", points: 0 });
});

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { database, migrate, transaction } from "../server/db.mjs";
import { authSchema } from "../server/auth.mjs";
import { matchSchema, initialiseMatch } from "../server/matches.mjs";
import { match, nextState } from "../server/cricket.mjs";
import { predictionSchema, settlePredictions } from "../server/predictions.mjs";
import { api } from "../server/api.mjs";

test(
  "simultaneous picks, first illegal delivery, settlement and leaderboard",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL);
    const schema = "predictions_" + randomUUID().replaceAll("-", "");
    const admin = database(url.toString());
    await admin.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const pool = database(url.toString());
    const dispatch = api(pool);
    const server = createServer((req, res) =>
      dispatch(req, res, new URL(req.url, "http://localhost")),
    );
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
      await admin.query("DROP SCHEMA " + schema + " CASCADE");
      await admin.end();
    });
    await migrate(pool, authSchema + matchSchema + predictionSchema);
    await initialiseMatch(pool);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    async function call(path, body, token) {
      return fetch(origin + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: body && JSON.stringify(body),
      });
    }
    async function signup(name) {
      return (
        await call("/api/auth/signup", {
          email: name + "@example.test",
          name,
          password: "password!1",
        })
      ).json();
    }
    const fan = await signup("Fan");
    const other = await signup("Second");
    const route = "/api/matches/demo/predictions";
    const pick = { innings: 1, over: 1, bucket: "0-5" };
    assert.equal((await call(route, pick)).status, 401);
    const simultaneous = await Promise.all(
      Array.from({ length: 50 }, () => call(route, pick, fan.token)),
    );
    assert.equal(simultaneous.filter((r) => r.status === 201).length, 1);
    assert.equal(simultaneous.filter((r) => r.status === 409).length, 49);
    let state = match();
    const outcomes = [{ extra: "wide", runs: 1 }, ...Array(6).fill({ bat: 0 })];
    for (const [index, outcome] of outcomes.entries()) {
      const next = nextState(
        state,
        outcome,
        index + 1,
        new Date().toISOString(),
      );
      state = next.state;
      await transaction(pool, async (db) => {
        await db.query("UPDATE matches SET seq=$1, state=$2 WHERE id='demo'", [
          index + 1,
          state,
        ]);
        await settlePredictions(db, next.ball);
        await settlePredictions(db, next.ball);
      });
      if (index === 0)
        assert.equal((await call(route, pick, other.token)).status, 409);
    }
    for (const account of [fan, other]) {
      assert.equal(
        (await call(route, { ...pick, over: 2 }, account.token)).status,
        201,
      );
    }
    await settlePredictions(pool, {
      matchId: "demo",
      cycle: 1,
      innings: 1,
      over: 2,
      overEnd: { runs: 2, complete: false },
      inningsEnd: true,
    });
    assert.equal((await pool.query("SELECT * FROM points_ledger")).rowCount, 1);
    // Earlier versions recorded zero-point entries for void overs.
    await pool.query(
      "INSERT INTO points_ledger SELECT user_id,match_id,cycle,innings,over_number,points FROM predictions WHERE status='void'",
    );
    const { leaderboard } = await (
      await call("/api/matches/demo/leaderboard")
    ).json();
    assert.deepEqual(
      leaderboard.map(({ rank, points, settled }) => ({
        rank,
        points,
        settled,
      })),
      [{ rank: 1, points: 10, settled: 1 }],
    );
    const { predictions } = await (
      await call("/api/me/predictions", undefined, fan.token)
    ).json();
    assert.equal(predictions[0].status, "void");
    assert.equal(predictions[1].actualRuns, 1);
    const { stats } = await (
      await call("/api/me/stats", undefined, fan.token)
    ).json();
    assert.deepEqual(stats, { points: 10, settled: 1, correct: 1, rank: 1 });
  },
);
