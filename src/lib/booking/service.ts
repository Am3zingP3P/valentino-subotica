/**
 * Booking use-cases. Every function takes the database explicitly (Db | null) so it can be unit-tested
 * with PGlite and so "not connected" mode (null) is handled in one place.
 *
 * Concurrency strategy for createBooking / reschedule:
 *  1. compute availability (hint) → pick candidate staff (balanced for "first available"),
 *  2. per candidate: BEGIN → advisory xact lock on the staff member → recompute availability for that exact
 *     slot from fresh rows → INSERT/UPDATE → COMMIT,
 *  3. the EXCLUDE constraint appointments_no_overlap is the final guard: a 23P01 means another request won
 *     the race → try the next free stylist or answer "slot just taken" with fresh alternatives.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Locale } from "@/i18n/routing";
import type { L10n } from "@/lib/types";
import { salon } from "@/content/salon";
import { PG_EXCLUSION_VIOLATION, PG_UNIQUE_VIOLATION, json, pgConstraint, pgErrorCode, sql, type Db, type Queryable } from "@/lib/db/sql";
import { computeAvailability, freeStaffAt, horizonEnd, nearestSlots, pickBalancedStaff, resolveRules, type AvailabilityInput, type StaffRange } from "./availability";
import { BOOKING_RULES, type AppointmentStatus } from "./config";
import { loadBookingCatalog, loadSchedule, type BookingCatalog } from "./data";
import { normalizePhone } from "./phone";
import type { AvailabilityDay, BookingField, CreateBookingResult, FieldErrorCode, ManageResult, PublicBooking, SlotSuggestion } from "./public-types";
import { resolveSelection, type ResolvedSelection } from "./selection";
import { audit, getServerSecret, isWellFormedToken, manageTokenFor, rateLimit, sha256 } from "./security";
import { addDays, diffDays, formatHm, isLocalDate, localRangeToUtc, todayLocal, utcToLocal, type LocalDate } from "./time";

export interface RequestContext {
  ip: string;
  now?: Date;
}

const TZ = BOOKING_RULES.timeZone;
const ID_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// ---------------------------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------------------------

const bookingSchema = z.object({
  serviceIds: z.array(z.string().regex(ID_RE)).min(1).max(BOOKING_RULES.maxServices),
  staffId: z.union([z.literal("any"), z.string().regex(ID_RE)]),
  date: z.string().refine(isLocalDate),
  time: z.string().regex(TIME_RE),
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(40),
  email: z.string().trim().max(254).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
  marketingConsent: z.boolean().optional().default(false),
  locale: z.enum(["hu", "sr", "en"]),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{16,80}$/),
  website: z.string().max(200).optional().nullable(), // honeypot (must stay empty)
});

export interface BookingInput {
  serviceIds: string[];
  staffId: string;
  date: LocalDate;
  time: string;
  name: string;
  phone: string; // E.164
  email: string | null;
  note: string | null;
  marketingConsent: boolean;
  locale: Locale;
  idempotencyKey: string;
  honeypot: boolean;
}

const emailSchema = z.email();

export function parseBookingInput(raw: unknown):
  | { ok: true; value: BookingInput }
  | { ok: false; result: Extract<CreateBookingResult, { code: "validation" }> } {
  const fieldErrors: Partial<Record<BookingField, FieldErrorCode>> = {};
  const parsed = bookingSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "") as BookingField;
      if (!field || fieldErrors[field] || (field as string) === "website") continue;
      const isEmpty = issue.code === "too_small" && "minimum" in issue && Number(issue.minimum) <= 1 && issue.origin === "string";
      fieldErrors[field] =
        issue.code === "invalid_type" && issue.input == null ? "required" : isEmpty ? "required" : issue.code === "too_big" ? "too_long" : "invalid";
    }
  }
  const data = parsed.success ? parsed.data : null;
  // Phone + email + name checks also when other fields failed, so the user sees all errors at once.
  const r = (raw ?? {}) as Record<string, unknown>;
  const phoneRaw = typeof r.phone === "string" ? r.phone : "";
  const phone = normalizePhone(phoneRaw);
  if (!fieldErrors.phone && !phone.ok) fieldErrors.phone = phone.reason === "empty" ? "required" : "invalid_phone";
  const name = typeof r.name === "string" ? r.name.trim() : "";
  if (!fieldErrors.name && name.length > 0 && name.length < 2) fieldErrors.name = "too_short";
  const email = typeof r.email === "string" ? r.email.trim() : "";
  if (!fieldErrors.email && email && !emailSchema.safeParse(email).success) fieldErrors.email = "invalid_email";

  if (Object.keys(fieldErrors).length > 0 || !data || !phone.ok) {
    return { ok: false, result: { ok: false, code: "validation", fieldErrors } };
  }
  return {
    ok: true,
    value: {
      serviceIds: data.serviceIds,
      staffId: data.staffId,
      date: data.date,
      time: data.time,
      name: data.name.replace(/\s+/g, " "),
      phone: phone.e164,
      email: email ? email.toLowerCase() : null,
      note: data.note ? data.note : null,
      marketingConsent: data.marketingConsent === true,
      locale: data.locale,
      idempotencyKey: data.idempotencyKey,
      honeypot: Boolean(data.website && data.website.trim()),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

function baseInput(catalog: BookingCatalog, sel: ResolvedSelection, now: Date): Omit<AvailabilityInput, "from" | "to" | "closures" | "timeOff" | "busy"> {
  return {
    now,
    durationMin: sel.durationMin,
    bufferMin: sel.bufferMin,
    staffIds: sel.staff.map((m) => m.id),
    workingHours: catalog.workingHours,
    salonHours: salon.openingHours,
  };
}

function dayRange(from: LocalDate, to: LocalDate) {
  return { ...localRangeToUtc(from, to, TZ), fromDate: from, toDate: to };
}

/** Free staff ordered for "first available": balanced load, display order as tie-breaker. */
function orderCandidates(freeIds: string[], busy: StaffRange[], date: LocalDate, prefer?: string): string[] {
  const order: string[] = [];
  const remaining = [...freeIds];
  if (prefer && remaining.includes(prefer)) {
    order.push(prefer);
    remaining.splice(remaining.indexOf(prefer), 1);
  }
  while (remaining.length) {
    const next = pickBalancedStaff(remaining, busy, date, TZ);
    order.push(next);
    remaining.splice(remaining.indexOf(next), 1);
  }
  return order;
}

