/** Shared domain types. Both the marketing site and the booking engine use these. */
import type { Locale } from "@/i18n/routing";

export type L10n = Record<Locale, string>;
export type DepartmentId = "men" | "women";

export interface Department {
  id: DepartmentId;
  name: L10n;
  tagline: L10n;
}

export interface ServiceCategory {
  id: string;
  department: DepartmentId;
  name: L10n;
  sort: number;
}

export interface Service {
  id: string; // stable slug, e.g. "men-haircut"
  department: DepartmentId;
  categoryId: string;
  name: L10n;
  description: L10n;
  durationMin: number; // chair time
  bufferMin: number; // cleanup after, not shown to clients
  priceRsd: number | null; // null = "on consultation"
  priceFrom: boolean; // true → show "from"
  requiresConsultation: boolean; // true → not bookable online, show call/consult CTA
  combinable: boolean; // may be combined with other combinable services of the same department
  active: boolean;
  sort: number;
  isSample: boolean;
}

export interface StaffMember {
  id: string;
  slug: string;
  displayName: L10n; // usually the same in all languages
  role: L10n;
  department: DepartmentId | "both";
  bio: L10n;
  serviceIds: string[];
  photo: string | null; // public path or null until the shoot
  active: boolean;
  sort: number;
  isSample: boolean;
}

/** Weekly working pattern for one staff member; ISO weekday 1..7, local "HH:mm" in Europe/Belgrade. */
export interface WorkingHours {
  staffId: string;
  day: number;
  start: string;
  end: string;
  breaks: { start: string; end: string }[];
}

export interface Catalog {
  departments: Department[];
  categories: ServiceCategory[];
  services: Service[];
  staff: StaffMember[];
  source: "database" | "seed";
}
