import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { database, migrate } from "../server/db.mjs";
import {
  authSchema,
  demoJudgeCredentials,
  provisionDemoJudge,
  requireUser,
} from "../server/auth.mjs";
import { api } from "../server/api.mjs";

test(
  "health, signup, login, user roles and logout",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL);
    const owner = database(url.toString());
    const schema = "auth_" + randomUUID().replaceAll("-", "");
    await owner.query("CREATE SCHEMA " + schema);
    url.searchParams.set("options", "-c search_path=" + schema);
    const pool = database(url.toString());
    t.after(async () => {
      await pool.end();
      await owner.query("DROP SCHEMA " + schema + " CASCADE");
      await owner.end();
    });
    await migrate(pool, authSchema);
    await provisionDemoJudge(pool);
    const dispatch = api(pool);
    const server = createServer((request, response) =>
      dispatch(request, response, new URL(request.url, "http://localhost")),
    );
    server.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    function call(path, body, token) {
      return fetch("http://127.0.0.1:" + server.address().port + path, {
        method: body ? "POST" : "GET",
        headers: {
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: body && JSON.stringify(body),
      });
    }
    assert.deepEqual(await (await call("/api/health")).json(), {
      status: "ok",
    });
    assert.equal((await call("/api/me")).status, 401);
    const judgeLogin = await call("/api/auth/login", demoJudgeCredentials);
    assert.equal(judgeLogin.status, 200);
    const { token: judgeToken, user: judgeUser } = await judgeLogin.json();
    assert.equal(judgeUser.role, "admin");
    await requireUser(
      pool,
      { headers: { authorization: "Bearer " + judgeToken } },
      "admin",
    );
    const identity = {
      email: randomUUID() + "@example.test",
      name: "Test fan",
      password: "Test-password-123",
      role: "admin",
    };
    const [first, second] = await Promise.all([
      call("/api/auth/signup", identity),
      call("/api/auth/signup", identity),
    ]);
    assert.deepEqual([first.status, second.status].sort(), [201, 409]);
    const { token, user } = await (first.ok ? first : second).json();
    assert.equal(user.role, "fan");
    assert.deepEqual(await (await call("/api/me", undefined, token)).json(), {
      user,
    });
    await assert.rejects(
      requireUser(
        pool,
        { headers: { authorization: "Bearer " + token } },
        "admin",
      ),
      { status: 403 },
    );
    const {
      rows: [stored],
    } = await pool.query("SELECT password FROM users WHERE id = $1", [user.id]);
    assert.match(stored.password, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
    assert.equal(
      (await call("/api/auth/login", { ...identity, password: "bad-password" }))
        .status,
      401,
    );
    const login = await call("/api/auth/login", {
      ...identity,
      email: identity.email.toUpperCase(),
    });
    assert.equal(login.status, 200);
    const secondToken = (await login.json()).token;
    assert.notEqual(secondToken, token);
    await pool.query(
      "UPDATE sessions SET expires_at = now() WHERE user_id = $1",
      [user.id],
    );
    assert.equal((await call("/api/me", undefined, secondToken)).status, 401);
    assert.equal((await call("/api/auth/logout", {}, token)).status, 200);
    assert.equal((await call("/api/me", undefined, token)).status, 401);
    // The judge login, both signup requests and two fan logins used five attempts.
    for (let i = 0; i < 10; i++)
      assert.equal(
        (
          await call("/api/auth/login", {
            ...identity,
            password: "invalid-password",
          })
        ).status,
        401,
      );
    assert.equal((await call("/api/auth/login", identity)).status, 429);
    await pool.query("DELETE FROM users WHERE id = $1", [user.id]);
  },
);
