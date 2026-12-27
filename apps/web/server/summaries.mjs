import { reserveAttempt } from "./budget.mjs";
import { writeHighlights } from "./editorial.mjs";
import { modelConfigured } from "./model.mjs";
import { HttpError } from "./http.mjs";

export const summarySchema = `
  CREATE TABLE IF NOT EXISTS innings_summaries (
    match_id text REFERENCES matches(id), cycle integer, innings integer,
    facts jsonb NOT NULL, narration jsonb,
    attempts integer NOT NULL DEFAULT 0, due_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(match_id, cycle, innings)
  );
  CREATE INDEX IF NOT EXISTS innings_summary_due ON innings_summaries(due_at)
    WHERE narration IS NULL AND attempts < 4;
`;

function factsFor(inn) {
  const [leader] = inn.bat
    .slice(0, inn.next)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  const biggest = Math.max(0, ...inn.overTotals);
  const over = inn.overTotals.indexOf(biggest) + 1;
  const stand = {
    batters: [inn.bat[inn.striker].name, inn.bat[inn.partner].name],
    runs: inn.standRuns,
    balls: inn.standBalls,
  };
  const [bestStand] = [...inn.partnerships, stand].sort(
    (a, b) => b.runs - a.runs,
  );
  const bestBatter = leader.runs
    ? leader.name +
      " · " +
      leader.runs +
      " runs from " +
      leader.balls +
      " balls"
    : "No batter scored";
  return [
    { title: "Top batter", detail: bestBatter },
    {
      title: "Highest-scoring over",
      detail: over
        ? "Over " + over + " · " + biggest + " runs"
        : "No recorded over total yet",
    },
    {
      title: "Partnership",
      detail:
        bestStand.runs || bestStand.balls
          ? bestStand.batters.join(" and ") +
            " · " +
            bestStand.runs +
            " runs from " +
            bestStand.balls +
            " balls"
          : "No partnership runs or legal deliveries yet",
    },
  ];
}

async function enqueue(db, id, cycle, innings, facts) {
  await db.query(
    `
    INSERT INTO innings_summaries(match_id, cycle, innings, facts)
    VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING
  `,
    [id, cycle, innings, JSON.stringify(facts)],
  );
}

export async function enqueueInningsSummary(db, ball, state) {
  if (ball.inningsEnd && modelConfigured())
    await enqueue(
      db,
      ball.matchId,
      ball.cycle,
      ball.innings,
      factsFor(state.innings[ball.innings - 1]),
    );
}

export async function processSummary(pool, metrics, write = writeHighlights) {
  if (!modelConfigured()) return;
  const {
    rows: [job],
  } = await pool.query(`
    WITH next AS (
      SELECT match_id, cycle, innings FROM innings_summaries
      WHERE narration IS NULL AND attempts < 4 AND due_at <= now()
      ORDER BY due_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE innings_summaries s SET attempts=s.attempts+1, due_at=now()+interval '20 seconds'
    FROM next WHERE (s.match_id,s.cycle,s.innings)=(next.match_id,next.cycle,next.innings)
    RETURNING s.*
  `);
  if (!job) return;
  const at = performance.now();
  try {
    if (!(await reserveAttempt(pool, "summary"))) {
      await pool.query(
        "UPDATE innings_summaries SET attempts=4,due_at=now() WHERE (match_id,cycle,innings)=($1,$2,$3)",
        [job.match_id, job.cycle, job.innings],
      );
      return;
    }
    const lines = await write(job.facts);
    if (!Array.isArray(lines) || lines.length !== 3)
      throw new Error("Expected three innings highlights");
    await pool.query(
      `
      UPDATE innings_summaries SET narration=$4
      WHERE (match_id,cycle,innings)=($1,$2,$3) AND narration IS NULL
    `,
      [job.match_id, job.cycle, job.innings, JSON.stringify(lines)],
    );
    metrics.aiLatencyMs = Math.round(performance.now() - at);
  } catch {
    metrics.aiFailures++;
  }
}

export async function getSummary(db, id, current, cycle, position) {
  let match = current;
  if (cycle !== current.cycle) {
    const {
      rows: [saved],
    } = await db.query(
      "SELECT data FROM match_results WHERE match_id=$1 AND cycle=$2",
      [id, cycle],
    );
    match = saved?.data;
  }
  const inn = match?.innings[position - 1];
  if (!inn) throw new HttpError(404, "Innings not found.");
  const complete = Boolean(match.result) || match.active > position;
  const facts = factsFor(inn);
  let written;
  let pending = false;
  if (complete) {
    const fields = [id, cycle, position];
    const {
      rows: [job],
    } = await db.query(
      "SELECT narration, attempts, due_at FROM innings_summaries WHERE (match_id,cycle,innings)=($1,$2,$3)",
      fields,
    );
    written = job?.narration;
    if (!written && modelConfigured()) {
      if (!job) await enqueue(db, ...fields, facts);
      pending =
        !job || job.attempts < 4 || new Date(job.due_at).getTime() > Date.now();
    }
  }
  const history = cycle !== current.cycle || Boolean(match.result);
  const highlights = facts.map((fact, index) => ({
    title: fact.title,
    detail: written?.[index] ?? fact.detail,
    evidence: written ? fact.detail : null,
    href:
      (history ? "#result-" + cycle : index === 1 ? "#stats" : "#scorecard") +
      "-" +
      position,
  }));
  return {
    cycle,
    innings: position,
    complete,
    highlights,
    source: written ? "ai" : pending ? "pending" : "score",
  };
}
