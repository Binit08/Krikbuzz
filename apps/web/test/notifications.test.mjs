import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { randomUUID, createHash } from "node:crypto";
import { database, migrate } from "../server/db.mjs";
import { authSchema } from "../server/auth.mjs";
import {
  notificationRoute,
  deliverPush,
  enqueuePush,
  pushSchema,
  pushRejectionReason,
  validEndpoint,
} from "../server/notifications.mjs";

test("push diagnostics only include known provider error codes", () => {
  assert.equal(
    pushRejectionReason('{"reason":"BadWebPushTopic"}'),
    "BadWebPushTopic",
  );
  assert.equal(
    pushRejectionReason('{"error":{"status":"INVALID_ARGUMENT"}}'),
    "INVALID_ARGUMENT",
  );
  assert.equal(
    pushRejectionReason('{"reason":"https://web.push.apple.com/private"}'),
    "unknown",
  );
  assert.equal(pushRejectionReason(undefined), "unknown");
});

test("push subscriptions admit browser endpoints only", () => {
  assert.equal(
    validEndpoint("https://fcm.googleapis.com/fcm/send/example"),
    true,
  );
  for (const value of [
    "http://fcm.googleapis.com/test",
    "https://localhost/test",
    "https://fcm.googleapis.com.evil.test",
    "https://example.test@fcm.googleapis.com/test",
    "https://fcm.googleapis.com:8080/test",
  ])
    assert.equal(validEndpoint(value), false, value);
});

test(
  "wickets queue once and expired subscriptions are removed",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL);
    const schema = "wickets_" + randomUUID().replaceAll("-", "");
    const admin = database(url.toString());
    await admin.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const pool = database(url.toString());
    const previous = Object.fromEntries(
      ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"].map((name) => [
        name,
        process.env[name],
      ]),
    );
    Object.assign(process.env, {
      VAPID_PUBLIC_KEY: "test-public",
      VAPID_PRIVATE_KEY: "test-private",
      VAPID_SUBJECT: "mailto:test@example.test",
    });
    t.after(async () => {
      for (const [name, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
      await pool.end();
      await admin.query("DROP SCHEMA " + schema + " CASCADE");
      await admin.end();
    });
    await migrate(
      pool,
      authSchema +
        `CREATE TABLE balls(match_id text, seq integer, data jsonb);` +
        pushSchema,
    );
    const {
      rows: [user],
    } = await pool.query(
      "INSERT INTO users(email,name,password) VALUES ('fan@example.test','Fan','test') RETURNING id",
    );
    const endpoint = "https://fcm.googleapis.com/fcm/send/test";
    await pool.query("INSERT INTO push_subscriptions VALUES ($1,$2,$3)", [
      endpoint,
      user.id,
      { endpoint },
    ]);
    const {
      rows: [other],
    } = await pool.query(
      "INSERT INTO users(email,name,password) VALUES ('other@example.test','Other','test') RETURNING id",
    );
    const token = "a".repeat(43);
    await pool.query("INSERT INTO sessions(digest,user_id) VALUES ($1,$2)", [
      createHash("sha256").update(token).digest("hex"),
      other.id,
    ]);
    const request = Readable.from([
      JSON.stringify({
        endpoint,
        keys: {
          p256dh: Buffer.alloc(65).toString("base64url"),
          auth: Buffer.alloc(16).toString("base64url"),
        },
      }),
    ]);
    request.headers = { authorization: "Bearer " + token };
    request.method = "POST";
    await assert.rejects(
      notificationRoute(
        pool,
        request,
        {},
        new URL("https://example.test/api/notifications/subscriptions"),
      ),
      { status: 409 },
    );
    assert.equal(
      (await pool.query("SELECT user_id FROM push_subscriptions")).rows[0]
        .user_id,
      user.id,
    );
    const ball = {
      seq: 10,
      delivery: "1.4",
      batsman: "Test batter",
      wicket: "caught",
      score: { runs: 8, wickets: 1 },
    };
    await enqueuePush(pool, ball);
    await enqueuePush(pool, ball);
    await enqueuePush(pool, { ...ball, seq: 11, wicket: null });
    const received = [];
    await deliverPush(pool, async (subscription, body, options) => {
      assert.equal(Object.hasOwn(options, "topic"), false);
      received.push({ subscription, body: JSON.parse(body) });
      throw Object.assign(new Error("expired"), { statusCode: 410 });
    });
    assert.deepEqual(received, [
      {
        subscription: { endpoint },
        body: {
          title: "Wicket · Test batter",
          body: "caught at 1.4. 8/1.",
          url: "/#ball-10",
        },
      },
    ]);
    assert.equal(
      (await pool.query("SELECT * FROM push_subscriptions")).rowCount,
      0,
    );
    assert.equal((await pool.query("SELECT * FROM push_jobs")).rowCount, 0);
  },
);
