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
  synthesizeText,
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
    assert.equal(payload.generation_config.speech_config[0].voice, "Puck");
    assert.match(payload.input[0].content[0].text, /चौका/);
    assert.match(
      payload.input[0].content[0].annotations[0].style,
      /lively but natural.*brisk.*brighter punch/s,
    );
    return Response.json({
      steps: [
        {
          type: "model_output",
          content: [{ type: "audio", data: audio.toString("base64") }],
        },
      ],
    });
  });
  const ball = {
    bowler: "Ward",
    batsman: "Rao",
    batRuns: 4,
    runs: 4,
    extraRuns: 0,
    extra: null,
    wicket: null,
  };
  assert.deepEqual(await synthesize(ball, "hi"), audio);
  mock.mock.mockImplementation(async (_url, request) => {
    const payload = JSON.parse(request.body);
    assert.equal(
      payload.input[0].content[0].text,
      "You missed 2 deliveries. 5 runs, no wickets, 1 four and no sixes.",
    );
    return Response.json({
      steps: [
        {
          type: "model_output",
          content: [{ type: "audio", data: audio.toString("base64") }],
        },
      ],
    });
  });
  assert.deepEqual(
    await synthesizeText(
      "You missed 2 deliveries. 5 runs, no wickets, 1 four and no sixes.",
      "en",
    ),
    audio,
  );
  mock.mock.mockImplementation(async () => Response.json({ steps: [] }));
  await assert.rejects(synthesize(ball, "hi"), /invalid audio/);
});

test("rewind audio is Gemini-generated, cached and empty ranges are rejected", async (t) => {
  withKey(t);
  const oldLimit = process.env.GEMINI_RADIO_DAILY_LIMIT;
  process.env.GEMINI_RADIO_DAILY_LIMIT = "10";
  t.after(() => {
    if (oldLimit === undefined) delete process.env.GEMINI_RADIO_DAILY_LIMIT;
    else process.env.GEMINI_RADIO_DAILY_LIMIT = oldLimit;
  });
  const clip = wav();
  const cache = new Map();
  const pool = {
    async query(sql, args = []) {
      if (sql.includes("SELECT *, now() AS clock FROM matches"))
        return { rows: [{ seq: 8 }] };
      if (sql.includes("SELECT count(*)::int AS deliveries"))
        return {
          rows: [
            args[1] === 7
              ? { deliveries: 1, runs: 4, wickets: 0, fours: 1, sixes: 0 }
              : { deliveries: 0, runs: 0, wickets: 0, fours: 0, sixes: 0 },
          ],
        };
      if (sql.includes("SELECT audio FROM radio_recaps")) {
        const key = args.join(":");
        return { rows: cache.has(key) ? [{ audio: cache.get(key) }] : [] };
      }
      if (sql.includes("INSERT INTO radio_recaps")) {
        cache.set(args.join(":"), null);
        return { rowCount: 1 };
      }
      if (sql.includes("UPDATE radio_recaps SET audio=")) {
        cache.set(args.slice(0, 4).join(":"), args[4]);
        return { rowCount: 1 };
      }
      if (sql.includes("INSERT INTO gemini_usage")) return { rowCount: 1 };
      if (sql.includes("DELETE FROM radio_recaps")) return { rowCount: 0 };
      throw new Error("Unexpected test query.");
    },
  };
  let generated = 0;
  const server = createServer((req, res) => {
    void radioRoute(
      pool,
      req,
      res,
      new URL(req.url, "http://localhost"),
      synthesize,
      async (text, lang) => {
        generated++;
        assert.equal(
          text,
          "You missed 1 delivery. 4 runs, no wickets, 1 four and no sixes.",
        );
        assert.equal(lang, "en");
        return clip;
      },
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
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base =
    "http://127.0.0.1:" +
    server.address().port +
    "/api/matches/demo/radio/rewind";
  const url = base + "?since=7&through=8";
  const first = await fetch(url);
  assert.equal(first.status, 200);
  assert.deepEqual(Buffer.from(await first.arrayBuffer()), clip);
  const second = await fetch(url);
  assert.equal(second.status, 200);
  assert.deepEqual(Buffer.from(await second.arrayBuffer()), clip);
  assert.equal(generated, 1);
  assert.equal((await fetch(base + "?since=8&through=8")).status, 404);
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
    let recapCalls = 0;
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
        async (text) => {
          recapCalls++;
          assert.match(text, /^You missed 1 delivery\./);
          return clip;
        },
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
    const recapUrl =
      "http://127.0.0.1:" +
      server.address().port +
      "/api/matches/demo/radio/rewind?since=0&through=1";
    const recap = await fetch(recapUrl);
    assert.equal(recap.status, 200);
    assert.equal(recap.headers.get("content-type"), "audio/wav");
    assert.deepEqual(Buffer.from(await recap.arrayBuffer()), clip);
    assert.equal((await fetch(recapUrl)).status, 200);
    assert.equal(recapCalls, 1);
    assert.equal(
      (
        await fetch(
          "http://127.0.0.1:" +
            server.address().port +
            "/api/matches/demo/radio/rewind?since=1&through=1",
        )
      ).status,
      404,
    );
  },
);
