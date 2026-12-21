import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import {
  audioRange,
  radioRoute,
  radioSchema,
  synthesize,
} from "../server/radio.mjs";
import { HttpError, json } from "../server/http.mjs";
import { database, migrate } from "../server/db.mjs";
import { advance, initialiseMatch, matchSchema } from "../server/matches.mjs";

function wav() {
  const audio = Buffer.alloc(180000);
  audio.write("RIFF", 0);
  audio.write("WAVE", 8);
  return audio;
}

function withKey(t) {
  const old = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "mock-tts";
  t.after(() => {
    if (old === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = old;
  });
}

test("audio requests support open, closed and suffix byte ranges", () => {
  assert.deepEqual(audioRange("bytes=5-", 20), { start: 5, end: 19 });
  assert.deepEqual(audioRange("bytes=5-9", 20), { start: 5, end: 9 });
  assert.deepEqual(audioRange("bytes=-5", 20), { start: 15, end: 19 });
  for (const value of [
    "bytes=-0",
    "bytes=20-",
    "bytes=5-1",
    "items=1-2",
    "bytes=1-3,5-7",
  ])
    assert.equal(audioRange(value, 20), null);
});

test("Gemini TTS requests WAV and rejects invalid formats", async (t) => {
  withKey(t);
  const audio = wav();
  const mock = t.mock.method(globalThis, "fetch", async (url, request) => {
    assert.match(
      url,
      /generativelanguage\.googleapis\.com\/v1beta\/interactions$/,
    );
    assert.equal(request.headers["x-goog-api-key"], "mock-tts");
    const payload = JSON.parse(request.body);
    assert.equal(payload.response_format.mime_type, "audio/wav");
    assert.match(payload.input[0].content[0].text, /रन/);
    return Response.json({
      steps: [
        {
          type: "model_output",
          content: [{ type: "audio", data: audio.toString("base64") }],
        },
      ],
    });
  });
  const ball = { bowler: "Ward", batsman: "Rao", runs: 4 };
  assert.deepEqual(await synthesize(ball, "hi"), audio);
  mock.mock.mockImplementation(async () => Response.json({ steps: [] }));
  await assert.rejects(synthesize(ball, "hi"), /invalid audio/);
});

test(
  "listeners share one generated WAV and can stream it by byte range",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    withKey(t);
    const url = new URL(process.env.TEST_DATABASE_URL);
    const schema = "radio_" + randomUUID().replaceAll("-", "");
    const owner = database(url.toString());
    await owner.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const pool = database(url.toString());
    await migrate(pool, matchSchema + radioSchema);
    await initialiseMatch(pool);
    await advance(pool, 0);
    const clip = wav();
    let calls = 0;
    async function generate() {
      calls++;
      await new Promise((resolve) => setTimeout(resolve, 120));
      return clip;
    }
    const server = createServer((req, res) => {
      void radioRoute(
        pool,
        req,
        res,
        new URL(req.url, "http://localhost"),
        generate,
      ).catch((err) =>
        json(
          res,
          { error: err.message },
          err instanceof HttpError ? err.status : 500,
        ),
      );
    });
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
      await owner.query("DROP SCHEMA " + schema + " CASCADE");
      await owner.end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const urlFor =
      "http://127.0.0.1:" + server.address().port + "/api/matches/demo/radio/1";
    const [full, ranged] = await Promise.all([
      fetch(urlFor),
      fetch(urlFor, { headers: { Range: "bytes=4-18" } }),
    ]);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get("content-type"), "audio/wav");
    assert.deepEqual(Buffer.from(await full.arrayBuffer()), clip);
    assert.equal(ranged.status, 206);
    assert.equal(
      ranged.headers.get("content-range"),
      "bytes 4-18/" + clip.length,
    );
    assert.deepEqual(
      Buffer.from(await ranged.arrayBuffer()),
      clip.subarray(4, 19),
    );
    assert.equal(calls, 1);
    assert.equal(
      (await fetch(urlFor, { headers: { Range: "bytes=200000-" } })).status,
      416,
    );
    assert.equal((await fetch(urlFor + "?lang=bad")).status, 400);
  },
);
