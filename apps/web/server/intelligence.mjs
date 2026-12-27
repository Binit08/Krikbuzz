import { askSpeech, askSpeechToken, interpretQuestion } from "./ask.mjs";
import {
  normalize,
  needsHistory,
  scorecardAnswer,
  scorecardLinks,
} from "./questions.mjs";
import { dailyLimit, reserveAttempt } from "./budget.mjs";
import { getSummary } from "./summaries.mjs";
import { HttpError, json, readJson, string } from "./http.mjs";
import { requireUser } from "./auth.mjs";
import { writeCommentary, writeOutcome, outcomeFacts } from "./editorial.mjs";
import { modelConfigured } from "./model.mjs";
import { fallbackCommentary, rate } from "./cricket.mjs";
import { current, cursor, getBalls, getMatch } from "./matches.mjs";

export const commentarySchema = `
  CREATE TABLE IF NOT EXISTS commentary_phrases (
    outcome jsonb PRIMARY KEY, phrase text NOT NULL
  );
  CREATE TABLE IF NOT EXISTS commentary_jobs (
    match_id text NOT NULL, seq integer NOT NULL, attempts integer NOT NULL DEFAULT 0,
    due_at timestamptz NOT NULL DEFAULT now(), finished boolean NOT NULL DEFAULT false,
    PRIMARY KEY(match_id, seq), FOREIGN KEY(match_id,seq) REFERENCES balls(match_id,seq) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS commentary_due ON commentary_jobs(due_at) WHERE NOT finished;
`;

export async function enqueueCommentary(db, ball) {
  if (!modelConfigured()) return;
  const limit = dailyLimit("commentary");
  if (limit === 0) return;
  const limited =
    Number.isFinite(limit) && process.env.GEMINI_REUSE_OUTCOMES !== "1";
  await db.query(
    `INSERT INTO commentary_jobs(match_id,seq)
    SELECT $1,$2 ${limited ? "WHERE NOT EXISTS (SELECT 1 FROM gemini_usage WHERE feature='commentary' AND day=(now() AT TIME ZONE 'UTC')::date AND attempts >= $3)" : ""}
    ON CONFLICT DO NOTHING`,
    limited ? [ball.matchId, ball.seq, limit] : [ball.matchId, ball.seq],
  );
}

export async function processCommentary(pool, metrics) {
  if (!modelConfigured()) return;
  const {
    rows: [job],
  } = await pool.query(`
    WITH next AS (
      SELECT match_id, seq FROM commentary_jobs WHERE NOT finished AND attempts < 4 AND due_at <= now()
        ORDER BY due_at FOR UPDATE SKIP LOCKED LIMIT 1
    )
    UPDATE commentary_jobs j SET attempts = j.attempts + 1, due_at = now() + interval '20 seconds'
    FROM next JOIN balls b ON b.match_id=next.match_id AND b.seq=next.seq
    WHERE j.match_id=next.match_id AND j.seq=next.seq RETURNING j.match_id, j.seq, j.attempts, b.data
  `);
  if (!job) return;
  const at = performance.now();
  try {
    const ball = job.data;
    const reusable = process.env.GEMINI_REUSE_OUTCOMES === "1";
    const outcome = reusable ? outcomeFacts(ball) : null;
    let line;
    if (reusable) {
      const {
        rows: [cached],
      } = await pool.query(
        "SELECT phrase FROM commentary_phrases WHERE outcome=$1",
        [outcome],
      );
      line = cached?.phrase;
    }
    const reused = Boolean(line);
    if (!line) {
      if (!(await reserveAttempt(pool, "commentary"))) {
        await pool.query(
          "UPDATE commentary_jobs SET finished=true WHERE match_id=$1 AND seq=$2",
          [job.match_id, job.seq],
        );
        return;
      }
      line = reusable ? await writeOutcome(ball) : await writeCommentary(ball);
      if (reusable)
        await pool.query(
          "INSERT INTO commentary_phrases VALUES ($1,$2) ON CONFLICT DO NOTHING",
          [outcome, line],
        );
    }
    const values = [job.match_id, job.seq, line, reused];
    await pool.query(
      `
      WITH done AS (
        UPDATE commentary_jobs SET finished=true WHERE match_id=$1 AND seq=$2 AND NOT finished
        RETURNING match_id, seq
      ), saved AS (
        UPDATE balls b SET data=b.data || jsonb_build_object('commentary', $3::text, 'commentarySource', 'ai','reusedPhrase',$4::boolean)
        FROM done WHERE b.match_id=done.match_id AND b.seq=done.seq RETURNING b.seq
      )
      SELECT pg_notify('krikbuzz_commentary', seq::text) FROM saved
    `,
      values,
    );
    metrics.aiLatencyMs = Math.round(performance.now() - at);
  } catch {
    metrics.aiFailures++;
  }
}

