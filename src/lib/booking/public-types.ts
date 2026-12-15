/** Types shared between the booking server code and the client UI (no server imports here). */
import type { Locale } from "@/i18n/routing";
import type { DepartmentId, L10n } from "@/lib/types";
import type { AppointmentStatus } from "./config";
import type { SelectionError } from "./selection";

export interface PublicBookingService {
  id: string | null;
  name: L10n;
  durationMin: number;
  priceRsd: number | null;
  priceFrom: boolean;
}

/** What a customer may see about THEIR OWN booking (never other customers' data). */
export interface PublicBooking {
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  /** Local (Europe/Belgrade) date and times. */
  date: string;
  time: string;
  endTime: string;
  durationMin: number;
  department: DepartmentId;
  staff: { id: string; name: L10n };
  anyStaff: boolean;
  services: PublicBookingService[];
  totalPriceRsd: number | null;
  priceFrom: boolean;
  customerName: string;
  locale: Locale;
  /** Online cancel/reschedule still allowed. */
  canChange: boolean;
  changeDeadline: string;
}

export type FieldErrorCode = "required" | "invalid" | "invalid_phone" | "invalid_email" | "too_long" | "too_short";
export type BookingField = "serviceIds" | "staffId" | "date" | "time" | "name" | "phone" | "email" | "note" | "marketingConsent" | "locale" | "idempotencyKey";

export interface SlotSuggestion {
  date: string;
  time: string;
  start: string;
}

export type CreateBookingResult =
  | { ok: true; booking: PublicBooking; manageToken: string; duplicate?: boolean }
  | { ok: false; code: "validation"; fieldErrors: Partial<Record<BookingField, FieldErrorCode>> }
  | { ok: false; code: "slot_taken"; alternatives: SlotSuggestion[] }
  | { ok: false; code: "unavailable_selection"; reason: SelectionError }
  | { ok: false; code: "rate_limited" | "not_connected" | "rejected" | "error" };

export type ManageResult =
  | { ok: true; booking: PublicBooking }
  | { ok: false; code: "not_found" | "too_late" | "not_active" | "rate_limited" | "not_connected" | "error" | "not_reschedulable" }
  | { ok: false; code: "slot_taken"; alternatives: SlotSuggestion[] }
  | { ok: false; code: "validation" };

export interface AvailabilityDay {
  date: string;
  times: string[];
}

export interface AvailabilityResponse {
  ok: true;
  connected: boolean;
  from: string;
  to: string;
  /** First and last bookable local dates (for disabling calendar navigation). */
  firstDate: string;
  lastDate: string;
  days: AvailabilityDay[];
}

export interface AvailabilityError {
  ok: false;
  error: "invalid_request" | "rate_limited" | "unavailable_selection" | "not_found" | "error";
}
