// Explicit opt-in only. One delivery, one recap, one moderation and one audio clip per selected language.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import assert from "node:assert/strict";
import { api } from "./server/api.mjs";
import { database, migrate } from "./server/db.mjs";
import { authSchema } from "./server/auth.mjs";
import { chatSchema } from "./server/chat.mjs";
import { budgetSchema } from "./server/budget.mjs";
import { matchSchema, initialiseMatch, advance } from "./server/matches.mjs";
import {
  commentarySchema,
  enqueueCommentary,
  processCommentary,
} from "./server/intelligence.mjs";
import {
  summarySchema,
  enqueueInningsSummary,
  processSummary,
} from "./server/summaries.mjs";
import { radioSchema } from "./server/radio.mjs";
if (!process.env.GEMINI_API_KEY || !process.env.TEST_DATABASE_URL)
  throw new Error("Set GEMINI_API_KEY and a dedicated TEST_DATABASE_URL");
const url = new URL(process.env.TEST_DATABASE_URL);
const schema = "smoke_" + randomUUID().replaceAll("-", "");
const owner = database(url.toString());
await owner.query("CREATE SCHEMA " + schema);
url.searchParams.set("options", "-c search_path=" + schema);
const pool = database(url.toString());
const dispatch = api(pool);
const server = createServer((req, res) =>
  dispatch(req, res, new URL(req.url, "http://localhost")),
);
try {
  await migrate(
    pool,
    matchSchema +
      authSchema +
      chatSchema +
      commentarySchema +
      summarySchema +
      radioSchema +
      budgetSchema,
  );
  await initialiseMatch(pool);
  let ball;
  do {
    ball = await advance(pool, 0, enqueueInningsSummary);
  } while (!ball.inningsEnd);
  await enqueueCommentary(pool, ball);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const base = origin + "/api/matches/demo";
  const post = (path, body, token) =>
    fetch(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
  const { token } = await (
    await post(origin + "/api/auth/signup", {
      name: "Test fan",
      email: "test@example.test",
      password: randomUUID(),
    })
  ).json();
  const metrics = { aiFailures: 0 };
  await processCommentary(pool, metrics);
  const { balls } = await (
    await fetch(base + "/balls?since=" + (ball.seq - 1))
  ).json();
  console.log("Commentary source", balls[0].commentarySource);
  await processSummary(pool, metrics);
  const summary = await (await fetch(base + "/summary?innings=1")).json();
  console.log("Recap source", summary.source, summary.highlights.length);
  const chat = await post(
    base + "/chat",
    { text: "Nice bowling, keep it up!" },
    token,
  );
  console.log("Moderation", chat.status);
  for (const lang of process.env.TEST_ALL_LANGUAGES === "1"
    ? ["en", "hi", "hinglish"]
    : ["en"]) {
    const audio = await fetch(base + "/radio/" + ball.seq + "?lang=" + lang);
    console.log("Audio", lang, audio.status, audio.headers.get("content-type"));
    assert.equal(
      Buffer.from(await audio.arrayBuffer()).toString("ascii", 0, 4),
      "RIFF",
    );
  }
  assert.equal(chat.status, 201);
  assert.equal(balls[0].commentarySource, "ai");
  assert.equal(summary.source, "ai");
  assert.equal(summary.highlights.length, 3);
} finally {
  server.close();
  await pool.end();
  await owner.query("DROP SCHEMA " + schema + " CASCADE");
  await owner.end();
}
