import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { passesChatFilter, chatSchema } from "../server/chat.mjs";
import { api } from "../server/api.mjs";
import { authSchema } from "../server/auth.mjs";
import { matchSchema, initialiseMatch } from "../server/matches.mjs";
import { database, migrate } from "../server/db.mjs";

test("cricket banter passes and targeted abuse is blocked", () => {
  assert.ok(passesChatFilter("That was a killer spell. Attack the stumps! 🏏"));
  assert.ok(!passesChatFilter("You are an idiot"));
  assert.ok(!passesChatFilter("ＫＩＬＬ　ＹＯＵＲＳＥＬＦ"));
});

test(
  "chat validation, persistent approved messages, rate limit and reactions",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL);
    const schema = "chat_" + randomUUID().replaceAll("-", "");
    const admin = database(url.toString());
    await admin.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const pool = database(url.toString());
    const dispatch = api(pool);
    const server = createServer((req, res) =>
      dispatch(req, res, new URL(req.url, "http://localhost")),
    );
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
      await admin.query("DROP SCHEMA " + schema + " CASCADE");
      await admin.end();
    });
    await migrate(pool, authSchema + matchSchema + chatSchema);
    await initialiseMatch(pool);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    const chat = "/api/matches/demo/chat";
    async function call(path, body, token) {
      return fetch(origin + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: body && JSON.stringify(body),
      });
    }
    const { token } = await (
      await call("/api/auth/signup", {
        email: "chat@example.test",
        name: "Fan",
        password: "password!1",
      })
    ).json();
    assert.equal((await call(chat, { text: "Nice ball" })).status, 401);
    assert.equal((await call(chat, { text: "   " }, token)).status, 400);
    assert.equal((await call(chat, { text: "Go die" }, token)).status, 422);
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        call(chat, { text: "Great bowling!" }, token),
      ),
    );
    assert.deepEqual(
      results.map(({ status }) => status).sort(),
      [201, 201, 201, 201, 429],
    );
    const { messages } = await (await call(chat)).json();
    assert.equal(messages.length, 4);
    assert.ok(messages.every(({ text }) => text === "Great bowling!"));
    const reaction = chat + "/" + messages[0].id + "/reactions";
    for (let i = 0; i < 2; i++)
      assert.equal(
        (await call(reaction, { emoji: "🔥", selected: true }, token)).status,
        200,
      );
    const batch = await Promise.all(
      Array.from({ length: 20 }, () =>
        call(reaction, { emoji: "🔥", selected: true }, token),
      ),
    );
    assert.equal(batch.filter((r) => r.status === 429).length, 2);
    const ranked = await (await call(chat, undefined, token)).json();
    assert.deepEqual(ranked.messages[0].reactions["🔥"], {
      count: 1,
      mine: true,
    });
  },
);

for (const [text, allowed] of [
  ["क्या शानदार गेंदबाज़ी है!", true],
  ["Kya shot hai yaar!", true],
  ["तुम मर जाओ", false],
  ["tu mar ja", false],
  ["https://one.test https://two.test", false],
  ["https://www.example.test/score", true],
  ["\u200b", false],
]) {
  test("chat rules for " + JSON.stringify(text), () =>
    assert.equal(passesChatFilter(text), allowed),
  );
}
