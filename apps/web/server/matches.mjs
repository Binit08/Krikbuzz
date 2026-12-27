import { pipeline } from "node:stream/promises";
import { transaction } from "./db.mjs";
import { HttpError, json } from "./http.mjs";
import {
  fallbackCommentary,
  match,
  nextState,
  simulatedDelivery,
  snapshot,
} from "./cricket.mjs";

export const matchSchema = `
  CREATE TABLE IF NOT EXISTS matches (
    id text PRIMARY KEY, seq integer NOT NULL DEFAULT 0, state jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(), running boolean NOT NULL DEFAULT true
  );
  CREATE TABLE IF NOT EXISTS balls (
    match_id text NOT NULL REFERENCES matches(id), seq integer NOT NULL, data jsonb NOT NULL,
    PRIMARY KEY (match_id, seq)
  );
  CREATE TABLE IF NOT EXISTS match_results (
    match_id text NOT NULL REFERENCES matches(id), cycle integer NOT NULL, data jsonb NOT NULL,
    PRIMARY KEY (match_id, cycle)
  );
`;

export async function initialiseMatch(pool) {
  await pool.query(
    "INSERT INTO matches(id, state) VALUES ('demo', $1) ON CONFLICT DO NOTHING",
    [match()],
  );
}

export async function getMatch(db, id = "demo", lock = false) {
  const {
    rows: [row],
  } = await db.query(
    "SELECT *, now() AS clock FROM matches WHERE id = $1" +
      (lock ? " FOR UPDATE" : ""),
    [id],
  );
  if (!row) throw new HttpError(404, "Match not found.");
  return row;
}

export function current(row) {
  return snapshot(row.state, row.seq, row.updated_at);
}

export function cursor(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (!/^\d{1,10}$/.test(value) || Number(value) > 2147483647)
    throw new HttpError(400, "Use a nonnegative integer sequence.");
  return Number(value);
}

export async function getBalls(
  db,
  id,
  since,
  limit = 2147483647,
  through = 2147483647,
) {
  const { rows } = await db.query(
    "SELECT data FROM balls WHERE match_id = $1 AND seq > $2 AND seq <= $3 ORDER BY seq LIMIT $4",
    [id, since, through, limit],
  );
  return rows.map(({ data }) => data);
}

export async function getBallsBefore(db, id, before, limit = 25) {
  const { rows } = await db.query(
    "SELECT data FROM balls WHERE match_id = $1 AND seq < $2 ORDER BY seq DESC LIMIT $3",
    [id, before, limit],
  );
  return rows.reverse().map(({ data }) => data);
}

export async function advance(
  pool,
  interval,
  settle = async () => {},
  schedule,
  timing,
) {
  return transaction(
    pool,
    async (client) => {
      const row = await getMatch(client, "demo", true);
      const remaining = interval - (row.clock - row.updated_at);
      if (!row.running || row.paused_until > row.clock || remaining > 0) {
        schedule?.(
          row.running && !(row.paused_until > row.clock) ? remaining : 500,
        );
        return null;
      }
      const seq = row.seq + 1;
      const { state, ball } = nextState(
        row.state,
        simulatedDelivery(seq),
        seq,
        row.clock.toISOString(),
      );
      ball.commentary = fallbackCommentary(ball);
      ball.commentarySource = "score";
      await client.query("INSERT INTO balls VALUES ($1, $2, $3)", [
        "demo",
        seq,
        ball,
      ]);
      await client.query(
        "UPDATE matches SET seq = $1, state = $2, updated_at = $3 WHERE id = 'demo'",
        [seq, state, row.clock],
      );
      if (state.result) {
        await client.query(
          "INSERT INTO match_results VALUES ('demo', $1, $2)",
          [state.cycle, snapshot(state, seq, row.clock)],
        );
      }
      await settle(client, ball, state);
      await client.query("SELECT pg_notify('krikbuzz_balls', $1)", [
        String(seq),
      ]);
      return ball;
    },
    timing,
  );
}

export async function matchRoute(pool, request, response, url) {
  if (request.method !== "GET") return false;
  if (url.pathname === "/api/matches") {
    const { rows } = await pool.query("SELECT * FROM matches ORDER BY id");
    json(response, { matches: rows.map(current) });
    return true;
  }
  const delivery = url.pathname.match(
    /^\/api\/matches\/([^/]+)\/balls\/(\d+)$/,
  );
  if (delivery) {
    const [, id, value] = delivery;
    const seq = cursor(value);
    const [ball] = await getBalls(pool, id, seq - 1, 1, seq);
    if (!ball) throw new HttpError(404, "Delivery not found.");
    json(response, { ball });
    return true;
  }
  const match = url.pathname.match(
    /^\/api\/matches\/([^/]+)(?:\/(balls|scorecard|commentary|results))?$/,
  );
  if (!match) return false;
  const [, id, resource] = match;
  const row = await getMatch(pool, id);
  if (resource === "balls") {
    const before = url.searchParams.get("before");
    if (before !== null) {
      const limit = url.searchParams.has("limit")
        ? cursor(url.searchParams.get("limit"))
        : 25;
      if (limit < 1 || limit > 30)
        throw new HttpError(400, "Batch size must be from 1 to 30.");
      json(response, {
        balls: await getBallsBefore(pool, id, cursor(before), limit),
      });
    } else {
      const since = cursor(url.searchParams.get("since"));
      if (row.seq - since <= 500) {
        json(response, {
          balls: await getBalls(pool, id, since, 500, row.seq),
        });
      } else {
        // Preserve the full replay contract while bounding server memory.
        async function* pages() {
          let after = since;
          yield '{"balls":[';
          while (after < row.seq) {
            const page = await getBalls(pool, id, after, 500, row.seq);
            if (!page.length) throw new Error("Missing delivery history");
            yield (
              (after === since ? "" : ",") + JSON.stringify(page).slice(1, -1)
            );
            after = page.at(-1).seq;
          }
          yield "]}";
        }
        response.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        });
        try {
          await pipeline(pages(), response);
        } catch (error) {
          if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") throw error;
        }
      }
    }
  } else if (resource === "commentary") {
    json(response, {
      balls: await getBalls(pool, id, Math.max(0, row.seq - 30), 30, row.seq),
    });
  } else if (resource === "results") {
    const cycle = url.searchParams.get("cycle");
    const { rows } =
      cycle === null
        ? await pool.query(
            "SELECT data FROM match_results WHERE match_id = $1 ORDER BY cycle DESC LIMIT 10",
            [id],
          )
        : await pool.query(
            "SELECT data FROM match_results WHERE match_id = $1 AND cycle = $2",
            [id, cursor(cycle)],
          );
    json(response, { results: rows.map(({ data }) => data) });
  } else {
    json(response, { match: current(row) });
  }
  return true;
}
