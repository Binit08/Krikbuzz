import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  budgetSchema,
  dailyLimit,
  reserveAttempt,
  hasAudience,
} from "../server/budget.mjs";
import { database, migrate } from "../server/db.mjs";
import { adminSchema, updateMetrics } from "../server/admin.mjs";
import { matchSchema, initialiseMatch, advance } from "../server/matches.mjs";
import {
  commentarySchema,
  enqueueCommentary,
  processCommentary,
} from "../server/intelligence.mjs";

test("invalid daily limits fail closed and zero prevents provider calls", async () => {
  process.env.GEMINI_TEST_DAILY_LIMIT = "oops";
  assert.throws(() => dailyLimit("test"), /Invalid/);
  process.env.GEMINI_TEST_DAILY_LIMIT = "0";
  assert.equal(await reserveAttempt(null, "test"), false);
  delete process.env.GEMINI_TEST_DAILY_LIMIT;
  assert.equal(await reserveAttempt(null, "test"), true);
});

test(
  "replicas share limits and detect remote viewers, with score fallback at the limit",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL);
    const owner = database(url.toString());
    const schema = "budget_" + randomUUID().replaceAll("-", "");
    await owner.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const pool = database(url.toString());
    t.after(async () => {
      await pool.end();
      await owner.query("DROP SCHEMA " + schema + " CASCADE");
      await owner.end();
    });
    await migrate(
      pool,
      matchSchema + adminSchema + budgetSchema + commentarySchema,
    );
    await initialiseMatch(pool);
    process.env.GEMINI_VIEWERS_ONLY = "1";
    process.env.GEMINI_COMMENTARY_DAILY_LIMIT = "3";
    process.env.GEMINI_API_KEY = "fixture";
    assert.equal(await hasAudience(pool, 0), false);
    assert.equal(await hasAudience(pool, 1), true);
    await updateMetrics(
      pool,
      "other",
      { clients: new Set([1]), metrics: { replays: 0, maxLatencyMs: 0 } },
      { aiFailures: 0, aiLatencyMs: null },
      { ready: () => true },
    );
    assert.equal(await hasAudience(pool, 0), true);
    await pool.query(
      "UPDATE service_metrics SET at=now()-interval '20 seconds'",
    );
    assert.equal(await hasAudience(pool, 0), false);
    await advance(pool, 0, enqueueCommentary);
    const results = await Promise.all(
      Array.from({ length: 20 }, () => reserveAttempt(pool, "commentary")),
    );
    assert.equal(results.filter(Boolean).length, 3);
    await advance(pool, 0, enqueueCommentary);
    assert.equal(
      (await pool.query("SELECT * FROM commentary_jobs")).rowCount,
      1,
    );
    const mock = t.mock.method(globalThis, "fetch", async () => {
      throw new Error("Unexpected network call");
    });
    await processCommentary(pool, { aiFailures: 0 });
    assert.equal(mock.mock.callCount(), 0);
    assert.equal(
      (await pool.query("SELECT data FROM balls")).rows[0].data
        .commentarySource,
      "score",
    );
    assert.equal(
      (await pool.query("SELECT finished FROM commentary_jobs")).rows[0]
        .finished,
      true,
    );
    let delay;
    assert.equal(
      await advance(pool, 2800, undefined, (ms) => (delay = ms)),
      null,
    );
    assert.ok(delay > 0 && delay <= 2800);
  },
);
