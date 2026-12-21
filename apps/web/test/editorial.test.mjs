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
  const line = "Rao adds 4 off Ward, taking the score to 33 for 1.";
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
