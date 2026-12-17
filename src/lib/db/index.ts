import "server-only";
import { openDatabase } from "./core";
import { isDemoConfig, resolveDbConfig } from "./config";
import type { Db } from "./sql";

export * from "./sql";

type DbGlobal = typeof globalThis & { __valentinoDb?: Promise<Db | null>; __valentinoDbLogged?: boolean };
const g = globalThis as DbGlobal;

/**
 * Process-wide database handle (cached on globalThis so dev HMR does not open a second PGlite).
 * Migrations + sample seed run automatically on first use per process (memoised promise, so concurrent
 * first requests share one open/migrate/seed). In demo mode the in-memory DB is also seeded with demo data.
 * Resolves to null when no database is configured in production ("booking not connected").
 * Rejects when a configured database is unreachable — callers decide how to degrade.
 */
export function getDb(): Promise<Db | null> {
  if (!g.__valentinoDb) {
    const config = resolveDbConfig();
    if (!g.__valentinoDbLogged) {
      g.__valentinoDbLogged = true;
      if (config.kind === "none") console.warn(`[booking] No database configured (${config.reason}) — online booking runs in "not connected" mode.`);
      else if (config.kind === "demo") console.info(`[booking] DEMO MODE (${config.reason}) — in-memory PGlite with demo data; no real appointments, no e-mails.`);
      else if (config.kind === "pglite") console.info(`[booking] Using embedded PGlite ${config.dataDir ? `at ${config.dataDir}` : "(in-memory)"}.`);
    }
    g.__valentinoDb = openDatabase(config).catch((error) => {
      g.__valentinoDb = undefined; // retry on the next request
      throw error;
    });
  }
  return g.__valentinoDb;
}

/** True when a database is configured (does not connect). */
export function isDbConfigured(): boolean {
  return resolveDbConfig().kind !== "none";
}

/** Demo mode: in-memory demo database — UI must say no real appointment is created and no e-mail is sent. */
export function isDemoMode(): boolean {
  return isDemoConfig();
}
