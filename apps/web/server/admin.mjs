import { requireUser } from "./auth.mjs";
import { HttpError, json, readJson } from "./http.mjs";
import { modelConfigured } from "./model.mjs";
import { getMatch } from "./matches.mjs";

export const adminSchema = `
  ALTER TABLE matches ADD COLUMN IF NOT EXISTS paused_until timestamptz;
  CREATE TABLE IF NOT EXISTS service_metrics (
    instance text PRIMARY KEY, at timestamptz NOT NULL, clients integer NOT NULL,
    replays integer NOT NULL, max_ms integer NOT NULL, ai_failures integer NOT NULL,
    ai_ms integer, redis_ready boolean NOT NULL
  );
`;

export async function updateMetrics(pool, instance, stream, ai, bus) {
  await pool.query(
    `
    INSERT INTO service_metrics VALUES ($1, now(), $2, $3, $4, $5, $6, $7)
    ON CONFLICT(instance) DO UPDATE SET at=excluded.at, clients=excluded.clients, replays=excluded.replays,
      max_ms=excluded.max_ms, ai_failures=excluded.ai_failures, ai_ms=excluded.ai_ms, redis_ready=excluded.redis_ready
  `,
    [
      instance,
      stream.clients.size,
      stream.metrics.replays,
      stream.metrics.maxLatencyMs,
      ai.aiFailures,
      ai.aiLatencyMs,
      bus.ready(),
    ],
  );
}

export async function adminRoute(pool, request, response, url, runtime) {
  const simulation = url.pathname.match(/^\/api\/matches\/([^/]+)\/simulate$/);
  if (!simulation && url.pathname !== "/api/admin/metrics") return false;
  await requireUser(pool, request, "admin");
  if (simulation && request.method === "POST") {
    const [, id] = simulation;
    await getMatch(pool, id);
    const body =
      !request.headers["transfer-encoding"] &&
      !Number(request.headers["content-length"])
        ? {}
        : await readJson(request);
    const action = body.action ?? "step";
    if (action === "pause") {
      const { rowCount } = await pool.query(
        `
        UPDATE matches SET paused_until=now()+interval '10 seconds' WHERE id=$1
        AND (paused_until IS NULL OR paused_until <= now() - interval '30 seconds')
      `,
        [id],
      );
      if (!rowCount)
        throw new HttpError(
          409,
          "Pause is limited to ten seconds with a cooldown.",
        );
    } else if (action === "resume") {
      await pool.query(
        "UPDATE matches SET paused_until=now() WHERE id=$1 AND paused_until>now()",
        [id],
      );
    } else if (action === "step" && runtime) {
      const ball = await runtime.deliver(0);
      if (!ball) throw new HttpError(409, "The simulator is paused.");
    } else throw new HttpError(400, "Choose pause, resume or step.");
    json(response, { status: "ok" });
    return true;
  }
  if (!simulation && request.method === "GET") {
    const match = await getMatch(pool);
    const {
      rows: [metrics],
    } = await pool.query(`
      SELECT count(*)::int AS instances, coalesce(sum(clients),0)::int AS clients,
        coalesce(sum(replays),0)::int AS replays, coalesce(max(max_ms),0) AS "latencyMs",
        coalesce(sum(ai_failures),0)::int AS "aiFailures", max(ai_ms) AS "aiLatencyMs",
        coalesce(bool_and(redis_ready),false) AS "redisReady" FROM service_metrics
      WHERE at > now() - interval '20 seconds'
    `);
    const {
      rows: [queues],
    } = await pool.query(`
      SELECT (SELECT count(*)::int FROM commentary_jobs WHERE NOT finished AND attempts < 4) AS "aiQueue",
        (SELECT count(*)::int FROM push_jobs) AS "pushQueue"
    `);
    json(response, {
      ...metrics,
      ...queues,
      postgres: true,
      redisConfigured: !!process.env.REDIS_URL,
      aiConfigured: modelConfigured(),
      lastDelivery: match.updated_at,
      seq: match.seq,
      running: match.running && !(match.paused_until > match.clock),
      intervalMs: runtime?.interval ?? 2800,
    });
    return true;
  }
  return false;
}
