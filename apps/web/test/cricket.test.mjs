import test from "node:test";
import assert from "node:assert/strict";
import {
  fallbackCommentary,
  match,
  nextState,
  overs,
  rate,
  snapshot,
} from "../server/cricket.mjs";
import { ballCommentary, spokenCommentary } from "../shared/commentary.mjs";

function playing() {
  let state = match();
  let seq = 0;
  return {
    play(outcome) {
      const event = nextState(state, outcome, ++seq, new Date(0).toISOString());
      state = event.state;
      return event.ball;
    },
    get state() {
      return state;
    },
    get inn() {
      return state.innings.at(-1);
    },
  };
}

test("extras, free hits, strike and innings rates use legal balls", () => {
  const game = playing();
  const first = game.inn.bat[0].name;
  assert.equal(game.play({ extra: "wide", runs: 1 }).legal, false);
  assert.equal(snapshot(game.state, 1, null).predictionOver, 2);
  game.play({ bat: 1, extra: "noBall", runs: 1 });
  assert.equal(game.inn.striker, 1);
  game.play({ extra: "wide", runs: 1 });
  assert.equal(game.play({ wicket: "caught" }).wicket, null);
  assert.equal(game.inn.wickets, 0);
  assert.equal(game.play({ wicket: "run out" }).wicket, "run out");
  game.play({ extra: "legBye", runs: 1 });
  assert.equal(game.inn.bowl[0].wickets, 0);
  assert.equal(game.inn.bowl[0].runs, 4);
  assert.equal(game.inn.bat[0].name, first);
  assert.equal(game.inn.legal, 3);
  assert.equal(game.inn.runs, 5);
  assert.equal(overs(17), "2.5");
  assert.equal(rate(34, 17), 12);
});

test("illegal deliveries are distinguished from the legal ball number", () => {
  const game = playing();
  const firstWide = game.play({ extra: "wide", runs: 1 });
  const secondWide = game.play({ extra: "wide", runs: 1 });
  const legalWicket = game.play({ wicket: "bowled" });

  assert.equal(firstWide.delivery, "0.1 wd");
  assert.equal(secondWide.delivery, "0.1 wd (2)");
  assert.equal(legalWicket.delivery, "0.1");
});

test("fallback commentary uses names, varied phrasing and clear extras", () => {
  const ball = {
    bowler: "Adam Zampa",
    batsman: "Jasprit Bumrah",
    batRuns: 0,
    runs: 1,
    extraRuns: 1,
    extra: "wide",
    wicket: null,
  };
  assert.equal(fallbackCommentary(ball), "Wide called; 1 run added.");
  assert.equal(
    fallbackCommentary({ ...ball, extra: "legBye" }),
    "Adam Zampa to Jasprit Bumrah: 1 run in leg byes.",
  );
  assert.equal(
    fallbackCommentary({ ...ball, extra: "bye" }),
    "Adam Zampa to Jasprit Bumrah: 1 run in byes, none off the bat.",
  );
  const six = {
    seq: 1,
    bowler: "Josh Hazlewood",
    batsman: "Suryakumar Yadav",
    batRuns: 6,
    runs: 6,
    extraRuns: 0,
    extra: null,
    wicket: null,
  };
  assert.match(fallbackCommentary(six), /Suryakumar Yadav.*(?:six|boundary)/i);
  assert.notEqual(
    fallbackCommentary(six),
    fallbackCommentary({ ...six, seq: 2 }),
  );
});

test("generic cached commentary falls back to named delivery text", () => {
  const ball = {
    seq: 1,
    bowler: "Marcus Stoinis",
    batsman: "Axar Patel",
    batRuns: 0,
    runs: 0,
    extraRuns: 0,
    extra: null,
    wicket: "run out",
    commentarySource: "ai",
    commentary: "The batter is run out for 0 runs.",
    reusedPhrase: true,
  };
  assert.equal(ballCommentary(ball), "A run-out sends Axar Patel back.");
});

test("verified AI commentary names the batter while avoiding generic placeholders", () => {
  const ball = {
    bowler: "Hugo Ward",
    batsman: "Aarav Rao",
    batRuns: 4,
    runs: 4,
    extra: null,
    wicket: null,
    commentarySource: "ai",
    commentary: "Aarav Rao finds the boundary for four!",
  };
  assert.equal(ballCommentary(ball), ball.commentary);
});