async function alternativesFor(db: Queryable, catalog: BookingCatalog, sel: ResolvedSelection, date: LocalDate, time: string, now: Date, excludeAppointmentId?: string): Promise<SlotSuggestion[]> {
  const to = addDays(date, 13);
  const staffIds = sel.staff.map((m) => m.id);
  const schedule = await loadSchedule(db, staffIds, dayRange(date, to), { excludeAppointmentId });
  const days = computeAvailability({ ...baseInput(catalog, sel, now), from: date, to, ...schedule });
  const target = localRangeToUtc(date, date, TZ).start.getTime() + Number(time.slice(0, 2)) * 3_600_000 + Number(time.slice(3)) * 60_000;
  return nearestSlots(days, new Date(target), 6);
}

function canChange(status: string, startsAt: Date, now: Date): boolean {
  if (status !== "booked" && status !== "confirmed") return false;
  return startsAt.getTime() - now.getTime() >= BOOKING_RULES.cancelWindowHours * 3_600_000;
}

type AppointmentRow = {
  id: string;
  status: AppointmentStatus;
  starts_at: Date;
  ends_at: Date;
  department_id: PublicBooking["department"];
  staff_id: string;
  staff_name: L10n;
  any_staff: boolean;
  customer_name: string;
  customer_email: string | null;
  locale: Locale;
  total_price_rsd: number | null;
  price_from: boolean;
  services: { id: string | null; name: L10n; durationMin: number; priceRsd: number | null; priceFrom: boolean }[];
};

const appointmentSelect = sql`
  select a.id, a.status, a.starts_at, a.ends_at, a.department_id, a.staff_id, s.display_name as staff_name, a.any_staff,
    a.customer_name, a.customer_email, a.locale, a.total_price_rsd, a.price_from,
    coalesce((select json_agg(json_build_object('id', x.service_id, 'name', x.name, 'durationMin', x.duration_min,
      'priceRsd', x.price_rsd, 'priceFrom', x.price_from) order by x.position)
      from appointment_services x where x.appointment_id = a.id), '[]'::json) as services
  from appointments a join staff s on s.id = a.staff_id`;

