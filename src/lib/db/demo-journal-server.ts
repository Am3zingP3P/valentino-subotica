import "server-only";
/**
 * Request-scoped side of the demo journal (cookies). Everything here is a no-op unless demo mode is active —
 * never with DATABASE_URL / POSTGRES_URL.
 */
import { cookies } from "next/headers";
import { getDb, isDemoMode } from "./index";
import { sql, type Db } from "./sql";
import { sha256 } from "@/lib/booking/security";
import { DEMO_JOURNAL_COOKIE, decodeJournal, encodeJournal, replayJournal, snapshotAppointment, upsertEntry } from "./demo-journal";

type G = typeof globalThis & { __valentinoJournalApplied?: WeakMap<object, Set<string>> };
const g = globalThis as G;
const appliedFor = (db: Db) => {
  g.__valentinoJournalApplied ??= new WeakMap();
  let set = g.__valentinoJournalApplied.get(db);
  if (!set) g.__valentinoJournalApplied.set(db, (set = new Set()));
  return set;
};

/** Demo mode: replay the browser's journal into this instance's DB (once per distinct cookie value). */
export async function syncDemoJournal(db: Db | null): Promise<void> {
  if (!db || !isDemoMode()) return;
  let value: string | undefined;
  try {
    value = (await cookies()).get(DEMO_JOURNAL_COOKIE)?.value;
  } catch {
    return; // outside a request (build / static rendering)
  }
  if (!value) return;
  const applied = appliedFor(db);
  if (applied.has(value)) return;
  const entries = decodeJournal(value);
  if (entries.length) await replayJournal(db, entries).catch((error) => console.warn("[demo-journal] replay failed:", error));
  applied.add(value);
  if (applied.size > 500) applied.clear();
}

/** getDb() for request handlers that read booking data: in demo mode the journal is replayed first. */
export async function getDbForRequest(): Promise<Db | null> {
  const db = await getDb();
  await syncDemoJournal(db);
  return db;
}

/**
 * Demo mode, Server Actions / route handlers only: record the current state of an appointment in the journal
 * cookie after a mutation. Never throws.
 */
export async function journalAppointment(db: Db | null, id: string | null | undefined): Promise<void> {
  if (!db || !id || !isDemoMode()) return;
  try {
    const entry = await snapshotAppointment(db, id);
    if (!entry) return;
    const jar = await cookies();
    const value = encodeJournal(upsertEntry(decodeJournal(jar.get(DEMO_JOURNAL_COOKIE)?.value), entry));
    jar.set(DEMO_JOURNAL_COOKIE, value, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 2,
    });
    appliedFor(db).add(value); // this instance already has the change
  } catch (error) {
    console.warn("[demo-journal] could not record:", error instanceof Error ? error.message : error);
  }
}

/** Demo mode: journal the appointment behind a manage token (public booking actions only know the token). */
export async function journalByToken(db: Db | null, token: string | null | undefined): Promise<void> {
  if (!db || !token || !isDemoMode()) return;
  const [row] = await db.query<{ id: string }>(sql`select id from appointments where manage_token_hash = ${sha256(token)}`).catch(() => []);
  await journalAppointment(db, row?.id);
}
