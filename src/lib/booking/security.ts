/** Tokens, secrets, rate limiting and audit logging (DB-backed so it works on serverless). */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { json, sql, type Queryable } from "@/lib/db/sql";
import { isDemoConfig } from "@/lib/db/config";

/** Fixed, clearly-named manage-token secret used ONLY in demo mode (never with a real DATABASE_URL). */
export const DEMO_TOKEN_SECRET = "valentino-demo-mode-not-for-production:manage-token";

const secretCache = new WeakMap<object, string>();

/**
 * Server secret for manage tokens: BOOKING_TOKEN_SECRET if set, otherwise a random secret generated once
 * and stored in app_settings (so it is stable across deploys and instances without extra configuration).
 */
export async function getServerSecret(db: Queryable & object): Promise<string> {
  const fromEnv = process.env.BOOKING_TOKEN_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  // Demo mode (no DATABASE_URL): fixed demo secret so manage links work on every serverless instance.
  if (isDemoConfig()) return DEMO_TOKEN_SECRET;
  const cached = secretCache.get(db);
  if (cached) return cached;
  await db.query(sql`
    insert into app_settings (key, value) values ('token_secret', ${randomBytes(32).toString("base64url")})
    on conflict (key) do nothing`);
  const [row] = await db.query<{ value: string }>(sql`select value from app_settings where key = 'token_secret'`);
  secretCache.set(db, row.value);
  return row.value;
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Deterministic, unguessable manage token for an appointment (so an idempotent replay returns the same link). */
export function manageTokenFor(appointmentId: string, secret: string): string {
  return createHmac("sha256", secret).update(`manage:${appointmentId}`).digest("base64url");
}

export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{32,64}$/.test(token);
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Fixed-window counter. Returns true when the request is allowed.
 * One upsert per call; old windows are pruned occasionally.
 */
export async function rateLimit(q: Queryable, key: string, limit: number, windowSec: number, now = new Date()): Promise<boolean> {
  const windowStart = new Date(Math.floor(now.getTime() / (windowSec * 1000)) * windowSec * 1000);
  const [row] = await q.query<{ count: number }>(sql`
    insert into rate_limits (key, window_start, count) values (${key}, ${windowStart}, 1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1
    returning count`);
  if (Math.random() < 0.02) {
    await q.query(sql`delete from rate_limits where window_start < ${new Date(now.getTime() - 2 * 86_400_000)}`);
  }
  return Number(row?.count ?? 0) <= limit;
}

export interface AuditEntry {
  actorType: "staff" | "customer" | "system";
  actorId?: string | null;
  actorLabel?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  data?: Record<string, unknown>;
  ip?: string | null;
}

export async function audit(q: Queryable, e: AuditEntry): Promise<void> {
  await q.query(sql`
    insert into audit_log (actor_type, actor_id, actor_label, action, entity, entity_id, data, ip)
    values (${e.actorType}, ${e.actorId ?? null}, ${e.actorLabel ?? null}, ${e.action}, ${e.entity}, ${e.entityId ?? null},
      ${json(e.data ?? {})}, ${e.ip ?? null})`);
}
