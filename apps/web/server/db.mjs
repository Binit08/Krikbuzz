import pg from "pg";

export function database(connectionString) {
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
  });
  pool.on("error", (error) =>
    console.error("PostgreSQL connection error", error.message),
  );
  return pool;
}

export async function transaction(pool, operation, timing) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    const beforeCommit = timing && performance.now();
    await client.query("COMMIT");
    if (timing) {
      timing.commitMs = performance.now() - beforeCommit;
      timing.committedAtMs = Date.now();
    }
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export function migrate(pool, schema) {
  return transaction(pool, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(481782)");
    await client.query(schema);
  });
}
