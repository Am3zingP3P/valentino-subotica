/**
 * Admin use-cases. Every mutation takes the acting user, checks permissions here (not only in the UI)
 * and writes an audit_log row in the same transaction.
 */
import { randomUUID } from "node:crypto";
import type { L10n } from "@/lib/types";
import { canActForStaff, canSeeStaff, can, type Role, type SessionUser } from "@/lib/auth/permissions";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { PG_EXCLUSION_VIOLATION, PG_UNIQUE_VIOLATION, join, json, pgErrorCode, sql, type Db, type Queryable } from "@/lib/db/sql";
import { salon } from "@/content/salon";
import { computeAvailability } from "./availability";
import { ALL_STATUSES, BOOKING_RULES, type AppointmentStatus } from "./config";
import { loadBookingCatalog, loadCatalogFromDb, loadSchedule } from "./data";
import { normalizePhone } from "./phone";
import { resolveSelection } from "./selection";
import { audit, getServerSecret, manageTokenFor, sha256 } from "./security";
import { isHm, isLocalDate, localRangeToUtc, localToUtc, parseHm, type LocalDate } from "./time";

const TZ = BOOKING_RULES.timeZone;
export type AdminResult<T = undefined> = { ok: true; value?: T } | { ok: false; error: string };

const actor = (u: SessionUser) => ({ actorType: "staff" as const, actorId: u.id, actorLabel: `${u.name} (${u.role})` });

// ---------------------------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------------------------

export interface AdminAppointment {
  id: string;
  staffId: string;
  startsAt: string;
  endsAt: string;
  blockedUntil: string;
  status: AppointmentStatus;
  source: "online" | "admin";
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customerNote: string | null;
  internalNote: string | null;
  services: { id: string | null; name: L10n; durationMin: number }[];
  totalPriceRsd: number | null;
  priceFrom: boolean;
  anyStaff: boolean;
  createdAt: string;
}

