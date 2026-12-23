import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { promisify } from "node:util";
import { HttpError, json, readJson, string } from "./http.mjs";
import { transaction } from "./db.mjs";

export const authSchema = `
  CREATE TABLE IF NOT EXISTS users (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text UNIQUE NOT NULL,
    name text NOT NULL, password text NOT NULL,
    role text NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin'))
  );
  CREATE TABLE IF NOT EXISTS sessions (
    digest text PRIMARY KEY, user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
  CREATE INDEX IF NOT EXISTS session_owner ON sessions(user_id);
  CREATE TABLE IF NOT EXISTS auth_limits (
    source text PRIMARY KEY, attempts integer NOT NULL, deadline timestamptz NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auth_limit_expiry ON auth_limits(deadline);
`;

const derive = promisify(scrypt);
const digest = (token) => createHash("sha256").update(token).digest("hex");
const dummy = "00".repeat(16) + ":" + "00".repeat(64);
export const demoJudgeCredentials = {
  email: "judge@krikbuzz.invalid",
  password: "KrikbuzzJudge2026",
};

function publicUser({ id, email, name, role }) {
  return { id, email, name, role };
}

async function passwordHash(password, salt) {
  return derive(password, salt, 64);
}

export async function provisionDemoJudge(pool) {
  const salt = randomBytes(16).toString("hex");
  const password =
    salt +
    ":" +
    (await passwordHash(demoJudgeCredentials.password, salt)).toString("hex");
  await pool.query(
    `INSERT INTO users(email, name, password, role)
     VALUES ($1, 'Demo Judge', $2, 'admin')
     ON CONFLICT (email) DO UPDATE SET
       name=excluded.name, password=excluded.password, role='admin'`,
    [demoJudgeCredentials.email, password],
  );
}

function bearer(request) {
  const match = request.headers.authorization?.match(
    /^Bearer ([A-Za-z0-9_-]{43})$/i,
  );
  if (!match) throw new HttpError(401, "Sign in to continue.");
  return digest(match[1]);
}

export async function requireUser(pool, request, role) {
  const key = bearer(request);
  const {
    rows: [user],
  } = await pool.query(
    "SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.digest = $1 AND s.expires_at > now()",
    [key],
  );
  if (!user) throw new HttpError(401, "Your session expired. Sign in again.");
  if (role && user.role !== role)
    throw new HttpError(403, "Administrator access required.");
  return user;
}

async function limit(pool, request) {
  let source = request.socket?.remoteAddress;
  if (process.env.TRUST_PROXY === "1") {
    const trustedProxyIPs = process.env.TRUSTED_PROXY_IPS
      ?.split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    if (
      trustedProxyIPs?.length &&
      !trustedProxyIPs.includes(request.socket?.remoteAddress)
    )
      throw new HttpError(503, "Request proxy is not trusted.");
    const forwarded = request.headers["x-forwarded-for"];
    if (typeof forwarded === "string") {
      const candidate = forwarded.split(",").at(-1)?.trim();
      if (
        isIP(candidate) &&
        (!trustedProxyIPs?.length ||
          trustedProxyIPs.includes(request.socket?.remoteAddress))
      )
        source = candidate;
    }
  }
  const {
    rows: [row],
  } = await pool.query(
    `
    INSERT INTO auth_limits VALUES ($1, 1, now() + interval '1 minute')
    ON CONFLICT (source) DO UPDATE SET
      attempts = CASE WHEN auth_limits.deadline < now() THEN 1 ELSE auth_limits.attempts + 1 END,
      deadline = CASE WHEN auth_limits.deadline < now() THEN excluded.deadline ELSE auth_limits.deadline END
    RETURNING attempts
  `,
    [digest(source || "unknown")],
  );
  if (row.attempts > 15)
    throw new HttpError(429, "Too many attempts. Try again in a minute.");
}

async function issue(client, user) {
  const token = randomBytes(32).toString("base64url");
  await client.query("INSERT INTO sessions(digest, user_id) VALUES ($1, $2)", [
    digest(token),
    user.id,
  ]);
  return { token, user: publicUser(user) };
}

export async function authRoute(pool, request, response, path) {
  const { method } = request;
  if (method === "GET" && path === "/api/me") {
    json(response, { user: await requireUser(pool, request) });
    return true;
  }
  if (method === "POST" && path === "/api/auth/logout") {
    await pool.query("DELETE FROM sessions WHERE digest = $1", [
      bearer(request),
    ]);
    json(response, { status: "ok" });
    return true;
  }
  const signup = path === "/api/auth/signup";
  if (method !== "POST" || (!signup && path !== "/api/auth/login"))
    return false;
  const body = await readJson(request);
  const email = string(body.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email))
    throw new HttpError(400, "Enter a valid email address.");
  const password = body.password;
  if (
    typeof password !== "string" ||
    !password.isWellFormed() ||
    password.length < 8 ||
    password.length > 128
  )
    throw new HttpError(400, "Use a password between 8 and 128 characters.");
  const name = signup ? string(body.name, 35) : "";
  await limit(pool, request);
  if (signup) {
    const salt = randomBytes(16).toString("hex");
    const stored =
      salt + ":" + (await passwordHash(password, salt)).toString("hex");
    const session = await transaction(pool, async (client) => {
      const {
        rows: [user],
      } = await client.query(
        "INSERT INTO users(email, name, password) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role",
        [email, name, stored],
      );
      if (!user)
        throw new HttpError(409, "An account already uses this email.");
      return issue(client, user);
    });
    json(response, session, 201);
  } else {
    const {
      rows: [user],
    } = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    const [salt, hash] = (user?.password ?? dummy).split(":");
    if (
      !timingSafeEqual(
        await passwordHash(password, salt),
        Buffer.from(hash, "hex"),
      ) ||
      !user
    )
      throw new HttpError(401, "Email or password is incorrect.");
    json(response, await issue(pool, user));
  }
  return true;
}

export async function expireCredentials(pool) {
  await pool.query("DELETE FROM sessions WHERE expires_at <= now()");
  await pool.query("DELETE FROM auth_limits WHERE deadline <= now()");
  await pool.query(
    "DELETE FROM chat_limits WHERE at <= now()-interval '10 seconds'",
  );
  await pool.query(
    "DELETE FROM service_metrics WHERE at <= now()-interval '1 day'",
  );
}