test("spoken commentary uses natural event-specific lines in each language", () => {
  const ball = {
    seq: 1,
    bowler: "Arshdeep Singh",
    batsman: "Travis Head",
    batRuns: 6,
    runs: 6,
    extraRuns: 0,
    extra: null,
    wicket: null,
    commentarySource: "ai",
    commentary: "The batter hit the delivery for 6 runs.",
    reusedPhrase: true,
  };
  assert.equal(
    spokenCommentary(ball, "en"),
    "Six! Travis Head clears the boundary.",
  );
  assert.equal(spokenCommentary(ball, "hi"), "Travis Head का छक्का!");
  assert.equal(
    spokenCommentary(ball, "hinglish"),
    "Six! Travis Head ne chhakka lagaya.",
  );
});

test("completed overs, maidens, all out, chase, tie and restart", () => {
  const game = playing();
  for (let i = 0; i < 6; i++) game.play({ bat: 0 });
  assert.equal(game.inn.striker, 1);
  assert.equal(game.inn.bowl[0].maidens, 1);
  for (let i = 0; i < 9; i++) game.play({ wicket: "bowled" });
  const last = game.play({ wicket: "caught" });
  assert.equal(last.inningsEnd, true);
  assert.deepEqual(last.overEnd, { runs: 0, complete: false });
  assert.equal(game.inn.target, 1);
  const winning = game.play({ extra: "wide", runs: 1 });
  assert.equal(winning.result, "India won by 10 wickets");
  const restart = game.play({ bat: 2 });
  assert.equal(restart.cycle, 2);
  assert.equal(restart.seq, winning.seq + 1);

  const tie = playing();
  for (let i = 0; i < 240; i++) tie.play({ bat: 0 });
  assert.equal(tie.state.result, "Match tied");
  assert.equal(tie.inn.legal, 120);
  assert.equal(tie.inn.overTotals.length, 20);
});

test("simulated World Cup XIs use real bowlers and retain the teams across innings", () => {
  const game = playing();
  assert.equal(game.inn.bat[0].name, "Travis Head");
  assert.equal(game.play({ bat: 1 }).bowler, "Arshdeep Singh");
  for (let i = 1; i < 120; i++) game.play({ bat: 1 });
  assert.equal(game.inn.bat[0].name, "Rohit Sharma");
  assert.equal(game.inn.bat[1].name, "Virat Kohli");
  assert.equal(game.play({ bat: 0 }).bowler, "Mitchell Starc");
  assert.ok(!game.inn.bowl.some((b) => b.name === "Matthew Wade"));
  for (const inn of game.state.innings) {
    assert.equal(new Set(inn.bat.map((b) => b.name)).size, 11);
    assert.equal(new Set(inn.bowl.map((b) => b.name)).size, 5);
    assert.ok(inn.bowl.every((b) => inn.fielding.players.includes(b.name)));
  }
});

for (const [target, outcome, credited, bat] of [
  [1, { extra: "noBall", runs: 1, bat: 1 }, 1, 0],
  [2, { extra: "noBall", runs: 1, bat: 6 }, 7, 6],
  [2, { bat: 3 }, 2, 2],
  [1, { bat: 4 }, 4, 4],
  [2, { extra: "bye", runs: 3 }, 2, 0],
]) {
  test("chase needs " + target + " against " + JSON.stringify(outcome), () => {
    const game = playing();
    if (target > 1) game.play({ bat: target - 1 });
    for (let i = 0; i < 10; i++) game.play({ wicket: "caught" });
    const ball = game.play(outcome);
    assert.equal(ball.runs, credited);
    assert.equal(ball.batRuns, bat);
    assert.equal(snapshot(game.state, ball.seq, null).rrr, null);
    assert.equal(ball.result, "India won by 10 wickets");
  });
}
test("last legal ball wicket does not introduce a phantom batter", () => {
  const game = playing();
  for (let i = 0; i < 119; i++) game.play({ bat: 0 });
  game.play({ wicket: "bowled" });
  assert.equal(game.state.innings[0].next, 2);
});