export function toPublicBooking(row: AppointmentRow, now: Date): PublicBooking {
  const start = new Date(row.starts_at);
  const end = new Date(row.ends_at);
  const local = utcToLocal(start, TZ);
  const localEnd = utcToLocal(end, TZ);
  return {
    status: row.status,
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
    date: local.date,
    time: formatHm(local.minutes),
    endTime: formatHm(localEnd.minutes),
    durationMin: Math.round((end.getTime() - start.getTime()) / 60_000),
    department: row.department_id,
    staff: { id: row.staff_id, name: row.staff_name },
    anyStaff: row.any_staff,
    services: row.services,
    totalPriceRsd: row.total_price_rsd,
    priceFrom: row.price_from,
    customerName: row.customer_name,
    locale: row.locale,
    canChange: canChange(row.status, start, now),
    changeDeadline: new Date(start.getTime() - BOOKING_RULES.cancelWindowHours * 3_600_000).toISOString(),
  };
}

async function findByTokenHash(q: Queryable, hash: string): Promise<AppointmentRow | undefined> {
  const [row] = await q.query<AppointmentRow>(sql`${appointmentSelect} where a.manage_token_hash = ${hash}`);
  return row;
}

/** Result of a use-case plus private data needed for notifications (strip before returning to the client). */
export type WithNotify<T> = T & { notify?: { to: string | null; manageToken: string; booking: PublicBooking; uid: string } };

// ---------------------------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------------------------

export async function createBooking(db: Db | null, raw: unknown, ctx: RequestContext): Promise<WithNotify<CreateBookingResult>> {
  const parsed = parseBookingInput(raw);
  if (!parsed.ok) return parsed.result;
  const input = parsed.value;
  if (input.honeypot) return { ok: false, code: "rejected" };
  if (!db) return { ok: false, code: "not_connected" };
  const now = ctx.now ?? new Date();
  const secret = await getServerSecret(db);

  // Idempotent replay (double tap, retried request): return the booking created with this key.
  const replay = await replayByKey(db, input, secret, now);
  if (replay) return replay;

  if (!(await rateLimit(db, `book:ip:${ctx.ip}`, 10, 3600, now))) return { ok: false, code: "rate_limited" };
  if (!(await rateLimit(db, `book:phone:${input.phone}`, 6, 86_400, now))) return { ok: false, code: "rate_limited" };

  const catalog = await loadBookingCatalog(db);
  const resolved = resolveSelection(catalog, input.serviceIds, input.staffId);
  if (!resolved.ok) return { ok: false, code: "unavailable_selection", reason: resolved.error };
  const sel = resolved.value;
  const base = baseInput(catalog, sel, now);
  const range = dayRange(input.date, input.date);

  const schedule = await loadSchedule(db, base.staffIds, range);
  const slot = freeStaffAt({ ...base, ...schedule }, input.date, input.time);
  // A slot that looks taken may have been taken by a parallel copy of this very request (double tap):
  // answer with that booking instead of "slot taken".
  const taken = async (): Promise<WithNotify<CreateBookingResult>> =>
    (await replayByKey(db, input, secret, now)) ?? {
      ok: false,
      code: "slot_taken",
      alternatives: await alternativesFor(db, catalog, sel, input.date, input.time, now),
    };
  if (!slot) return taken();

  for (const staffId of orderCandidates(slot.staffIds, schedule.busy, input.date)) {
    try {
      const created = await db.tx(async (tx) => {
        await tx.query(sql`select pg_advisory_xact_lock(hashtext(${"staff:" + staffId}))`);
        const fresh = await loadSchedule(tx, [staffId], range);
        const ok = freeStaffAt({ ...base, staffIds: [staffId], ...fresh }, input.date, input.time);
        if (!ok) return null;
        return insertAppointment(tx, { input, sel, staffId, startsAt: new Date(ok.start), secret, now, ip: ctx.ip });
      });
      if (created) return created;
    } catch (error) {
      const code = pgErrorCode(error);
      if (code === PG_EXCLUSION_VIOLATION) continue; // lost the race for this chair — try the next one
      if (code === PG_UNIQUE_VIOLATION && pgConstraint(error)?.includes("idempotency")) {
        const again = await replayByKey(db, input, secret, now);
        if (again) return again;
      }
      throw error;
    }
  }
  return taken();
}

