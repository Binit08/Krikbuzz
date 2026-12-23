import { requireUser } from "./auth.mjs";
import { transaction } from "./db.mjs";
import { HttpError, json, readJson } from "./http.mjs";
import { current, getMatch } from "./matches.mjs";

export const predictionSchema = `
  CREATE TABLE IF NOT EXISTS predictions (
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    match_id text NOT NULL REFERENCES matches(id), cycle integer NOT NULL,
    innings integer NOT NULL, over_number integer NOT NULL,
    bucket text NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
    status text NOT NULL DEFAULT 'pending', points integer NOT NULL DEFAULT 0, actual_runs integer,
    PRIMARY KEY (user_id, match_id, cycle, innings, over_number)
  );
  CREATE INDEX IF NOT EXISTS predictions_over ON predictions(match_id, cycle, innings, over_number);
  CREATE TABLE IF NOT EXISTS points_ledger (
    user_id integer NOT NULL, match_id text NOT NULL, cycle integer NOT NULL,
    innings integer NOT NULL, over_number integer NOT NULL, points integer NOT NULL,
    PRIMARY KEY (user_id, match_id, cycle, innings, over_number),
    FOREIGN KEY (user_id, match_id, cycle, innings, over_number)
      REFERENCES predictions(user_id, match_id, cycle, innings, over_number) ON DELETE CASCADE
  );
  CREATE OR REPLACE VIEW scored_picks AS
    SELECT l.* FROM points_ledger l
    JOIN predictions p USING (user_id, match_id, cycle, innings, over_number)
    WHERE p.status IN ('correct','adjacent','incorrect');
`;

const buckets = ["0-5", "6-10", "11+"];

export function award(pick, runs, complete) {
  if (!complete) return { status: "void", points: 0 };
  const actual = runs < 6 ? 0 : runs < 11 ? 1 : 2;
  const distance = Math.abs(actual - buckets.indexOf(pick));
  return {
    status: ["correct", "adjacent", "incorrect"][distance],
    points: [10, 3, 0][distance],
  };
}

export async function settlePredictions(db, ball) {
  if (!ball.overEnd) return;
  const fields = [ball.matchId, ball.cycle, ball.innings, ball.over];
  // Settle the entire over in one statement while the match row is locked.
  const awards = buckets.map((bucket) =>
    award(bucket, ball.overEnd.runs, ball.overEnd.complete),
  );
  await db.query(
    `
    WITH scores AS (
      SELECT * FROM unnest($5::text[], $6::text[], $7::int[]) AS s(bucket,status,points)
    ), settled AS (
      UPDATE predictions p SET status=s.status, points=s.points, actual_runs=$8
      FROM scores s WHERE p.bucket=s.bucket AND p.match_id=$1 AND p.cycle=$2
        AND p.innings=$3 AND p.over_number=$4 AND p.status='pending'
      RETURNING p.user_id, p.match_id, p.cycle, p.innings, p.over_number, p.points, p.status
    )
    INSERT INTO points_ledger(user_id,match_id,cycle,innings,over_number,points)
    SELECT user_id, match_id, cycle, innings, over_number, points FROM settled
    WHERE status <> 'void' ON CONFLICT DO NOTHING
  `,
    [
      ...fields,
      buckets,
      awards.map((a) => a.status),
      awards.map((a) => a.points),
      ball.overEnd.runs,
    ],
  );
  if (ball.inningsEnd) {
    await db.query(
      "UPDATE predictions SET status='void' WHERE match_id=$1 AND cycle=$2 AND innings=$3 AND over_number > $4 AND status='pending'",
      fields,
    );
  }
}

export async function predictionRoute(pool, request, response, url) {
  const { method } = request;
  if (method === "GET" && url.pathname === "/api/me/stats") {
    const user = await requireUser(pool, request);
    const {
      rows: [stats],
    } = await pool.query(
      `
      WITH scores AS (
        SELECT user_id, sum(points)::int AS points, count(*)::int AS settled,
          count(*) FILTER (WHERE points=10)::int AS correct
        FROM scored_picks WHERE match_id='demo' GROUP BY user_id
      ), ranked AS (
        SELECT *, (rank() OVER (ORDER BY points DESC))::int AS rank FROM scores
      )
      SELECT points, settled, correct, rank FROM ranked WHERE user_id=$1
    `,
      [user.id],
    );
    json(response, {
      stats: stats ?? { points: 0, settled: 0, correct: 0, rank: null },
    });
    return true;
  }
  if (method === "GET" && url.pathname === "/api/me/predictions") {
    const user = await requireUser(pool, request);
    const { rows } = await pool.query(
      `
      SELECT match_id AS "matchId", cycle, innings, over_number AS over, bucket, status, points, actual_runs AS "actualRuns"
      FROM predictions WHERE user_id=$1 ORDER BY cycle DESC, innings DESC, over_number DESC LIMIT 100
    `,
      [user.id],
    );
    json(response, { predictions: rows });
    return true;
  }
  const route = url.pathname.match(
    /^\/api\/matches\/([^/]+)\/(predictions|leaderboard)$/,
  );
  if (!route) return false;
  const [, id, resource] = route;
  if (method === "GET" && resource === "leaderboard") {
    await getMatch(pool, id);
    const { rows } = await pool.query(
      `
      WITH scores AS (
        SELECT u.id AS "userId", u.name, sum(l.points)::int AS points, count(*)::int AS settled,
          count(*) FILTER (WHERE l.points=10)::int AS correct
        FROM scored_picks l JOIN users u ON u.id=l.user_id
        WHERE l.match_id=$1 GROUP BY u.id, u.name
      )
      SELECT *, (rank() OVER (ORDER BY points DESC))::int AS rank
      FROM scores ORDER BY points DESC, "userId" LIMIT 100
    `,
      [id],
    );
    json(response, { leaderboard: rows });
    return true;
  }
  if (method !== "POST" || resource !== "predictions") return false;
  const user = await requireUser(pool, request);
  const { innings, over, bucket, cycle } = await readJson(request);
  if (
    ![1, 2].includes(innings) ||
    !Number.isInteger(over) ||
    over < 1 ||
    over > 20 ||
    !buckets.includes(bucket) ||
    (cycle !== undefined && (!Number.isInteger(cycle) || cycle < 1))
  ) {
    throw new HttpError(400, "Choose a valid innings, over and bucket.");
  }
  const prediction = await transaction(pool, async (db) => {
    const match = current(await getMatch(db, id, true));
    if (
      (cycle !== undefined && match.cycle !== cycle) ||
      match.active !== innings ||
      match.predictionOver !== over
    )
      throw new HttpError(409, "This prediction window has closed.");
    const {
      rows: [pick],
    } = await db.query(
      `
      INSERT INTO predictions(user_id, match_id, cycle, innings, over_number, bucket)
      VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING
      RETURNING cycle, innings, over_number AS over, bucket, status, points
    `,
      [user.id, id, match.cycle, innings, over, bucket],
    );
    if (!pick)
      throw new HttpError(409, "You have already picked for this over.");
    return pick;
  });
  json(response, { prediction }, 201);
  return true;
}
