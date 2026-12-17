/**
 * Demo-mode journal (pure core — no Next.js imports, unit-tested).
 *
 * In demo mode every serverless instance holds its own in-memory database, so a booking made by the presenter
 * on one instance would be missing on the instance that renders the admin or the manage page. The presenter's
 * own mutations are therefore also written to a signed, httpOnly cookie (one SNAPSHOT per appointment id, newest
 * last, capped in count and size). Any instance that reads booking data replays the snapshots first:
 * missing appointments are inserted with the same id (so the same manage token), existing ones are updated to
 * the snapshot's status / stylist / time. Replay is idempotent and order-free. Demo mode only.
 */
import { createHmac } from "node:crypto";
import { services as seedServices } from "@/content/catalog.seed";
import { getServerSecret, manageTokenFor, safeEqual, sha256 } from "@/lib/booking/security";
import { json, pgErrorCode, sql, type Db, type Queryable } from "./sql";

export const DEMO_JOURNAL_COOKIE = "vlt_demo_journal";
const JOURNAL_SECRET = "valentino-demo-mode-not-for-production:journal";
export const JOURNAL_MAX_ENTRIES = 10;
export const JOURNAL_MAX_BYTES = 3500;

const STATUSES = ["booked", "confirmed", "arrived", "completed", "cancelled", "no_show"] as const;
type Status = (typeof STATUSES)[number];

/** Compact appointment snapshot (short keys keep the cookie small). */
export interface JournalEntry {
  id: string; // appointment uuid
  s: string; // staff id
  v: string[]; // service ids, in order
  t: number; // starts_at, epoch seconds
  d: number; // chair minutes (ends_at - starts_at)
  b: number; // buffer minutes (blocked_until - ends_at)
  x: Status; // status
  n: string; // customer name
  p: string; // phone, E.164
  e: string | null; // e-mail
  l: "hu" | "sr" | "en";
  a: 0 | 1; // any staff
  o: "online" | "admin"; // source
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isEntry(v: unknown): v is JournalEntry {
  const e = v as JournalEntry;
  return (
    !!e &&
    typeof e === "object" &&
    typeof e.id === "string" &&
    UUID_RE.test(e.id) &&
    typeof e.s === "string" &&
    e.s.length <= 64 &&
    Array.isArray(e.v) &&
    e.v.length >= 1 &&
    e.v.length <= 4 &&
    e.v.every((x) => typeof x === "string" && x.length <= 64) &&
    Number.isFinite(e.t) &&
    Number.isInteger(e.d) &&
    e.d > 0 &&
    e.d <= 600 &&
    Number.isInteger(e.b) &&
    e.b >= 0 &&
    e.b <= 120 &&
    (STATUSES as readonly string[]).includes(e.x) &&
    typeof e.n === "string" &&
    e.n.length >= 1 &&
    e.n.length <= 120 &&
    typeof e.p === "string" &&
    /^\+[1-9][0-9]{7,14}$/.test(e.p) &&
    (e.e === null || (typeof e.e === "string" && e.e.length <= 254)) &&
    (e.l === "hu" || e.l === "sr" || e.l === "en") &&
    (e.a === 0 || e.a === 1) &&
    (e.o === "online" || e.o === "admin")
  );
}

function sign(payload: string): string {
  return createHmac("sha256", JOURNAL_SECRET).update(payload).digest("base64url");
}

/** Cookie value = base64url(JSON) + "." + HMAC. */
export function encodeJournal(entries: JournalEntry[]): string {
  let list = entries.slice(-JOURNAL_MAX_ENTRIES);
  for (;;) {
    const payload = Buffer.from(JSON.stringify(list), "utf8").toString("base64url");
    const value = `${payload}.${sign(payload)}`;
    if (value.length <= JOURNAL_MAX_BYTES || list.length === 0) return value;
    list = list.slice(1); // drop the oldest until it fits
  }
}

/** Verified entries, or [] for a missing / tampered / malformed cookie. */
export function decodeJournal(value: string | undefined | null): JournalEntry[] {
  if (!value || value.length > 8000) return [];
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return [];
  const payload = value.slice(0, dot);
  if (!safeEqual(value.slice(dot + 1), sign(payload))) return [];
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isEntry).slice(-JOURNAL_MAX_ENTRIES) : [];
  } catch {
    return [];
  }
}

/** Replace any older snapshot of the same appointment and append the new one (newest last). */
export function upsertEntry(entries: JournalEntry[], entry: JournalEntry): JournalEntry[] {
  return [...entries.filter((e) => e.id !== entry.id), entry].slice(-JOURNAL_MAX_ENTRIES);
}

