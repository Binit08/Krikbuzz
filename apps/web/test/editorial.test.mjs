import test from "node:test";
import assert from "node:assert/strict";
import { writeCommentary, writeHighlights } from "../server/editorial.mjs";

const ball = {
  batsman: "Aarav Rao",
  bowler: "Hugo Ward",
  batRuns: 4,
  runs: 4,
  extra: null,
  wicket: null,
  delivery: "4.2",
  score: { runs: 33, wickets: 1 },
};

function replies(lines, approved = true) {
  let calls = 0;
  return async () => JSON.stringify(calls++ ? { approved } : { lines });
}

test("commentary accepts original verified phrasing and rejects unsupported claims", async () => {
  const line = "Aarav Rao finds the boundary for 4.";
  assert.equal(await writeCommentary(ball, replies([line])), line);
  await assert.rejects(
    writeCommentary(ball, replies(["Rao hits 6."])),
    /validation/,
  );
  await assert.rejects(
    writeCommentary(
      ball,
      replies(["Rao sends it through cover for 4."], false),
    ),
    /verified/,
  );
});

test("commentary facts include the players but omit running totals", async () => {
  let facts;
  const generate = async (_instruction, input) => {
    if (facts === undefined) {
      facts = input;
      return JSON.stringify({ lines: ["Aarav Rao finds the boundary for 4."] });
    }
    return JSON.stringify({ approved: true });
  };
  await writeCommentary(ball, generate);
  assert.match(JSON.stringify(facts), /Aarav Rao.*Hugo Ward/);
  assert.doesNotMatch(JSON.stringify(facts), /33/);
});

test("summaries require three verified highlights with their own source figures", async () => {
  const facts = [
    { batter: "Rao", runs: 63 },
    { over: 8, runs: 14 },
    { batters: ["Rao", "Shah"], runs: 41 },
  ];
  const lines = [
    "Rao led the batting with 63.",
    "Over 8 brought 14 runs.",
    "Rao and Shah put on 41.",
  ];
  assert.deepEqual(await writeHighlights(facts, replies(lines)), lines);
  await assert.rejects(
    writeHighlights(facts, replies(lines.slice(0, 2))),
    /number of lines/,
  );
  await assert.rejects(
    writeHighlights(facts, replies([lines[1], lines[0], lines[2]])),
    /validation/,
  );
});

test(
  "completed innings reuse one stored recap across requests",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const { database, migrate } = await import("../server/db.mjs");
    const { initialiseMatch, matchSchema } =
      await import("../server/matches.mjs");
    const { enqueueInningsSummary, getSummary, processSummary, summarySchema } =
      await import("../server/summaries.mjs");
    const { match, nextState, snapshot } =
      await import("../server/cricket.mjs");
    const { randomBytes } = await import("node:crypto");
    const url = new URL(process.env.TEST_DATABASE_URL);
    const owner = database(url.toString());
    const schema = "recap_" + randomBytes(6).toString("hex");
    await owner.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const db = database(url.toString());
    const original = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "mock-provider";
    t.after(async () => {
      if (original === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = original;
      await db.end();
      await owner.query("DROP SCHEMA " + schema + " CASCADE");
      await owner.end();
    });
    await migrate(db, matchSchema + summarySchema);
    await initialiseMatch(db);
    let state = match();
    let ball;
    for (let seq = 1; seq <= 120; seq++)
      ({ state, ball } = nextState(
        state,
        { bat: 1 },
        seq,
        new Date().toISOString(),
      ));
    const current = snapshot(state, 120, new Date());
    await enqueueInningsSummary(db, ball, state);
    await enqueueInningsSummary(db, ball, state);
    assert.equal(
      (await getSummary(db, "demo", current, 1, 1)).source,
      "pending",
    );
    assert.equal((await getSummary(db, "demo", current, 1, 2)).source, "score");
    const metrics = { aiFailures: 0 };
    let calls = 0;
    const write = async (facts) => {
      calls++;
      return facts.map(
        ({ detail }) => "Highlight from the scorecard: " + detail,
      );
    };
    await Promise.all([
      processSummary(db, metrics, write),
      processSummary(db, metrics, write),
    ]);
    const recap = await getSummary(db, "demo", current, 1, 1);
    assert.equal(calls, 1);
    assert.equal(recap.source, "ai");
    assert.equal(recap.highlights.length, 3);
    assert.match(recap.highlights[0].detail, /^Highlight from the scorecard/);
    assert.ok(recap.highlights[0].evidence);
    assert.deepEqual(
      recap.highlights.map((item) => item.href),
      ["#scorecard-1", "#stats-1", "#scorecard-1"],
    );
  },
);