async function replayByKey(db: Queryable, input: BookingInput, secret: string, now: Date): Promise<WithNotify<CreateBookingResult> | null> {
  const [row] = await db.query<{ id: string; phone: string }>(sql`
    select a.id, c.phone from appointments a join customers c on c.id = a.customer_id where a.idempotency_key = ${input.idempotencyKey}`);
  if (!row) return null;
  if (row.phone !== input.phone) return { ok: false, code: "rejected" }; // key reuse with different data
  const token = manageTokenFor(row.id, secret);
  const booking = await findByTokenHash(db, sha256(token));
  if (!booking) return null;
  return { ok: true, booking: toPublicBooking(booking, now), manageToken: token, duplicate: true };
}

async function insertAppointment(
  tx: Queryable,
  a: { input: BookingInput; sel: ResolvedSelection; staffId: string; startsAt: Date; secret: string; now: Date; ip: string },
): Promise<WithNotify<CreateBookingResult>> {
  const { input, sel } = a;
  const id = randomUUID();
  const token = manageTokenFor(id, a.secret);
  const endsAt = new Date(a.startsAt.getTime() + sel.durationMin * 60_000);
  const blockedUntil = new Date(endsAt.getTime() + sel.bufferMin * 60_000);

  const [customer] = await tx.query<{ id: string }>(sql`
    insert into customers (name, phone, email, locale, marketing_consent, marketing_consent_at)
    values (${input.name}, ${input.phone}, ${input.email}, ${input.locale}, ${input.marketingConsent},
      ${input.marketingConsent ? a.now : null})
    on conflict (phone) do update set
      email = coalesce(customers.email, excluded.email),
      locale = excluded.locale,
      marketing_consent = customers.marketing_consent or excluded.marketing_consent,
      marketing_consent_at = case when not customers.marketing_consent and excluded.marketing_consent
        then excluded.marketing_consent_at else customers.marketing_consent_at end,
      updated_at = now()
    returning id`);

  await tx.query(sql`
    insert into appointments (id, staff_id, customer_id, department_id, starts_at, ends_at, blocked_until, status, source,
      any_staff, locale, customer_name, customer_email, customer_note, total_price_rsd, price_from, manage_token_hash, idempotency_key)
    values (${id}, ${a.staffId}, ${customer.id}, ${sel.department}, ${a.startsAt}, ${endsAt}, ${blockedUntil}, 'booked', 'online',
      ${sel.anyStaff}, ${input.locale}, ${input.name}, ${input.email}, ${input.note}, ${sel.priceRsd}, ${sel.priceFrom},
      ${sha256(token)}, ${input.idempotencyKey})`);

  for (const [position, s] of sel.services.entries()) {
    await tx.query(sql`
      insert into appointment_services (appointment_id, position, service_id, name, duration_min, price_rsd, price_from)
      values (${id}, ${position}, ${s.id}, ${json(s.name)}, ${s.durationMin}, ${s.priceRsd}, ${s.priceFrom})`);
  }
  await audit(tx, {
    actorType: "customer",
    actorLabel: input.name,
    action: "appointment.create",
    entity: "appointment",
    entityId: id,
    data: { staffId: a.staffId, startsAt: a.startsAt.toISOString(), services: sel.services.map((s) => s.id), source: "online" },
    ip: a.ip,
  });

  const staff = sel.staff.find((m) => m.id === a.staffId)!;
  const local = utcToLocal(a.startsAt, TZ);
  const booking: PublicBooking = {
    status: "booked",
    startsAt: a.startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    date: local.date,
    time: formatHm(local.minutes),
    endTime: formatHm(utcToLocal(endsAt, TZ).minutes),
    durationMin: sel.durationMin,
    department: sel.department,
    staff: { id: staff.id, name: staff.displayName },
    anyStaff: sel.anyStaff,
    services: sel.services.map((s) => ({ id: s.id, name: s.name, durationMin: s.durationMin, priceRsd: s.priceRsd, priceFrom: s.priceFrom })),
    totalPriceRsd: sel.priceRsd,
    priceFrom: sel.priceFrom,
    customerName: input.name,
    locale: input.locale,
    canChange: canChange("booked", a.startsAt, a.now),
    changeDeadline: new Date(a.startsAt.getTime() - BOOKING_RULES.cancelWindowHours * 3_600_000).toISOString(),
  };
  return { ok: true, booking, manageToken: token, notify: { to: input.email, manageToken: token, booking, uid: sha256(token).slice(0, 32) } };
}

