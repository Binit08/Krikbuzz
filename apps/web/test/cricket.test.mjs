import test from "node:test";
import assert from "node:assert/strict";
import { match, nextState, overs, rate, snapshot } from "../server/cricket.mjs";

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
