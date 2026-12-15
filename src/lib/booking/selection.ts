/**
 * Which service combinations can be booked online, and by whom.
 *  - 1..maxServices services, no duplicates, all active, all from ONE department
 *  - more than one service → every service must be `combinable`
 *  - `requiresConsultation` services are never bookable online
 *  - staff must perform ALL chosen services (and be active + bookable online)
 * Total chair time = sum of durations; cleanup buffer after the appointment = the largest buffer.
 */
import type { Catalog, DepartmentId, Service, StaffMember } from "@/lib/types";
import { BOOKING_RULES } from "./config";

export type SelectionError =
  | "empty"
  | "too_many"
  | "duplicate"
  | "unknown_service"
  | "inactive_service"
  | "mixed_departments"
  | "consultation_only"
  | "not_combinable"
  | "no_staff"
  | "staff_not_qualified";

export interface ResolvedSelection {
  services: Service[];
  department: DepartmentId;
  durationMin: number;
  bufferMin: number;
  priceRsd: number | null; // null when any service has no fixed price
  priceFrom: boolean;
  /** Qualified staff, in display order. With a specific staff request: exactly that member. */
  staff: StaffMember[];
  anyStaff: boolean;
}

export type SelectionResult = { ok: true; value: ResolvedSelection } | { ok: false; error: SelectionError };

export interface SelectionCatalog {
  services: Service[];
  staff: StaffMember[];
  /** Staff ids that accept online bookings (defaults to all active staff). */
  bookableStaffIds?: string[];
}

export function staffCanDo(member: StaffMember, services: Service[], department: DepartmentId): boolean {
  if (!member.active) return false;
  if (member.department !== "both" && member.department !== department) return false;
  return services.every((s) => member.serviceIds.includes(s.id));
}

export function qualifiedStaff(catalog: SelectionCatalog, services: Service[], department: DepartmentId): StaffMember[] {
  const bookable = catalog.bookableStaffIds ? new Set(catalog.bookableStaffIds) : null;
  return catalog.staff
    .filter((m) => (bookable ? bookable.has(m.id) : true) && staffCanDo(m, services, department))
    .sort((a, b) => a.sort - b.sort);
}

/** Can `candidate` be added to the current selection (UI hint, same rules as resolveSelection)? */
export function canAddService(current: Service[], candidate: Service): boolean {
  if (candidate.requiresConsultation || !candidate.active) return false;
  if (current.length === 0) return true;
  if (current.some((s) => s.id === candidate.id)) return false;
  if (current.length >= BOOKING_RULES.maxServices) return false;
  return candidate.combinable && current.every((s) => s.combinable && s.department === candidate.department);
}

export function resolveSelection(
  catalog: SelectionCatalog,
  serviceIds: string[],
  staffId: string | "any" = "any",
): SelectionResult {
  if (serviceIds.length === 0) return { ok: false, error: "empty" };
  if (serviceIds.length > BOOKING_RULES.maxServices) return { ok: false, error: "too_many" };
  if (new Set(serviceIds).size !== serviceIds.length) return { ok: false, error: "duplicate" };

  const services: Service[] = [];
  for (const id of serviceIds) {
    const s = catalog.services.find((x) => x.id === id);
    if (!s) return { ok: false, error: "unknown_service" };
    if (!s.active) return { ok: false, error: "inactive_service" };
    if (s.requiresConsultation) return { ok: false, error: "consultation_only" };
    services.push(s);
  }
  const department = services[0].department;
  if (services.some((s) => s.department !== department)) return { ok: false, error: "mixed_departments" };
  if (services.length > 1 && services.some((s) => !s.combinable)) return { ok: false, error: "not_combinable" };

  const qualified = qualifiedStaff(catalog, services, department);
  let staff = qualified;
  const anyStaff = staffId === "any";
  if (!anyStaff) {
    staff = qualified.filter((m) => m.id === staffId);
    if (staff.length === 0) return { ok: false, error: "staff_not_qualified" };
  }
  if (staff.length === 0) return { ok: false, error: "no_staff" };

  const durationMin = services.reduce((sum, s) => sum + s.durationMin, 0);
  const bufferMin = Math.max(0, ...services.map((s) => s.bufferMin));
  const priceRsd = services.some((s) => s.priceRsd == null) ? null : services.reduce((sum, s) => sum + (s.priceRsd ?? 0), 0);
  const priceFrom = services.some((s) => s.priceFrom);

  return { ok: true, value: { services, department, durationMin, bufferMin, priceRsd, priceFrom, staff, anyStaff } };
}

/** Department helpers for the UI. */
export function bookableServices(catalog: Pick<Catalog, "services">, department: DepartmentId): Service[] {
  return catalog.services.filter((s) => s.active && s.department === department).sort((a, b) => a.sort - b.sort);
}