export async function listAppointments(db: Queryable, user: SessionUser, range: { from: LocalDate; to: LocalDate; staffId?: string | null }): Promise<AdminAppointment[]> {
  const { start, end } = localRangeToUtc(range.from, range.to, TZ);
  const filters = [sql`a.starts_at < ${end}`, sql`a.ends_at > ${start}`];
  if (!can(user, "calendar.all")) filters.push(sql`a.staff_id = ${user.staffId ?? "__none__"}`);
  else if (range.staffId) filters.push(sql`a.staff_id = ${range.staffId}`);
  const rows = await db.query<{
    id: string; staff_id: string; starts_at: Date; ends_at: Date; blocked_until: Date; status: AppointmentStatus; source: "online" | "admin";
    customer_id: string; customer_name: string; phone: string; customer_email: string | null; customer_note: string | null; internal_note: string | null;
    services: AdminAppointment["services"]; total_price_rsd: number | null; price_from: boolean; any_staff: boolean; created_at: Date;
  }>(sql`
    select a.*, c.phone,
      coalesce((select json_agg(json_build_object('id', x.service_id, 'name', x.name, 'durationMin', x.duration_min) order by x.position)
        from appointment_services x where x.appointment_id = a.id), '[]'::json) as services
    from appointments a join customers c on c.id = a.customer_id
    where ${join(filters, sql` and `)}
    order by a.starts_at`);
  return rows.map((r) => ({
    id: r.id,
    staffId: r.staff_id,
    startsAt: new Date(r.starts_at).toISOString(),
    endsAt: new Date(r.ends_at).toISOString(),
    blockedUntil: new Date(r.blocked_until).toISOString(),
    status: r.status,
    source: r.source,
    customerId: r.customer_id,
    customerName: r.customer_name,
    customerPhone: r.phone,
    customerEmail: r.customer_email,
    customerNote: r.customer_note,
    internalNote: r.internal_note,
    services: r.services,
    totalPriceRsd: r.total_price_rsd,
    priceFrom: r.price_from,
    anyStaff: r.any_staff,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function listTimeOff(db: Queryable, user: SessionUser, range: { from: LocalDate; to: LocalDate }) {
  const { start, end } = localRangeToUtc(range.from, range.to, TZ);
  const rows = await db.query<{ id: string; staff_id: string; starts_at: Date; ends_at: Date; reason: string | null }>(sql`
    select id, staff_id, starts_at, ends_at, reason from time_off where starts_at < ${end} and ends_at > ${start} order by starts_at`);
  return rows
    .filter((r) => canSeeStaff(user, r.staff_id))
    .map((r) => ({ id: r.id, staffId: r.staff_id, startsAt: new Date(r.starts_at).toISOString(), endsAt: new Date(r.ends_at).toISOString(), reason: r.reason }));
}

async function loadAppointmentForAction(db: Queryable, user: SessionUser, id: string) {
  const [row] = await db.query<{ id: string; staff_id: string; status: AppointmentStatus; starts_at: Date; ends_at: Date; blocked_until: Date }>(
    sql`select id, staff_id, status, starts_at, ends_at, blocked_until from appointments where id = ${id}`,
  );
  if (!row) return { error: "not_found" as const };
  if (!canActForStaff(user, row.staff_id)) return { error: "forbidden" as const };
  return { row };
}

const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  booked: ["confirmed", "arrived", "completed", "no_show", "cancelled"],
  confirmed: ["booked", "arrived", "completed", "no_show", "cancelled"],
  arrived: ["completed", "no_show", "confirmed", "cancelled"],
  completed: ["arrived"],
  no_show: ["booked", "confirmed"],
  cancelled: ["booked"],
};

export async function setAppointmentStatus(db: Db, user: SessionUser, id: string, status: string): Promise<AdminResult> {
  if (!(ALL_STATUSES as readonly string[]).includes(status)) return { ok: false, error: "invalid" };
  const found = await loadAppointmentForAction(db, user, id);
  if ("error" in found) return { ok: false, error: found.error! };
  const { row } = found;
  if (!TRANSITIONS[row.status].includes(status as AppointmentStatus)) return { ok: false, error: "invalid_transition" };
  try {
    await db.tx(async (tx) => {
      await tx.query(sql`
        update appointments set status = ${status},
          cancelled_at = ${status === "cancelled" ? new Date() : null}, cancelled_by = ${status === "cancelled" ? "staff" : null},
          updated_at = now()
        where id = ${id}`);
      await audit(tx, { ...actor(user), action: "appointment.status", entity: "appointment", entityId: id, data: { from: row.status, to: status } });
    });
  } catch (error) {
    if (pgErrorCode(error) === PG_EXCLUSION_VIOLATION) return { ok: false, error: "conflict" }; // re-activating into an occupied slot
    throw error;
  }
  return { ok: true };
}

export async function rescheduleAppointment(db: Db, user: SessionUser, id: string, target: { date: string; time: string; staffId: string }): Promise<AdminResult> {
  if (!isLocalDate(target.date) || !isHm(target.time)) return { ok: false, error: "invalid" };
  const found = await loadAppointmentForAction(db, user, id);
  if ("error" in found) return { ok: false, error: found.error! };
  const { row } = found;
  if (!canActForStaff(user, target.staffId)) return { ok: false, error: "forbidden" };
  const start = localToUtc(target.date, parseHm(target.time), TZ);
  if (!start) return { ok: false, error: "invalid" };
  const duration = new Date(row.ends_at).getTime() - new Date(row.starts_at).getTime();
  const buffer = new Date(row.blocked_until).getTime() - new Date(row.ends_at).getTime();
  const ends = new Date(start.getTime() + duration);
  const blocked = new Date(ends.getTime() + buffer);
  try {
    await db.tx(async (tx) => {
      await tx.query(sql`
        update appointments set staff_id = ${target.staffId}, starts_at = ${start}, ends_at = ${ends}, blocked_until = ${blocked},
          reminder_sent_at = null, updated_at = now() where id = ${id}`);
      await audit(tx, {
        ...actor(user),
        action: "appointment.reschedule",
        entity: "appointment",
        entityId: id,
        data: { from: new Date(row.starts_at).toISOString(), to: start.toISOString(), fromStaff: row.staff_id, toStaff: target.staffId },
      });
    });
  } catch (error) {
    if (pgErrorCode(error) === PG_EXCLUSION_VIOLATION) return { ok: false, error: "conflict" };
    if (pgErrorCode(error) === "23503") return { ok: false, error: "invalid" };
    throw error;
  }
  return { ok: true };
}

export async function saveInternalNote(db: Db, user: SessionUser, id: string, note: string): Promise<AdminResult> {
  const found = await loadAppointmentForAction(db, user, id);
  if ("error" in found) return { ok: false, error: found.error! };
  const value = note.trim().slice(0, 2000) || null;
  await db.tx(async (tx) => {
    await tx.query(sql`update appointments set internal_note = ${value}, updated_at = now() where id = ${id}`);
    await audit(tx, { ...actor(user), action: "appointment.note", entity: "appointment", entityId: id });
  });
  return { ok: true };
}

/** Suggested free start times for staff (admin: no minimum notice, no horizon limit beyond 1 year). */
export async function adminFreeTimes(db: Db, serviceIds: string[], staffId: string, date: LocalDate): Promise<string[]> {
  const catalog = await loadBookingCatalog(db);
  const sel = resolveSelection({ ...catalog, bookableStaffIds: undefined }, serviceIds, staffId);
  if (!sel.ok) return [];
  const range = { ...localRangeToUtc(date, date, TZ), fromDate: date, toDate: date };
  const schedule = await loadSchedule(db, [staffId], range);
  const [day] = computeAvailability({
    now: new Date(),
    from: date,
    to: date,
    durationMin: sel.value.durationMin,
    bufferMin: sel.value.bufferMin,
    staffIds: [staffId],
    workingHours: catalog.workingHours,
    salonHours: salon.openingHours,
    ...schedule,
    rules: { minNoticeMin: 0, horizonDays: 366 },
  });
  return day?.slots.map((s) => s.time) ?? [];
}

export interface ManualBookingInput {
  serviceIds: string[];
  staffId: string;
  date: string;
  time: string;
  name: string;
  phone: string;
  email?: string | null;
  note?: string | null;
  locale?: "hu" | "sr" | "en";
}

/** Phone booking entered by staff. Overlaps are still impossible (exclusion constraint); hours are not enforced. */
export async function createManualBooking(db: Db, user: SessionUser, input: ManualBookingInput): Promise<AdminResult<{ id: string; manageToken: string }>> {
  if (!canActForStaff(user, input.staffId)) return { ok: false, error: "forbidden" };
  if (!isLocalDate(input.date) || !isHm(input.time)) return { ok: false, error: "invalid_time" };
  const name = (input.name ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 120) return { ok: false, error: "invalid_name" };
  const phone = normalizePhone(input.phone ?? "");
  if (!phone.ok) return { ok: false, error: "invalid_phone" };
  const email = (input.email ?? "").trim().toLowerCase() || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "invalid_email" };
  const catalog = await loadBookingCatalog(db);
  // Staff may also book consultation services and staff who are not bookable online.
  const catalogForStaff = { ...catalog, bookableStaffIds: undefined, services: catalog.services.map((s) => ({ ...s, requiresConsultation: false })) };
  const sel = resolveSelection(catalogForStaff, input.serviceIds, input.staffId);
  if (!sel.ok) return { ok: false, error: `selection_${sel.error}` };
  const start = localToUtc(input.date, parseHm(input.time), TZ);
  if (!start) return { ok: false, error: "invalid_time" };
  const ends = new Date(start.getTime() + sel.value.durationMin * 60_000);
  const blocked = new Date(ends.getTime() + sel.value.bufferMin * 60_000);
  const id = randomUUID();
  const token = manageTokenFor(id, await getServerSecret(db));
  const locale = input.locale ?? "hu";
  try {
    await db.tx(async (tx) => {
      const [customer] = await tx.query<{ id: string }>(sql`
        insert into customers (name, phone, email, locale) values (${name}, ${phone.e164}, ${email}, ${locale})
        on conflict (phone) do update set email = coalesce(customers.email, excluded.email), updated_at = now()
        returning id`);
      await tx.query(sql`
        insert into appointments (id, staff_id, customer_id, department_id, starts_at, ends_at, blocked_until, status, source, locale,
          customer_name, customer_email, customer_note, total_price_rsd, price_from, manage_token_hash, created_by)
        values (${id}, ${input.staffId}, ${customer.id}, ${sel.value.department}, ${start}, ${ends}, ${blocked}, 'booked', 'admin', ${locale},
          ${name}, ${email}, ${(input.note ?? "").trim().slice(0, 500) || null}, ${sel.value.priceRsd}, ${sel.value.priceFrom}, ${sha256(token)}, ${user.id})`);
      for (const [i, s] of sel.value.services.entries()) {
        await tx.query(sql`
          insert into appointment_services (appointment_id, position, service_id, name, duration_min, price_rsd, price_from)
          values (${id}, ${i}, ${s.id}, ${json(s.name)}, ${s.durationMin}, ${s.priceRsd}, ${s.priceFrom})`);
      }
      await audit(tx, { ...actor(user), action: "appointment.create", entity: "appointment", entityId: id, data: { source: "admin", staffId: input.staffId, startsAt: start.toISOString() } });
    });
  } catch (error) {
    if (pgErrorCode(error) === PG_EXCLUSION_VIOLATION) return { ok: false, error: "conflict" };
    throw error;
  }
  return { ok: true, value: { id, manageToken: token } };
}

// ---------------------------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------------------------

export async function listCustomers(db: Queryable, search: string) {
  const q = search.trim();
  const digits = q.replace(/\D/g, "");
  const filter = q
    ? sql`where c.name ilike ${"%" + q + "%"} or c.email ilike ${"%" + q + "%"} ${digits.length >= 3 ? sql`or c.phone like ${"%" + digits + "%"}` : sql``}`
    : sql``;
  return db.query<{ id: string; name: string; phone: string; email: string | null; marketing_consent: boolean; visits: number; last_visit: Date | null; next_visit: Date | null }>(sql`
    select c.id, c.name, c.phone, c.email, c.marketing_consent,
      (select count(*)::int from appointments a where a.customer_id = c.id and a.status in ('completed', 'arrived')) as visits,
      (select max(a.starts_at) from appointments a where a.customer_id = c.id and a.starts_at <= now() and a.status <> 'cancelled') as last_visit,
      (select min(a.starts_at) from appointments a where a.customer_id = c.id and a.starts_at > now() and a.status in ('booked', 'confirmed')) as next_visit
    from customers c ${filter}
    order by c.updated_at desc limit 200`);
}

export async function getCustomer(db: Queryable, id: string) {
  const [customer] = await db.query<{ id: string; name: string; phone: string; email: string | null; locale: string; marketing_consent: boolean; marketing_consent_at: Date | null; notes: string | null; created_at: Date }>(
    sql`select id, name, phone, email, locale, marketing_consent, marketing_consent_at, notes, created_at from customers where id = ${id}`,
  );
  if (!customer) return null;
  const history = await db.query<{ id: string; starts_at: Date; status: AppointmentStatus; staff_id: string; staff_name: L10n; services: { name: L10n }[]; total_price_rsd: number | null; source: string }>(sql`
    select a.id, a.starts_at, a.status, a.staff_id, s.display_name as staff_name, a.total_price_rsd, a.source,
      coalesce((select json_agg(json_build_object('name', x.name) order by x.position) from appointment_services x where x.appointment_id = a.id), '[]'::json) as services
    from appointments a join staff s on s.id = a.staff_id where a.customer_id = ${id} order by a.starts_at desc limit 200`);
  return { customer, history };
}

export async function updateCustomer(db: Db, user: SessionUser, id: string, data: { notes: string; marketingConsent: boolean }): Promise<AdminResult> {
  if (!can(user, "customers.edit")) return { ok: false, error: "forbidden" };
  await db.tx(async (tx) => {
    await tx.query(sql`
      update customers set notes = ${data.notes.trim().slice(0, 2000) || null}, marketing_consent = ${data.marketingConsent},
        marketing_consent_at = case when ${data.marketingConsent} and not marketing_consent then now() when not ${data.marketingConsent} then null else marketing_consent_at end,
        updated_at = now()
      where id = ${id}`);
    await audit(tx, { ...actor(user), action: "customer.update", entity: "customer", entityId: id, data: { marketingConsent: data.marketingConsent } });
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Services & categories
// ---------------------------------------------------------------------------------------------

export async function loadAdminCatalog(db: Queryable) {
  return loadCatalogFromDb(db);
}

export interface ServiceInput {
  id?: string;
  department: "men" | "women";
  categoryId: string;
  name: L10n;
  description: L10n;
  durationMin: number;
  bufferMin: number;
  priceRsd: number | null;
  priceFrom: boolean;
  requiresConsultation: boolean;
  combinable: boolean;
  active: boolean;
  sort: number;
  staffIds: string[];
}

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/đ/g, "dj")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Server-side length caps for translated texts (the form limits are only a convenience). */
function l10nTooLong(value: L10n | null | undefined, max: number): boolean {
  return !!value && Object.values(value).some((v) => typeof v !== "string" || v.length > max);
}

export async function saveService(db: Db, user: SessionUser, input: ServiceInput): Promise<AdminResult<{ id: string }>> {
  if (!can(user, "services.manage")) return { ok: false, error: "forbidden" };
  if (!input.name.hu?.trim() || !input.name.sr?.trim() || !input.name.en?.trim()) return { ok: false, error: "names_required" };
  if (l10nTooLong(input.name, 120) || l10nTooLong(input.description, 400) || !["men", "women"].includes(input.department)) return { ok: false, error: "invalid" };
  if (!Array.isArray(input.staffIds) || !Number.isInteger(input.sort)) return { ok: false, error: "invalid" };
  if (!(input.durationMin >= 5 && input.durationMin <= 600) || !(input.bufferMin >= 0 && input.bufferMin <= 120)) return { ok: false, error: "invalid_duration" };
  if (input.priceRsd != null && !(input.priceRsd >= 0 && input.priceRsd <= 1_000_000)) return { ok: false, error: "invalid_price" };
  const isNew = !input.id;
  const id = input.id || `${input.department}-${slugify(input.name.en) || randomUUID().slice(0, 8)}`;
  try {
    await db.tx(async (tx) => {
      if (isNew) {
        await tx.query(sql`
          insert into services (id, department_id, category_id, name, description, duration_min, buffer_min, price_rsd, price_from,
            requires_consultation, combinable, active, is_sample, sort)
          values (${id}, ${input.department}, ${input.categoryId}, ${json(input.name)}, ${json(input.description)}, ${input.durationMin},
            ${input.bufferMin}, ${input.priceRsd}, ${input.priceFrom}, ${input.requiresConsultation}, ${input.combinable}, ${input.active}, false, ${input.sort})`);
      } else {
        await tx.query(sql`
          update services set department_id = ${input.department}, category_id = ${input.categoryId}, name = ${json(input.name)},
            description = ${json(input.description)}, duration_min = ${input.durationMin}, buffer_min = ${input.bufferMin}, price_rsd = ${input.priceRsd},
            price_from = ${input.priceFrom}, requires_consultation = ${input.requiresConsultation}, combinable = ${input.combinable},
            active = ${input.active}, is_sample = false, sort = ${input.sort}, updated_at = now()
          where id = ${id}`);
      }
      await tx.query(sql`delete from staff_services where service_id = ${id}`);
      for (const staffId of input.staffIds) await tx.query(sql`insert into staff_services (staff_id, service_id) values (${staffId}, ${id})`);
      await audit(tx, { ...actor(user), action: isNew ? "service.create" : "service.update", entity: "service", entityId: id, data: { priceRsd: input.priceRsd, durationMin: input.durationMin, active: input.active } });
    });
  } catch (error) {
    const code = pgErrorCode(error);
    if (code === PG_UNIQUE_VIOLATION) return { ok: false, error: "duplicate_id" };
    if (code === "23503" || code === "23514") return { ok: false, error: "invalid" };
    throw error;
  }
  return { ok: true, value: { id } };
}

export async function deleteService(db: Db, user: SessionUser, id: string): Promise<AdminResult> {
  if (!can(user, "services.manage")) return { ok: false, error: "forbidden" };
  await db.tx(async (tx) => {
    // Booked appointments keep their snapshot (appointment_services.service_id is set null).
    await tx.query(sql`delete from services where id = ${id}`);
    await audit(tx, { ...actor(user), action: "service.delete", entity: "service", entityId: id });
  });
  return { ok: true };
}

export async function saveCategory(db: Db, user: SessionUser, input: { id?: string; department: "men" | "women"; name: L10n; sort: number }): Promise<AdminResult> {
  if (!can(user, "services.manage")) return { ok: false, error: "forbidden" };
  if (!input.name.hu?.trim() || !input.name.sr?.trim() || !input.name.en?.trim()) return { ok: false, error: "names_required" };
  const id = input.id || `${input.department}-${slugify(input.name.en) || randomUUID().slice(0, 8)}`;
  try {
    await db.tx(async (tx) => {
      await tx.query(sql`
        insert into service_categories (id, department_id, name, sort) values (${id}, ${input.department}, ${json(input.name)}, ${input.sort})
        on conflict (id) do update set name = excluded.name, sort = excluded.sort`);
      await audit(tx, { ...actor(user), action: "category.save", entity: "category", entityId: id });
    });
  } catch (error) {
    if (pgErrorCode(error) === "23503") return { ok: false, error: "invalid" };
    throw error;
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Staff, hours, time off
// ---------------------------------------------------------------------------------------------

export interface StaffInput {
  id?: string;
  displayName: string;
  role: L10n;
  bio: L10n;
  department: "men" | "women" | "both";
  active: boolean;
  bookableOnline: boolean;
  sort: number;
  serviceIds: string[];
}

export async function saveStaff(db: Db, user: SessionUser, input: StaffInput): Promise<AdminResult<{ id: string }>> {
  if (!can(user, "staff.manage")) return { ok: false, error: "forbidden" };
  const name = input.displayName.trim();
  if (name.length < 1 || name.length > 80) return { ok: false, error: "invalid_name" };
  if (l10nTooLong(input.role, 120) || l10nTooLong(input.bio, 1000) || !["men", "women", "both"].includes(input.department) || !Array.isArray(input.serviceIds)) {
    return { ok: false, error: "invalid" };
  }
  const isNew = !input.id;
  const base = slugify(name) || "staff";
  const id = input.id || `${base}-${randomUUID().slice(0, 4)}`;
  const display = { hu: name, sr: name, en: name };
  try {
    await db.tx(async (tx) => {
      if (isNew) {
        await tx.query(sql`
          insert into staff (id, slug, display_name, role, department, bio, active, bookable_online, is_sample, sort)
          values (${id}, ${id}, ${json(display)}, ${json(input.role)}, ${input.department}, ${json(input.bio)}, ${input.active}, ${input.bookableOnline}, false, ${input.sort})`);
        // Default: the salon's opening hours.
        for (const h of salon.openingHours) {
          await tx.query(sql`insert into working_hours (staff_id, weekday, start_time, end_time, breaks) values (${id}, ${h.day}, ${h.open}, ${h.close}, ${json([])})`);
        }
      } else {
        await tx.query(sql`
          update staff set display_name = ${json(display)}, role = ${json(input.role)}, department = ${input.department}, bio = ${json(input.bio)},
            active = ${input.active}, bookable_online = ${input.bookableOnline}, is_sample = false, sort = ${input.sort}, updated_at = now()
          where id = ${id}`);
      }
      await tx.query(sql`delete from staff_services where staff_id = ${id}`);
      for (const s of input.serviceIds) await tx.query(sql`insert into staff_services (staff_id, service_id) values (${id}, ${s})`);
      await audit(tx, { ...actor(user), action: isNew ? "staff.create" : "staff.update", entity: "staff", entityId: id, data: { active: input.active } });
    });
  } catch (error) {
    if (pgErrorCode(error) === "23503") return { ok: false, error: "invalid" };
    throw error;
  }
  return { ok: true, value: { id } };
}

export interface DayHours {
  day: number;
  enabled: boolean;
  start: string;
  end: string;
  breaks: { start: string; end: string }[];
}

export async function saveWorkingHours(db: Db, user: SessionUser, staffId: string, days: DayHours[]): Promise<AdminResult> {
  if (!can(user, "staff.manage")) return { ok: false, error: "forbidden" };
  for (const d of days) {
    if (!d.enabled) continue;
    if (!isHm(d.start) || !isHm(d.end) || d.end <= d.start) return { ok: false, error: "invalid_hours" };
    for (const b of d.breaks) if (!isHm(b.start) || !isHm(b.end) || b.end <= b.start || b.start < d.start || b.end > d.end) return { ok: false, error: "invalid_break" };
  }
  await db.tx(async (tx) => {
    await tx.query(sql`delete from working_hours where staff_id = ${staffId}`);
    for (const d of days.filter((x) => x.enabled && x.day >= 1 && x.day <= 7)) {
      await tx.query(sql`insert into working_hours (staff_id, weekday, start_time, end_time, breaks) values (${staffId}, ${d.day}, ${d.start}, ${d.end}, ${json(d.breaks)})`);
    }
    await audit(tx, { ...actor(user), action: "staff.hours", entity: "staff", entityId: staffId, data: { days: days.filter((d) => d.enabled).map((d) => `${d.day}:${d.start}-${d.end}`) } });
  });
  return { ok: true };
}

export async function addTimeOff(db: Db, user: SessionUser, input: { staffId: string; startDate: string; startTime: string; endDate: string; endTime: string; reason?: string }): Promise<AdminResult> {
  if (!(can(user, "staff.manage") || (can(user, "staff.ownTime") && user.staffId === input.staffId))) return { ok: false, error: "forbidden" };
  if (!isLocalDate(input.startDate) || !isLocalDate(input.endDate) || !isHm(input.startTime) || !isHm(input.endTime)) return { ok: false, error: "invalid" };
  const start = localToUtc(input.startDate, parseHm(input.startTime), TZ);
  const end = localToUtc(input.endDate, parseHm(input.endTime), TZ) ?? (input.endTime === "24:00" ? localRangeToUtc(input.endDate, input.endDate, TZ).end : null);
  if (!start || !end || end <= start) return { ok: false, error: "invalid_range" };
  await db.tx(async (tx) => {
    const [row] = await tx.query<{ id: string }>(sql`
      insert into time_off (staff_id, starts_at, ends_at, reason) values (${input.staffId}, ${start}, ${end}, ${(input.reason ?? "").trim().slice(0, 200) || null}) returning id`);
    await audit(tx, { ...actor(user), action: "timeoff.create", entity: "time_off", entityId: row.id, data: { staffId: input.staffId, start: start.toISOString(), end: end.toISOString() } });
  });
  return { ok: true };
}

export async function deleteTimeOff(db: Db, user: SessionUser, id: string): Promise<AdminResult> {
  const [row] = await db.query<{ staff_id: string }>(sql`select staff_id from time_off where id = ${id}`);
  if (!row) return { ok: false, error: "not_found" };
  if (!(can(user, "staff.manage") || (can(user, "staff.ownTime") && user.staffId === row.staff_id))) return { ok: false, error: "forbidden" };
  await db.tx(async (tx) => {
    await tx.query(sql`delete from time_off where id = ${id}`);
    await audit(tx, { ...actor(user), action: "timeoff.delete", entity: "time_off", entityId: id, data: { staffId: row.staff_id } });
  });
  return { ok: true };
}

export async function upcomingTimeOff(db: Queryable, staffId: string) {
  return db.query<{ id: string; starts_at: Date; ends_at: Date; reason: string | null }>(
    sql`select id, starts_at, ends_at, reason from time_off where staff_id = ${staffId} and ends_at > now() order by starts_at limit 100`,
  );
}

// ---------------------------------------------------------------------------------------------
// Salon closures / special hours
// ---------------------------------------------------------------------------------------------

export async function listClosures(db: Queryable) {
  return db.query<{ id: string; date: string; closed: boolean; open_time: string | null; close_time: string | null; note: string | null }>(
    sql`select id, to_char(date, 'YYYY-MM-DD') as date, closed, open_time, close_time, note from salon_closures where date >= current_date - 7 order by date`,
  );
}

export async function saveClosure(db: Db, user: SessionUser, input: { date: string; closed: boolean; open?: string; close?: string; note?: string }): Promise<AdminResult> {
  if (!can(user, "closures.manage")) return { ok: false, error: "forbidden" };
  if (!isLocalDate(input.date)) return { ok: false, error: "invalid_date" };
  if (!input.closed && (!input.open || !input.close || !isHm(input.open) || !isHm(input.close) || input.close <= input.open)) return { ok: false, error: "invalid_hours" };
  await db.tx(async (tx) => {
    await tx.query(sql`
      insert into salon_closures (date, closed, open_time, close_time, note)
      values (${input.date}::date, ${input.closed}, ${input.closed ? null : input.open!}, ${input.closed ? null : input.close!}, ${(input.note ?? "").trim().slice(0, 200) || null})
      on conflict (date) do update set closed = excluded.closed, open_time = excluded.open_time, close_time = excluded.close_time, note = excluded.note`);
    await audit(tx, { ...actor(user), action: "closure.save", entity: "closure", entityId: input.date, data: { closed: input.closed, open: input.open, close: input.close } });
  });
  return { ok: true };
}

export async function deleteClosure(db: Db, user: SessionUser, id: string): Promise<AdminResult> {
  if (!can(user, "closures.manage")) return { ok: false, error: "forbidden" };
  await db.tx(async (tx) => {
    await tx.query(sql`delete from salon_closures where id = ${id}`);
    await audit(tx, { ...actor(user), action: "closure.delete", entity: "closure", entityId: id });
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Staff user accounts
// ---------------------------------------------------------------------------------------------

export async function listUsers(db: Queryable) {
  return db.query<{ id: string; email: string; name: string; role: Role; staff_id: string | null; active: boolean; last_login_at: Date | null }>(
    sql`select id, email, name, role, staff_id, active, last_login_at from staff_users order by active desc, role, name`,
  );
}

export async function createUser(db: Db, user: SessionUser | null, input: { email: string; name: string; password: string; role: Role; staffId?: string | null; locale?: "hu" | "sr" | "en" }, ip?: string): Promise<AdminResult<{ id: string }>> {
  if (user && !can(user, "users.manage")) return { ok: false, error: "forbidden" };
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "invalid_email" };
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) return { ok: false, error: "invalid_name" };
  const pw = passwordProblem(input.password);
  if (pw) return { ok: false, error: `password_${pw}` };
  if (!["owner", "reception", "stylist"].includes(input.role)) return { ok: false, error: "invalid" };
  if (input.role === "stylist" && !input.staffId) return { ok: false, error: "stylist_needs_staff" };
  const hash = await hashPassword(input.password);
  try {
    const id = await db.tx(async (tx) => {
      const [row] = await tx.query<{ id: string }>(sql`
        insert into staff_users (email, name, password_hash, role, staff_id, locale)
        values (${email}, ${name}, ${hash}, ${input.role}, ${input.staffId || null}, ${input.locale ?? "hu"}) returning id`);
      await audit(tx, {
        ...(user ? actor(user) : { actorType: "system" as const, actorLabel: "setup" }),
        action: user ? "user.create" : "setup.owner",
        entity: "staff_user",
        entityId: row.id,
        data: { email, role: input.role },
        ip,
      });
      return row.id;
    });
    return { ok: true, value: { id } };
  } catch (error) {
    if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) return { ok: false, error: "email_taken" };
    if (pgErrorCode(error) === "23503") return { ok: false, error: "invalid" };
    throw error;
  }
}

export async function updateUser(db: Db, user: SessionUser, id: string, input: { role: Role; staffId: string | null; active: boolean }): Promise<AdminResult> {
  if (!can(user, "users.manage")) return { ok: false, error: "forbidden" };
  if (id === user.id && (input.role !== "owner" || !input.active)) return { ok: false, error: "cannot_demote_self" };
  if (input.role === "stylist" && !input.staffId) return { ok: false, error: "stylist_needs_staff" };
  await db.tx(async (tx) => {
    await tx.query(sql`
      update staff_users set role = ${input.role}, staff_id = ${input.staffId}, active = ${input.active},
        session_version = session_version + 1, updated_at = now() where id = ${id}`);
    await audit(tx, { ...actor(user), action: "user.update", entity: "staff_user", entityId: id, data: input });
  });
  return { ok: true };
}

export async function setPassword(db: Db, user: SessionUser, id: string, password: string): Promise<AdminResult> {
  if (id !== user.id && !can(user, "users.manage")) return { ok: false, error: "forbidden" };
  const pw = passwordProblem(password);
  if (pw) return { ok: false, error: `password_${pw}` };
  const hash = await hashPassword(password);
  await db.tx(async (tx) => {
    // Bumping session_version signs the user out on every device.
    await tx.query(sql`update staff_users set password_hash = ${hash}, session_version = session_version + 1, updated_at = now() where id = ${id}`);
    await audit(tx, { ...actor(user), action: id === user.id ? "user.password_change" : "user.password_reset", entity: "staff_user", entityId: id });
  });
  return { ok: true };
}

export async function ownerExists(db: Queryable): Promise<boolean> {
  const [row] = await db.query<{ has: boolean }>(sql`select exists(select 1 from staff_users where role = 'owner' and active) as has`);
  return !!row?.has;
}

// ---------------------------------------------------------------------------------------------
// Audit + export
// ---------------------------------------------------------------------------------------------

export async function listAudit(db: Queryable, limit = 300) {
  return db.query<{ id: number; at: Date; actor_type: string; actor_label: string | null; action: string; entity: string; entity_id: string | null; data: Record<string, unknown>; ip: string | null }>(
    sql`select id, at, actor_type, actor_label, action, entity, entity_id, data, ip from audit_log order by at desc, id desc limit ${limit}`,
  );
}

function csvCell(value: unknown): string {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // spreadsheet formula injection guard
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function exportAppointmentsCsv(db: Queryable, user: SessionUser, from: LocalDate, to: LocalDate): Promise<string> {
  const rows = await listAppointments(db, user, { from, to });
  const catalog = await loadCatalogFromDb(db);
  const staffName = new Map(catalog.staff.map((m) => [m.id, m.displayName.hu]));
  const fmt = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const header = ["date_time_local", "end_local", "staff", "status", "source", "customer", "phone", "email", "services", "price_rsd", "price_from", "customer_note", "internal_note"];
  const lines = rows.map((r) =>
    [fmt.format(new Date(r.startsAt)), fmt.format(new Date(r.endsAt)), staffName.get(r.staffId) ?? r.staffId, r.status, r.source, r.customerName, r.customerPhone, r.customerEmail,
      r.services.map((s) => s.name.hu).join(" + "), r.totalPriceRsd, r.priceFrom ? "yes" : "", r.customerNote, r.internalNote]
      .map(csvCell)
      .join(","),
  );
  return "﻿" + [header.join(","), ...lines].join("\r\n") + "\r\n";
}
