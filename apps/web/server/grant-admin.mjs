import { database } from "./db.mjs";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || process.argv.length !== 3) {
  console.error("Usage: npm run grant-admin -- email@example.com");
  process.exit(1);
}
const pool = database(process.env.DATABASE_URL);
try {
  const result = await pool.query(
    "UPDATE users SET role='admin' WHERE email=$1 RETURNING id",
    [email],
  );
  if (!result.rowCount) {
    console.error("No account has that email.");
    process.exitCode = 1;
  } else console.log("Administrator access granted.");
} finally {
  await pool.end();
}