/** Snapshot an appointment from the database (after a mutation). Null if it does not exist. */
export async function snapshotAppointment(q: Queryable, id: string): Promise<JournalEntry | null> {
  if (!UUID_RE.test(id)) return null;
  const [row] = await q.query<{
    id: string;
    staff_id: string;
    starts_at: Date;
    ends_at: Date;
    blocked_until: Date;
    status: Status;
    customer_name: string;
    customer_email: string | null;
    phone: string;
    locale: "hu" | "sr" | "en";
    any_staff: boolean;
    source: "online" | "admin";
  }>(sql`
    select a.id, a.staff_id, a.starts_at, a.ends_at, a.blocked_until, a.status, a.customer_name, a.customer_email,
      c.phone, a.locale, a.any_staff, a.source
    from appointments a join customers c on c.id = a.customer_id where a.id = ${id}`);
  if (!row) return null;
  const svc = await q.query<{ service_id: string | null }>(sql`select service_id from appointment_services where appointment_id = ${id} order by position`);
  const ids = svc.map((r) => r.service_id).filter((x): x is string => !!x);
  if (!ids.length) return null;
  const start = new Date(row.starts_at).getTime();
  const end = new Date(row.ends_at).getTime();
  const blocked = new Date(row.blocked_until).getTime();
  const entry: JournalEntry = {
    id: row.id,
    s: row.staff_id,
    v: ids,
    t: Math.round(start / 1000),
    d: Math.round((end - start) / 60_000),
    b: Math.round((blocked - end) / 60_000),
    x: row.status,
    n: row.customer_name,
    p: row.phone,
    e: row.customer_email,
    l: row.locale,
    a: row.any_staff ? 1 : 0,
    o: row.source,
  };
  return isEntry(entry) ? entry : null;
}

const SERVICE_BY_ID = new Map(seedServices.map((s) => [s.id, s]));

async function serviceRows(q: Queryable, ids: string[]) {
  const rows = await q.query<{ id: string; name: unknown; duration_min: number; price_rsd: number | null; price_from: boolean }>(
    sql`select id, name, duration_min, price_rsd, price_from from services`, // tiny table: filter in JS
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const r = byId.get(id);
    if (r) return r;
    const s = SERVICE_BY_ID.get(id);
    return s ? { id, name: s.name, duration_min: s.durationMin, price_rsd: s.priceRsd, price_from: s.priceFrom } : null;
  });
}

export interface ReplayResult {
  inserted: number;
  updated: number;
  skipped: number;
}

/** Apply snapshots to this instance's database. Idempotent; conflicts are skipped quietly. */
export async function replayJournal(db: Db, entries: JournalEntry[]): Promise<ReplayResult> {
  const result: ReplayResult = { inserted: 0, updated: 0, skipped: 0 };
  if (!entries.length) return result;
  const secret = await getServerSecret(db);
  for (const e of entries) {
    const startsAt = new Date(e.t * 1000);
    const endsAt = new Date(startsAt.getTime() + e.d * 60_000);
    const blockedUntil = new Date(endsAt.getTime() + e.b * 60_000);
    const cancelled = e.x === "cancelled";
    try {
      const [existing] = await db.query<{ id: string }>(sql`select id from appointments where id = ${e.id}`);
      if (existing) {
        const rows = await db.query(sql`
          update appointments set status = ${e.x}, staff_id = ${e.s}, starts_at = ${startsAt}, ends_at = ${endsAt},
            blocked_until = ${blockedUntil}, cancelled_at = case when ${cancelled} then coalesce(cancelled_at, now()) else null end,
            updated_at = now()
          where id = ${e.id} and (status is distinct from ${e.x} or staff_id <> ${e.s} or starts_at <> ${startsAt} or ends_at <> ${endsAt})
          returning id`);
        if (rows.length) result.updated++;
        else result.skipped++;
        continue;
      }
      const services = await serviceRows(db, e.v);
      if (services.some((s) => !s)) {
        result.skipped++;
        continue;
      }
      const priced = services.every((s) => s!.price_rsd !== null);
      const total = priced ? services.reduce((sum, s) => sum + (s!.price_rsd ?? 0), 0) : null;
      const priceFrom = services.some((s) => s!.price_from);
      const department = e.v[0].startsWith("women") ? "women" : "men";
      await db.tx(async (tx) => {
        const [customer] = await tx.query<{ id: string }>(sql`
          insert into customers (name, phone, email, locale) values (${e.n}, ${e.p}, ${e.e}, ${e.l})
          on conflict (phone) do update set updated_at = now() returning id`);
        const [dept] = await tx.query<{ department: string }>(sql`select department from staff where id = ${e.s}`);
        await tx.query(sql`
          insert into appointments (id, staff_id, customer_id, department_id, starts_at, ends_at, blocked_until, status, source,
            any_staff, locale, customer_name, customer_email, total_price_rsd, price_from, manage_token_hash, cancelled_at, cancelled_by)
          values (${e.id}, ${e.s}, ${customer.id}, ${dept && dept.department !== "both" ? dept.department : department}, ${startsAt}, ${endsAt},
            ${blockedUntil}, ${e.x}, ${e.o}, ${e.a === 1}, ${e.l}, ${e.n}, ${e.e}, ${total}, ${priceFrom},
            ${sha256(manageTokenFor(e.id, secret))}, ${cancelled ? new Date() : null}, ${cancelled ? "customer" : null})
          on conflict (id) do nothing`);
        for (const [position, s] of services.entries()) {
          await tx.query(sql`
            insert into appointment_services (appointment_id, position, service_id, name, duration_min, price_rsd, price_from)
            values (${e.id}, ${position}, ${s!.id}, ${json(s!.name)}, ${s!.duration_min}, ${s!.price_rsd}, ${s!.price_from})
            on conflict do nothing`);
        }
      });
      result.inserted++;
    } catch (error) {
      // 23P01 = overlaps another active appointment on this instance (e.g. someone else's booking): skip quietly.
      if (pgErrorCode(error) !== "23P01") console.warn("[demo-journal] replay skipped an entry:", error instanceof Error ? error.message : error);
      result.skipped++;
    }
  }
  return result;
}
