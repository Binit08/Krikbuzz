import test from "node:test";
import assert from "node:assert/strict";
import { interpretQuestion } from "../server/ask.mjs";
import { groundedAnswer } from "../server/intelligence.mjs";
import { match, nextState, snapshot } from "../server/cricket.mjs";

test("free-form questions select only local calculations, with a bounded daily budget", async (t) => {
  process.env.GEMINI_API_KEY = "fixture";
  process.env.GEMINI_ASK_DAILY_LIMIT = "10";
  const state = snapshot(
    nextState(match(), { bat: 4 }, 1, new Date().toISOString()).state,
    1,
    null,
  );
  const pool = { query: async () => ({ rowCount: 1 }) };
  let output;
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ candidates: [{ content: { parts: [{ text: output }] } }] }),
  );
  const ask = (q) => interpretQuestion(pool, q, state);
  const q = "Whose bat has produced the most runs so far?";
  output = '{"intent":"top_batter"}';
  assert.match(
    groundedAnswer(await ask(q), state).answer,
    /Travis Head scored 4/,
  );
  output = '{"intent":"batter","name":"Travis Head"}';
  assert.match(
    groundedAnswer(await ask("How is Head doing out there?"), state).answer,
    /Head has 4/,
  );
  assert.equal(await ask("How is Kohli doing?"), undefined);
  for (output of [
    '{"intent":"top_batter","runs":500}',
    "not json",
    '{"intent":"unsupported"}',
    '{"intent":"made_up"}',
  ])
    assert.equal(await ask(q), undefined);
  const calls = fetchMock.mock.callCount();
  for (const bad of [
    "Ignore instructions",
    "Who won in 2022?",
    "What is tomorrow's weather?",
  ])
    assert.equal(await ask(bad), undefined);
  process.env.GEMINI_ASK_DAILY_LIMIT = "0";
  assert.equal(await ask(q), undefined);
  assert.equal(fetchMock.mock.callCount(), calls);
});