// ---------------------------------------------------------------------------------------------
// Manage by token
// ---------------------------------------------------------------------------------------------

export async function getBookingByToken(db: Db | null, token: string, now = new Date()): Promise<PublicBooking | null> {
  if (!db || !isWellFormedToken(token)) return null;
  const row = await findByTokenHash(db, sha256(token));
  return row ? toPublicBooking(row, now) : null;
}

export async function cancelByToken(db: Db | null, token: string, ctx: RequestContext): Promise<WithNotify<ManageResult>> {
  if (!db) return { ok: false, code: "not_connected" };
  const now = ctx.now ?? new Date();
  if (!(await rateLimit(db, `manage:ip:${ctx.ip}`, 30, 3600, now))) return { ok: false, code: "rate_limited" };
  if (!isWellFormedToken(token)) return { ok: false, code: "not_found" };
  const hash = sha256(token);
  const deadline = new Date(now.getTime() + BOOKING_RULES.cancelWindowHours * 3_600_000);
  const updated = await db.tx(async (tx) => {
    const rows = await tx.query<{ id: string }>(sql`
      update appointments set status = 'cancelled', cancelled_at = ${now}, cancelled_by = 'customer', updated_at = ${now}
      where manage_token_hash = ${hash} and status in ('booked', 'confirmed') and starts_at >= ${deadline}
      returning id`);
    if (rows[0]) {
      await audit(tx, { actorType: "customer", action: "appointment.cancel", entity: "appointment", entityId: rows[0].id, data: { via: "manage_link" }, ip: ctx.ip });
    }
    return rows[0];
  });
  const row = await findByTokenHash(db, hash);
  if (!row) return { ok: false, code: "not_found" };
  if (!updated) return { ok: false, code: row.status === "booked" || row.status === "confirmed" ? "too_late" : "not_active" };
  const booking = toPublicBooking(row, now);
  return { ok: true, booking, notify: { to: row.customer_email, manageToken: token, booking, uid: hash.slice(0, 32) } };
}

export async function rescheduleByToken(
  db: Db | null,
  token: string,
  target: { date: string; time: string },
  ctx: RequestContext,
): Promise<WithNotify<ManageResult>> {
  if (!db) return { ok: false, code: "not_connected" };
  const now = ctx.now ?? new Date();
  if (!isLocalDate(target.date) || !TIME_RE.test(target.time)) return { ok: false, code: "validation" };
  if (!(await rateLimit(db, `manage:ip:${ctx.ip}`, 30, 3600, now))) return { ok: false, code: "rate_limited" };
  if (!isWellFormedToken(token)) return { ok: false, code: "not_found" };
  const hash = sha256(token);
  const row = await findByTokenHash(db, hash);
  if (!row) return { ok: false, code: "not_found" };
  if (row.status !== "booked" && row.status !== "confirmed") return { ok: false, code: "not_active" };
  if (!canChange(row.status, new Date(row.starts_at), now)) return { ok: false, code: "too_late" };

  const ctxSel = await rescheduleSelection(db, row);
  if (!ctxSel) return { ok: false, code: "not_reschedulable" };
  const { catalog, sel } = ctxSel;
  const base = baseInput(catalog, sel, now);
  const range = dayRange(target.date, target.date);
  const schedule = await loadSchedule(db, base.staffIds, range, { excludeAppointmentId: row.id });
  const slot = freeStaffAt({ ...base, ...schedule }, target.date, target.time);
  const taken = async (): Promise<ManageResult> => ({
    ok: false,
    code: "slot_taken",
    alternatives: await alternativesFor(db, catalog, sel, target.date, target.time, now, row.id),
  });
  if (!slot) return taken();

  for (const staffId of orderCandidates(slot.staffIds, schedule.busy, target.date, row.staff_id)) {
    try {
      const done = await db.tx(async (tx) => {
        await tx.query(sql`select pg_advisory_xact_lock(hashtext(${"staff:" + staffId}))`);
        const fresh = await loadSchedule(tx, [staffId], range, { excludeAppointmentId: row.id });
        const ok = freeStaffAt({ ...base, staffIds: [staffId], ...fresh }, target.date, target.time);
        if (!ok) return false;
        const startsAt = new Date(ok.start);
        const endsAt = new Date(startsAt.getTime() + sel.durationMin * 60_000);
        const blockedUntil = new Date(endsAt.getTime() + sel.bufferMin * 60_000);
        const rows = await tx.query<{ id: string }>(sql`
          update appointments set staff_id = ${staffId}, starts_at = ${startsAt}, ends_at = ${endsAt}, blocked_until = ${blockedUntil},
            reminder_sent_at = null, updated_at = ${now}
          where id = ${row.id} and status in ('booked', 'confirmed') returning id`);
        if (!rows[0]) return false;
        await audit(tx, {
          actorType: "customer",
          action: "appointment.reschedule",
          entity: "appointment",
          entityId: row.id,
          data: { from: new Date(row.starts_at).toISOString(), to: startsAt.toISOString(), staffId, via: "manage_link" },
          ip: ctx.ip,
        });
        return true;
      });
      if (done) {
        const fresh = await findByTokenHash(db, hash);
        const booking = toPublicBooking(fresh!, now);
        return { ok: true, booking, notify: { to: fresh!.customer_email, manageToken: token, booking, uid: hash.slice(0, 32) } };
      }
    } catch (error) {
      if (pgErrorCode(error) === PG_EXCLUSION_VIOLATION) continue;
      throw error;
    }
  }
  return taken();
}

