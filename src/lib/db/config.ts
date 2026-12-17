/** Which database the app uses — pure (no driver imports), safe to import anywhere on the server. */
import path from "node:path";

export type DbConfig =
  | { kind: "postgres"; url: string }
  | { kind: "pglite"; dataDir?: string }
  | { kind: "demo"; reason: string }
  | { kind: "none"; reason: string };

/**
 * DATABASE_URL / POSTGRES_URL → Postgres (Supabase, Neon, …). A URL always wins.
 * BOOKING_DB=none   → "booking not connected" mode (honest "please call" screen, admin disabled).
 * BOOKING_DB=demo   → demo mode: in-memory PGlite, migrated + seeded with demo data once per process.
 * BOOKING_DB=pglite → embedded PGlite (./.pglite or PGLITE_DIR; in-memory in tests).
 * No URL on Vercel / in production → demo mode (so the deployed site is fully clickable before Supabase).
 * No URL in development → PGlite on disk; in tests → in-memory PGlite.
 */
export function resolveDbConfig(env: Record<string, string | undefined> = process.env): DbConfig {
  const url = env.DATABASE_URL || env.POSTGRES_URL;
  if (url) return { kind: "postgres", url };
  const mode = env.BOOKING_DB?.trim().toLowerCase();
  if (mode === "none") return { kind: "none", reason: "BOOKING_DB=none" };
  if (mode === "demo") return { kind: "demo", reason: "BOOKING_DB=demo" };
  const test = Boolean(env.VITEST) || env.NODE_ENV === "test";
  if (mode === "pglite") return test ? { kind: "pglite" } : { kind: "pglite", dataDir: env.PGLITE_DIR || path.join(process.cwd(), ".pglite") };
  const production = Boolean(env.VERCEL) || env.NODE_ENV === "production";
  if (production) return { kind: "demo", reason: "no DATABASE_URL in production" };
  if (test) return { kind: "pglite" };
  return { kind: "pglite", dataDir: env.PGLITE_DIR || path.join(process.cwd(), ".pglite") };
}

/** True when the configured database is the in-memory demo (no real appointments, no e-mails). */
export function isDemoConfig(env: Record<string, string | undefined> = process.env): boolean {
  return resolveDbConfig(env).kind === "demo";
}
