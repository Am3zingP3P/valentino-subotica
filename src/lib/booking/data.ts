/** Database loaders for the catalog and schedules (shared by public booking and admin). */
import type { Catalog, Department, L10n, Service, ServiceCategory, StaffMember, WorkingHours } from "@/lib/types";
import { sql, type Queryable } from "@/lib/db/sql";
import { seedCatalog, workingHours as seedWorkingHours } from "@/content/catalog.seed";
import type { Closure, StaffRange } from "./availability";
import { ACTIVE_STATUSES } from "./config";
import type { LocalDate } from "./time";

export interface BookingCatalog extends Catalog {
  workingHours: WorkingHours[];
  /** Active staff that accept online bookings. */
  bookableStaffIds: string[];
}

type ServiceRow = {
  id: string;
  department_id: Service["department"];
  category_id: string;
  name: L10n;
  description: L10n;
  duration_min: number;
  buffer_min: number;
  price_rsd: number | null;
  price_from: boolean;
  requires_consultation: boolean;
  combinable: boolean;
  active: boolean;
  is_sample: boolean;
  sort: number;
};

type StaffRow = {
  id: string;
  slug: string;
  display_name: L10n;
  role: L10n;
  department: StaffMember["department"];
  bio: L10n;
  photo: string | null;
  active: boolean;
  bookable_online: boolean;
  is_sample: boolean;
  sort: number;
  service_ids: string[];
};

export function mapService(r: ServiceRow): Service {
  return {
    id: r.id,
    department: r.department_id,
    categoryId: r.category_id,
    name: r.name,
    description: r.description,
    durationMin: r.duration_min,
    bufferMin: r.buffer_min,
    priceRsd: r.price_rsd,
    priceFrom: r.price_from,
    requiresConsultation: r.requires_consultation,
    combinable: r.combinable,
    active: r.active,
    sort: r.sort,
    isSample: r.is_sample,
  };
}

export function mapStaff(r: StaffRow): StaffMember {
  return {
    id: r.id,
    slug: r.slug,
    displayName: r.display_name,
    role: r.role,
    department: r.department,
    bio: r.bio,
    serviceIds: r.service_ids ?? [],
    photo: r.photo,
    active: r.active,
    sort: r.sort,
    isSample: r.is_sample,
  };
}

/** Full catalog including inactive rows (callers filter). */
export async function loadCatalogFromDb(q: Queryable): Promise<BookingCatalog & { staffRows: StaffRow[] }> {
  const [departments, categories, serviceRows, staffRows, hours] = await Promise.all([
    q.query<{ id: Department["id"]; name: L10n; tagline: L10n }>(sql`select id, name, tagline from departments order by sort, id`),
    q.query<{ id: string; department_id: ServiceCategory["department"]; name: L10n; sort: number }>(
      sql`select id, department_id, name, sort from service_categories order by department_id, sort, id`,
    ),
    q.query<ServiceRow>(sql`select * from services order by department_id, sort, id`),
    q.query<StaffRow>(sql`
      select s.*, coalesce((select json_agg(ss.service_id order by ss.service_id) from staff_services ss where ss.staff_id = s.id), '[]'::json) as service_ids
      from staff s order by s.sort, s.id`),
    q.query<{ staff_id: string; weekday: number; start_time: string; end_time: string; breaks: { start: string; end: string }[] }>(
      sql`select staff_id, weekday, start_time, end_time, breaks from working_hours order by staff_id, weekday`,
    ),
  ]);
  const staff = staffRows.map(mapStaff);
  return {
    departments: departments.map((d) => ({ id: d.id, name: d.name, tagline: d.tagline })),
    categories: categories.map((c) => ({ id: c.id, department: c.department_id, name: c.name, sort: c.sort })),
    services: serviceRows.map(mapService),
    staff,
    source: "database",
    workingHours: hours.map((h) => ({ staffId: h.staff_id, day: h.weekday, start: h.start_time, end: h.end_time, breaks: h.breaks ?? [] })),
    bookableStaffIds: staffRows.filter((r) => r.active && r.bookable_online).map((r) => r.id),
    staffRows,
  };
}

/** Booking catalog: only active services/staff. Falls back to the sample seed when there is no database. */
export async function loadBookingCatalog(q: Queryable | null): Promise<BookingCatalog> {
  if (!q) {
    return {
      ...seedCatalog,
      services: seedCatalog.services.filter((s) => s.active),
      staff: seedCatalog.staff.filter((m) => m.active),
      workingHours: seedWorkingHours,
      bookableStaffIds: seedCatalog.staff.filter((m) => m.active).map((m) => m.id),
    };
  }
  const full = await loadCatalogFromDb(q);
  return {
    departments: full.departments,
    categories: full.categories,
    services: full.services.filter((s) => s.active),
    staff: full.staff.filter((m) => m.active),
    source: "database",
    workingHours: full.workingHours,
    bookableStaffIds: full.bookableStaffIds,
  };
}

export interface ScheduleData {
  closures: Closure[];
  timeOff: StaffRange[];
  busy: (StaffRange & { appointmentId: string })[];
}

export async function loadSchedule(
  q: Queryable | null,
  staffIds: string[],
  range: { start: Date; end: Date; fromDate: LocalDate; toDate: LocalDate },
  opts: { excludeAppointmentId?: string } = {},
): Promise<ScheduleData> {
  if (!q || staffIds.length === 0) return { closures: [], timeOff: [], busy: [] };
  const exclude = opts.excludeAppointmentId ? sql`and id <> ${opts.excludeAppointmentId}` : sql``;
  const [closures, timeOff, busy] = await Promise.all([
    q.query<{ date: string; closed: boolean; open_time: string | null; close_time: string | null }>(sql`
      select to_char(date, 'YYYY-MM-DD') as date, closed, open_time, close_time from salon_closures
      where date >= ${range.fromDate}::date and date <= ${range.toDate}::date`),
    q.query<{ staff_id: string; starts_at: Date; ends_at: Date }>(sql`
      select staff_id, starts_at, ends_at from time_off
      where staff_id = any(${staffIds}) and starts_at < ${range.end} and ends_at > ${range.start}`),
    q.query<{ id: string; staff_id: string; starts_at: Date; blocked_until: Date }>(sql`
      select id, staff_id, starts_at, blocked_until from appointments
      where staff_id = any(${staffIds}) and status = any(${[...ACTIVE_STATUSES]})
        and starts_at < ${range.end} and blocked_until > ${range.start} ${exclude}`),
  ]);
  return {
    closures: closures.map((c) => ({ date: c.date, closed: c.closed, open: c.open_time, close: c.close_time })),
    timeOff: timeOff.map((t) => ({ staffId: t.staff_id, start: new Date(t.starts_at), end: new Date(t.ends_at) })),
    busy: busy.map((b) => ({ appointmentId: b.id, staffId: b.staff_id, start: new Date(b.starts_at), end: new Date(b.blocked_until) })),
  };
}