/** Same services; same stylist unless the client originally chose "first available". */
async function rescheduleSelection(db: Queryable, row: AppointmentRow): Promise<{ catalog: BookingCatalog; sel: ResolvedSelection } | null> {
  const ids = row.services.map((s) => s.id);
  if (ids.some((id) => !id)) return null;
  const catalog = await loadBookingCatalog(db);
  const resolved = resolveSelection(catalog, ids as string[], row.any_staff ? "any" : row.staff_id);
  return resolved.ok ? { catalog, sel: resolved.value } : null;
}

// ---------------------------------------------------------------------------------------------
// Availability (public, hint only)
// ---------------------------------------------------------------------------------------------

export interface AvailabilityQuery {
  serviceIds: string[];
  staffId: string;
  from: string;
  to: string;
  token?: string;
}

export type AvailabilityResult =
  | { ok: true; firstDate: string; lastDate: string; from: string; to: string; days: AvailabilityDay[] }
  | { ok: false; error: "invalid_request" | "unavailable_selection" | "not_found" };

export async function getAvailability(db: Db | null, query: AvailabilityQuery, now = new Date()): Promise<AvailabilityResult> {
  if (!isLocalDate(query.from) || !isLocalDate(query.to) || query.from > query.to || diffDays(query.to, query.from) > 45) {
    return { ok: false, error: "invalid_request" };
  }
  const rules = resolveRules();
  const firstDate = todayLocal(now, TZ);
  const lastDate = horizonEnd(now, rules);
  const from = query.from < firstDate ? firstDate : query.from;
  const to = query.to > lastDate ? lastDate : query.to;

  let catalog: BookingCatalog;
  let sel: ResolvedSelection;
  let excludeAppointmentId: string | undefined;
  if (query.token) {
    if (!db || !isWellFormedToken(query.token)) return { ok: false, error: "not_found" };
    const row = await findByTokenHash(db, sha256(query.token));
    if (!row) return { ok: false, error: "not_found" };
    const r = await rescheduleSelection(db, row);
    if (!r) return { ok: false, error: "unavailable_selection" };
    ({ catalog, sel } = r);
    excludeAppointmentId = row.id;
  } else {
    if (query.serviceIds.length === 0 || !query.serviceIds.every((id) => ID_RE.test(id)) || !(query.staffId === "any" || ID_RE.test(query.staffId))) {
      return { ok: false, error: "invalid_request" };
    }
    catalog = await loadBookingCatalog(db);
    const resolved = resolveSelection(catalog, query.serviceIds, query.staffId);
    if (!resolved.ok) return { ok: false, error: "unavailable_selection" };
    sel = resolved.value;
  }
  if (from > to) return { ok: true, firstDate, lastDate, from: query.from, to: query.to, days: [] };

  const schedule = await loadSchedule(db, sel.staff.map((m) => m.id), dayRange(from, to), { excludeAppointmentId });
  const days = computeAvailability({ ...baseInput(catalog, sel, now), from, to, ...schedule });
  return {
    ok: true,
    firstDate,
    lastDate,
    from: query.from,
    to: query.to,
    days: days.filter((d) => d.slots.length > 0).map((d) => ({ date: d.date, times: d.slots.map((s) => s.time) })),
  };
}
