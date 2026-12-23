import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import {
  allowedOrigin,
  readJson,
  securityHeaders,
  string,
} from "../server/http.mjs";

test("oversized JSON requests fail and release the connection body", async () => {
  const request = Readable.from(["x".repeat(16385)]);
  request.setEncoding("utf8");
  await assert.rejects(readJson(request), { status: 413 });
});

test("security headers enforce HTTPS and restrictive content boundaries", () => {
  const headers = new Map();
  const response = {
    setHeader(name, value) {
      headers.set(name, value);
    },
  };
  const request = {
    headers: { "x-forwarded-proto": "https" },
    socket: { encrypted: true, remoteAddress: "127.0.0.1" },
  };
  securityHeaders(request, response);
  assert.match(headers.get("Content-Security-Policy"), /default-src 'self'/);
  assert.match(headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
  assert.equal(
    headers.get("Strict-Transport-Security"),
    "max-age=31536000; includeSubDomains",
  );
});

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