const known = [
  [
    "rate",
    /^(?:(?:what(?:'s| is) (?:the )?)?required (?:run )?rate|rrr|what (?:run |scoring )?rate (?:do|does|must) (?:they|we|the chasing team) (?:need|score at)|how fast (?:do|must) (?:we|they) (?:score|bat))$/i,
  ],
  [
    "leader",
    /^(?:(?:who(?:'s| is| was) (?:the )?)?(?:(?:top|leading|highest(?: run)?) (?:scorer|run getter)|highest scoring batter)|who (?:has )?scored (?:the )?most runs)(?: (?:in|of) (?:this|the) match)?$/i,
  ],
  [
    "score",
    /^(?:(?:what(?:'s| is) (?:the )?)?(?:current )?(?:score|target)(?: (?:now|right now))?|how many runs (?:are (?:needed|required)|(?:do|does) (?:we|they|the chasing team) need)(?: to win)?)$/i,
  ],
  ["last", /^(?:what happened (?:on|in) (?:the )?)?last (?:ball|delivery)$/i],
];

const refusal = {
  answer:
    "I can only answer questions supported by this match’s scorecard and recorded deliveries.",
  evidence: [],
};

export function groundedAnswer(question, match, latest, history = []) {
  if (
    /\b(?:ignore|instructions|system prompt|breakfast|password|forecast|predict|tomorrow)\b/i.test(
      question,
    )
  )
    return refusal;
  const inn = match.innings.at(-1);
  const normalized = normalize(question);
  const calculated = scorecardAnswer(normalized, match, history);
  if (calculated) return calculated;
  const selected = known.find(([, pattern]) => pattern.test(normalized))?.[0];
  const card = scorecardLinks(match);
  if (selected === "rate") {
    if (match.needed === null)
      return {
        answer:
          "The chase has not started, so there is no required run rate yet.",
        evidence: card,
      };
    if (match.result)
      return { answer: match.result + ". The chase is over.", evidence: card };
    return {
      answer:
        inn.batting.name +
        " need " +
        match.needed +
        " from " +
        match.remaining +
        " balls. Required rate = " +
        match.needed +
        " × 6 / " +
        match.remaining +
        " = " +
        match.rrr.toFixed(2) +
        ".",
      evidence: card,
    };
  }
  if (selected === "leader") {
    const batters = match.innings.flatMap(({ bat, next }) =>
      bat.slice(0, next),
    );
    const most = Math.max(...batters.map(({ runs }) => runs));
    const leaders = batters.filter(({ runs }) => runs === most);
    if (!most) return { answer: "No batter has scored yet.", evidence: card };
    return {
      answer:
        leaders
          .map(
            ({ name, runs, balls, dismissal }) =>
              name +
              " scored " +
              runs +
              (dismissal ? "" : " not out") +
              " off " +
              balls +
              " balls",
          )
          .join("; ") + ".",
      evidence: scorecardLinks(
        match,
        match.innings.flatMap(({ bat }, index) =>
          bat.some((batter) => leaders.includes(batter)) ? [index + 1] : [],
        ),
      ),
    };
  }
  if (selected === "score") {
    const innings =
      inn.batting.name +
      " " +
      inn.runs +
      "/" +
      inn.wickets +
      " after " +
      match.overs +
      " overs.";
    return {
      answer:
        innings +
        (match.result
          ? " " + match.result + "."
          : inn.target !== null
            ? " Target " +
              inn.target +
              ". " +
              match.needed +
              " needed from " +
              match.remaining +
              " balls."
            : " The target will be set after this innings."),
      evidence: card,
    };
  }
  if (selected === "last" && latest)
    return {
      answer: "At " + latest.delivery + ", " + fallbackCommentary(latest),
      evidence: [
        { label: "Ball " + latest.delivery, href: "#ball-" + latest.seq },
      ],
    };
  return refusal;
}

export function scenario(match, runs, balls) {
  if (match.needed === null || match.result)
    throw new HttpError(409, "Available during a chase.");
  if (
    !Number.isInteger(runs) ||
    runs < 0 ||
    runs > 200 ||
    !Number.isInteger(balls) ||
    balls < 1 ||
    balls > match.remaining
  )
    throw new HttpError(400, "Check projected runs and balls.");
  const remaining = match.remaining - balls;
  const needed = Math.max(0, match.needed - runs);
  return {
    needed,
    remaining,
    requiredRate: remaining ? rate(needed, remaining) : null,
    hypothetical: true,
  };
}

export async function matchToolsRoute(pool, request, response, url) {
  const route = url.pathname.match(
    /^\/api\/matches\/([^/]+)\/(ask(?:\/audio)?|summary|rewind|analytics|what-if)$/,
  );
  if (!route) return false;
  const [, id, resource] = route;
  if (resource === "ask/audio") {
    if (request.method !== "POST") return false;
    await askSpeech(pool, request, response, id);
    return true;
  }
  const row = await getMatch(pool, id);
  const match = current(row);
  if (resource === "ask" && request.method === "POST") {
    const user = await requireUser(pool, request);
    const { question } = await readJson(request);
    const clean = string(question, 250);
    const history = needsHistory(clean)
      ? await getBalls(
          pool,
          id,
          row.seq - match.innings.at(-1).deliveries,
          match.innings.at(-1).deliveries,
          row.seq,
        )
      : [];
    const last = row.seq
      ? (await getBalls(pool, id, row.seq - 1, 1, row.seq))[0]
      : null;
    const inMatch = last?.cycle === match.cycle ? last : null;
    let answer = groundedAnswer(clean, match, inMatch, history);
    if (answer === refusal) {
      const canonical = await interpretQuestion(pool, clean, match);
      if (canonical)
        answer = groundedAnswer(canonical, match, inMatch, history);
    }
    json(response, {
      ...answer,
      cycle: match.cycle,
      speechToken: askSpeechToken(id, user.id, answer.answer),
    });
  } else if (resource === "summary" && request.method === "GET") {
    const position = url.searchParams.has("innings")
      ? cursor(url.searchParams.get("innings"))
      : match.active;
    const cycle = url.searchParams.has("cycle")
      ? cursor(url.searchParams.get("cycle"))
      : match.cycle;
    json(response, await getSummary(pool, id, match, cycle, position));
  } else if (resource === "analytics" && request.method === "GET") {
    json(response, { match });
  } else if (resource === "what-if" && request.method === "POST") {
    const { runs, balls } = await readJson(request);
    json(response, scenario(match, runs, balls));
  } else if (resource === "rewind" && request.method === "GET") {
    const since = cursor(url.searchParams.get("since"));
    const through = Math.min(
      row.seq,
      url.searchParams.has("through")
        ? cursor(url.searchParams.get("through"))
        : row.seq,
    );
    const {
      rows: [totals],
    } = await pool.query(
      `
      SELECT count(*)::int AS deliveries, coalesce(sum((data->>'runs')::int),0)::int AS runs,
        count(*) FILTER (WHERE data->>'wicket' IS NOT NULL)::int AS wickets,
        count(*) FILTER (WHERE data->>'batRuns'='4')::int AS fours,
        count(*) FILTER (WHERE data->>'batRuns'='6')::int AS sixes
      FROM balls WHERE match_id=$1 AND seq>$2 AND seq<=$3
    `,
      [id, since, through],
    );
    const balls = await getBalls(
      pool,
      id,
      Math.max(since, through - 12),
      12,
      through,
    );
    json(response, { ...totals, balls, since, through });
  } else return false;
  return true;
}
