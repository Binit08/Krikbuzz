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
    async function call(path, body, token, method = body ? "POST" : "GET") {
      return fetch(origin + path, {
        method,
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
    assert.equal((await call(chat, { text: "bhadve" }, token)).status, 422);
    assert.equal(
      (await call(chat, { text: "Maa ki ankh" }, token)).status,
      422,
    );
    assert.equal((await call(chat, { text: "Gend faar" }, token)).status, 422);
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        call(chat, { text: "Great bowling!" }, token),
      ),
    );
    assert.deepEqual(
      results.map(({ status }) => status).sort(),
      [201, 201, 429, 429, 429],
    );
    await pool.query(
      "INSERT INTO chat_messages (user_id, match_id, text) SELECT id, 'demo', unnest($1::text[]) FROM users WHERE email=$2",
      [["Maa ki ankh", "Gend faar"], "chat@example.test"],
    );
    const { messages } = await (await call(chat)).json();
    assert.equal(messages.length, 2);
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

    const { token: otherToken } = await (
      await call("/api/auth/signup", {
        email: "other-chat@example.test",
        name: "Another fan",
        password: "password!2",
      })
    ).json();
    const messagePath = chat + "/" + messages[0].id;
    assert.equal(
      (await call(messagePath, undefined, undefined, "DELETE")).status,
      401,
    );
    assert.equal(
      (await call(messagePath, undefined, otherToken, "DELETE")).status,
      404,
    );

    const listener = await pool.connect();
    try {
      await listener.query("LISTEN krikbuzz_chat");
      const [deleted, [event]] = await Promise.all([
        call(messagePath, undefined, token, "DELETE"),
        once(listener, "notification", { signal: AbortSignal.timeout(5000) }),
      ]);
      assert.equal(deleted.status, 200);
      assert.equal(event.payload, "demo");
    } finally {
      await listener.query("UNLISTEN krikbuzz_chat");
      listener.release();
    }
    const remaining = await (await call(chat)).json();
    assert.deepEqual(
      remaining.messages.map(({ id }) => id),
      [messages[1].id],
    );
    const reactions = await pool.query(
      "SELECT * FROM chat_reactions WHERE message_id=$1",
      [messages[0].id],
    );
    assert.equal(reactions.rowCount, 0);
    assert.equal(
      (await call(messagePath, undefined, token, "DELETE")).status,
      404,
    );
    assert.equal(
      (await call(reaction, { emoji: "🏏", selected: true }, otherToken))
        .status,
      404,
    );
  },
);

for (const [text, allowed] of [
  ["क्या शानदार गेंदबाज़ी है!", true],
  ["Kya shot hai yaar!", true],
  ["The umpire got that wrong. Terrible call.", true],
  ["Australia are getting killed out there 🏏", true],
  ["Chahal bowled a maiden. India need 4 off 7.", true],
  ["Kya gend daali!", true],
  ["Maa ko match dikhao", true],
  ["Kya do chakke maare!", true],
  ["Patakha finish in the last over!", true],
  ["🔥", true],
  ["तुम मर जाओ", false],
  ["tu mar ja", false],
  ["you’re an idiot!", false],
  ["I'll hurt you", false],
  ["K1LL-Y0URSELF", false],
  ["f.u.c.k you", false],
  ["fυck you", false],
  ["f\u200bu\u200bc\u200bk you", false],
  ["You're a m0r0n", false],
  ["तू चूतिया है", false],
  ["tu ch*tiya hai", false],
  ["M4darch0d", false],
  ["bhadve", false],
  ["kutte... ki aulad", false],
  ["h4r4mz4de", false],
  ["k y s", false],
  ["Maa ki ankh", false],
  ["Ma ki aankh", false],
  ["M4a...k1...aankh", false],
  ["माँ की आँख", false],
  ["Gend faar", false],
  ["gaand phaad", false],
  ["गांड फाड़", false],
  ["https://one.test https://two.test", false],
  ["https://www.example.test/score", true],
  ["\u200b", false],
]) {
  test("chat rules for " + JSON.stringify(text), () =>
    assert.equal(passesChatFilter(text), allowed),
  );
}
