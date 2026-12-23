import test from "node:test";
import assert from "node:assert/strict";
import { getBallsBefore } from "../server/matches.mjs";

test("older delivery pages are returned in feed order", async () => {
  let query;
  let values;
  const pool = {
    async query(statement, parameters) {
      query = statement;
      values = parameters;
      return {
        rows: [{ data: { seq: 9 } }, { data: { seq: 8 } }],
      };
    },
  };

  assert.deepEqual(await getBallsBefore(pool, "demo", 10, 2), [
    { seq: 8 },
    { seq: 9 },
  ]);
  assert.match(query, /seq < \$2 ORDER BY seq DESC LIMIT \$3/);
  assert.deepEqual(values, ["demo", 10, 2]);
});
