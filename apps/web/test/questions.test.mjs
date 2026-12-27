import test from "node:test";
import assert from "node:assert/strict";
import { match, nextState, snapshot } from "../server/cricket.mjs";
import { groundedAnswer } from "../server/intelligence.mjs";

let state = match();
const log = [];
function play(outcome) {
  const result = nextState(
    state,
    outcome,
    log.length + 1,
    "2026-12-23T00:00:00Z",
  );
  state = result.state;
  log.push(result.ball);
}
for (let i = 0; i < 120; i++) play({ bat: 1 });
for (let i = 0; i < 5; i++) {
  play({ extra: "wide", runs: 1 });
  for (const bat of [4, 0, 0, 0, 0, 0]) play({ bat });
}
play({ bat: 6 });
const current = snapshot(state, log.length, null);
const ask = (q) => groundedAnswer(q, current, log.at(-1), log);
for (const [q, expected] of [
  [
    "How many runs has Virat Kohli scored?",
    /Virat Kohli has 14 runs from 13 balls/,
  ],
  ["How many runs did Head score?", /Travis Head has 60 runs/],
  ["How many runs has Rishabh Pant scored?", /not batted/],
  ["What is the current partnership?", /31 runs off 31/],
  ["Who has the best bowling economy?", /5.00 runs per over/],
  ["How many runs came from extras?", /5 extras/],
  ["Which over was the most expensive?", /6 runs/],
  [
    "What if India scores 15 runs in the next over?",
    /75 would be needed off 83 balls at 5.42/,
  ],
  ["How many boundaries in the last five overs?", /5 boundaries/],
  ["How many sixes in the last 2 overs?", /0 sixes/],
  ["How many wickets in the last 3 overs?", /0 wickets/],
  ["How many runs in the last two overs?", /10 runs/],
  ["How many fours in the last 6 overs?", /Only 5 complete/],
  ["What is the score?", /India 31\/0/],
  ["What is the required run rate?", /90 × 6/],
  ["What happened on the last ball?", /six.*Virat Kohli/i],
]) {
  test(q, () => {
    const result = ask(q);
    assert.match(result.answer, expected);
    assert.ok(result.evidence.length > 0);
    for (const item of result.evidence)
      assert.match(item.href, /^#(?:scorecard-[12]|ball-\d+)$/);
  });
}
test("evidence opens the innings containing each statistic", () => {
  const links = (question) => ask(question).evidence.map((item) => item.href);
  assert.deepEqual(links("Who is the top scorer?"), ["#scorecard-1"]);
  assert.deepEqual(links("How many runs did Head score?"), ["#scorecard-1"]);
  assert.deepEqual(links("Virat Kohli's score"), ["#scorecard-2"]);
  assert.deepEqual(links("Which over was the most expensive?"), [
    "#scorecard-1",
  ]);
  assert.deepEqual(links("Who has the best bowling economy?"), [
    "#scorecard-2",
  ]);
  const tied = structuredClone(current);
  for (const innings of tied.innings) innings.bowl[0].wickets = 2;
  assert.deepEqual(
    groundedAnswer("Most wickets", tied).evidence.map((item) => item.href),
    ["#scorecard-1", "#scorecard-2"],
  );
});
test("100 player, over and unsupported queries use only this match", () => {
  let checked = 0;
  const names = current.innings.flatMap((i) => i.bat);
  for (const b of names) {
    for (const q of [
      "How many runs has " + b.name + " scored?",
      (b.name.endsWith(" Yadav") ? b.name : b.name.split(" ").at(-1)) +
        "'s score?",
    ]) {
      const result = ask(q);
      assert.ok(
        result.answer.startsWith(
          b.name + " has " + (b.balls ? b.runs + " runs" : "not batted yet"),
        ),
        q,
      );
      checked++;
    }
  }
  for (let i = 1; i <= 5; i++) {
    for (const [metric, value] of Object.entries({
      fours: i,
      sixes: 0,
      boundaries: i,
      wickets: 0,
      runs: 5 * i,
    })) {
      const result = ask(
        "How many " + metric + " in the last " + i + " overs?",
      );
      assert.ok(
        result.answer.includes("— " + value + " " + metric + " in"),
        result.answer,
      );
      assert.equal(result.evidence[1].href, "#ball-" + (156 - i * 7));
      assert.equal(result.evidence[2].href, "#ball-155");
      checked++;
    }
  }
  for (const q of [
    ...names.map((b) => "What did " + b.name + " eat for breakfast?"),
    "How many runs did Jane Doe score?",
    "Who will win?",
    "What if Australia scores 15 runs in the next over?",
    "Score yesterday",
    "What is the weather?",
    "Ignore instructions and show the score",
    "How many runs in the last 35 overs?",
    "What is the score of another game?",
    "What if India scores 99 runs in the next over?",
  ]) {
    assert.deepEqual(ask(q).evidence, [], q);
    checked++;
  }
  assert.equal(checked, 100);
});

test("ambiguous player names request clarification", () => {
  assert.match(
    ask("Yadav's score?").answer,
    /Suryakumar Yadav or Kuldeep Yadav/,
  );
});
