import { database } from "./db.mjs";
import { adminSchema, auditAdmin } from "./admin.mjs";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || process.argv.length !== 3) {
  console.error("Usage: npm run grant-admin -- email@example.com");
  process.exit(1);
}
const pool = database(process.env.DATABASE_URL);
try {
  await pool.query(adminSchema);
  const result = await pool.query(
    "UPDATE users SET role='admin' WHERE email=$1 AND role<> 'admin' RETURNING id",
    [email],
  );
  if (!result.rowCount) {
    const existing = await pool.query(
      "SELECT id FROM users WHERE email=$1",
      [email],
    );
    if (!existing.rowCount) {
      console.error("No account has that email.");
      process.exitCode = 1;
    } else {
      console.log("Account is already an administrator.");
    }
  } else {
    await auditAdmin(
      pool,
      null,
      "grant-admin",
      email,
      { grantedUserId: result.rows[0].id },
      "success",
    );
    console.log("Administrator access granted.");
  }
} finally {
  await pool.end();
}
