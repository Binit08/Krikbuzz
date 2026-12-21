import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { redisBus } from "../server/redis.mjs";

test(
  "Redis delivers hints between instances and supports PostgreSQL-only operation",
  { skip: !process.env.TEST_REDIS_URL, timeout: 5000 },
  async (t) => {
    const prefix = "test:" + randomUUID();
    let resolveMessage;
    const event = new Promise((resolve) => {
      resolveMessage = resolve;
    });
    const source = redisBus(process.env.TEST_REDIS_URL, () => {}, prefix);
    const replica = redisBus(
      process.env.TEST_REDIS_URL,
      resolveMessage,
      prefix,
    );
    t.after(() => Promise.all([source.close(), replica.close()]));
    for (
      let attempt = 0;
      attempt < 50 && (!source.ready() || !replica.ready());
      attempt++
    )
      await setTimeout(40);
    assert.ok(source.ready());
    assert.ok(replica.ready());
    await source.publication(42);
    assert.equal(await event, "42");
    const disabled = redisBus("", () => assert.fail("No Redis was configured"));
    assert.equal(disabled.ready(), false);
    await disabled.publication(43);
  },
);
