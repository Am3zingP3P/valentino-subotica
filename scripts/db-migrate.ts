/**
 * npm run db:migrate
 *
 * Applies pending migrations (db/migrations/*.sql, embedded in src/lib/db/migrations.ts) and seeds
 * the sample catalog when the catalog tables are empty. Uses DATABASE_URL / POSTGRES_URL, or the
 * local PGlite database in ./.pglite when neither is set (stop `next dev` first — PGlite is single-process).
 * The app also runs this automatically on first database use, so this script is optional on Vercel.
 *
 *   --no-seed   only apply migrations
 */
import { createPgliteDb, createPostgresDb, migrate, resolveDbConfig } from "../src/lib/db/core";

async function main() {
  const config = resolveDbConfig({ ...process.env, BOOKING_DB: process.env.BOOKING_DB || "pglite" });
  if (config.kind === "none" || config.kind === "demo") {
    console.error("No persistent database configured (demo/none mode is in-memory). Set DATABASE_URL (or POSTGRES_URL).");
    process.exit(1);
  }
  const db = config.kind === "postgres" ? createPostgresDb(config.url) : await createPgliteDb(config.dataDir);
  try {
    const result = await migrate(db, { seed: !process.argv.includes("--no-seed") });
    console.log(
      `[db:migrate] ${config.kind}: ${result.applied.length ? `applied ${result.applied.join(", ")}` : "schema up to date"}` +
        (result.seeded ? "; seeded sample catalog" : ""),
    );
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error("[db:migrate] failed:", error);
  process.exit(1);
});
