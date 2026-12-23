import test from "node:test";
import assert from "node:assert/strict";
import { allowedOrigin, string } from "../server/http.mjs";

test("browser requests stay on the app host while command line clients can omit Origin", () => {
  const host = "localhost:3103";
  assert.equal(allowedOrigin({ host }), true);
  assert.equal(
    allowedOrigin({
      host,
      origin: "http://localhost:3103",
      "sec-fetch-site": "same-origin",
    }),
    true,
  );
  for (const origin of [
    "null",
    "https://other.example",
    "http://localhost:3104",
  ])
    assert.equal(allowedOrigin({ host, origin }), false);
  assert.equal(allowedOrigin({ host, "sec-fetch-site": "cross-site" }), false);
});

test("public strings allow multilingual input and reject malformed text", () => {
  assert.equal(string("  भारत 🏏 ", 35), "भारत 🏏");
  for (const text of ["name\u0000", "\ud800", "name\u202e"])
    assert.throws(() => string(text, 35), { status: 400 });
});
