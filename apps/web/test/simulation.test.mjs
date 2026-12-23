import test from "node:test";
import assert from "node:assert/strict";
import { match, nextState, simulatedDelivery } from "../server/cricket.mjs";

const sum = (values) => values.reduce((a, b) => a + b, 0);
test("1,000 complete T20 matches reconcile deliveries, scorecards, bowling, stands and results", () => {
  let seq = 0,
    state = match();
  for (let cycle = 1; cycle <= 1000; cycle++) {
    const log = [[], []];
    do {
      const delivery = nextState(
        state,
        simulatedDelivery(++seq),
        seq,
        "2026-01-01T00:00:00Z",
      );
      state = delivery.state;
      const { ball } = delivery;
      assert.equal(ball.cycle, cycle);
      log[ball.innings - 1].push(ball);
    } while (!state.result);
    for (const [index, inn] of state.innings.entries()) {
      const balls = log[index];
      const legal = balls.filter(
        (b) => !["noBall", "wide"].includes(b.extra),
      ).length;
      assert.equal(inn.legal, legal);
      assert.ok(legal <= 120 && inn.wickets <= 10);
      assert.equal(inn.runs, sum(balls.map((b) => b.runs)));
      assert.equal(
        inn.runs,
        sum(inn.bat.map((b) => b.runs)) + sum(Object.values(inn.extras)),
      );
      assert.equal(
        inn.runs,
        sum(inn.bowl.map((b) => b.runs)) + inn.extras.bye + inn.extras.legBye,
      );
      assert.equal(
        inn.runs,
        sum(inn.partnerships.map((p) => p.runs)) + inn.standRuns,
      );
      assert.equal(inn.runs, sum(inn.overTotals));
      assert.equal(inn.wickets, balls.filter((b) => b.wicket).length);
      assert.equal(inn.wickets, inn.bat.filter((b) => b.dismissal).length);
      assert.equal(
        inn.wickets,
        sum(inn.bowl.map((b) => b.wickets)) +
          balls.filter((b) => b.wicket === "run out").length,
      );
      assert.equal(legal, sum(inn.bowl.map((b) => b.balls)));
      assert.ok(inn.bowl.every((b) => b.balls <= 24));
      for (const b of inn.bat)
        assert.equal(
          b.runs,
          sum(balls.filter((x) => x.batsman === b.name).map((x) => x.batRuns)),
        );
      assert.ok(
        legal === 120 ||
          inn.wickets === 10 ||
          (index === 1 && inn.runs >= inn.target),
      );
    }
    const [first, second] = state.innings;
    assert.equal(second.target, first.runs + 1);
    if (first.runs === second.runs) assert.equal(state.result, "Match tied");
    else
      assert.ok(
        state.result.startsWith(
          (first.runs > second.runs ? first : second).batting.name + " won by ",
        ),
      );
  }
});
