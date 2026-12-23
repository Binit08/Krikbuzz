// Counters are shared across replicas. Charge before the network call, including
// retries and failed requests. Each editorial attempt includes a review.
export const budgetSchema = `
  CREATE TABLE IF NOT EXISTS gemini_usage (
    day date NOT NULL, feature text NOT NULL, attempts integer NOT NULL,
    PRIMARY KEY(day, feature)
  );
`;

export function dailyLimit(feature) {
  const key = "GEMINI_" + feature.toUpperCase() + "_DAILY_LIMIT";
  const value = process.env[key];
  if (value === undefined)
    return ["test", "development"].includes(process.env.NODE_ENV) ? Infinity : 0;
  if (!/^\d{1,9}$/.test(value)) throw new Error("Invalid " + key);
  return Number(value);
}

export async function reserveAttempt(pool, feature) {
  const limit = dailyLimit(feature);
  if (limit === Infinity) return true;
  if (limit === 0) return false;
  const { rowCount } = await pool.query(
    `
    INSERT INTO gemini_usage(day, feature, attempts)
    VALUES ((now() AT TIME ZONE 'UTC')::date, $1, 1)
    ON CONFLICT(day, feature) DO UPDATE SET attempts=gemini_usage.attempts+1
    WHERE gemini_usage.attempts < $2
  `,
    [feature, limit],
  );
  return rowCount === 1;
}

export async function hasAudience(db, localClients) {
  if (process.env.GEMINI_VIEWERS_ONLY !== "1" || localClients > 0) return true;
  const { rowCount } = await db.query(`
    SELECT 1 FROM service_metrics WHERE clients > 0 AND at > now()-interval '15 seconds' LIMIT 1
  `);
  return rowCount > 0;
}
