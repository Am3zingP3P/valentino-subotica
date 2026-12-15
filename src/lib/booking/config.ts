/** Booking rules (defaults from docs/PLAN.md). Numbers can be tuned with env vars without code changes. */
function num(name: string, fallback: number): number {
  const raw = typeof process !== "undefined" ? process.env?.[name] : undefined;
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export const BOOKING_TIME_ZONE = "Europe/Belgrade";

export const BOOKING_RULES = {
  timeZone: BOOKING_TIME_ZONE,
  /** Earliest bookable start = now + minNoticeMin. */
  minNoticeMin: num("BOOKING_MIN_NOTICE_MIN", 120),
  /** Last bookable local date = today + horizonDays. */
  horizonDays: num("BOOKING_HORIZON_DAYS", 60),
  /** Slot grid in minutes (aligned to local midnight). */
  slotStepMin: num("BOOKING_SLOT_STEP_MIN", 15),
  /** Online cancel/reschedule allowed until this many hours before the start. */
  cancelWindowHours: num("BOOKING_CANCEL_WINDOW_HOURS", 12),
  /** Max services in one appointment. */
  maxServices: 4,
  /** Reminder e-mail lead time. */
  reminderHoursBefore: num("REMINDER_HOURS_BEFORE", 24),
} as const;

export type BookingRules = typeof BOOKING_RULES;

/** Statuses that occupy the chair (mirrors the WHERE clause of appointments_no_overlap). */
export const ACTIVE_STATUSES = ["booked", "confirmed", "arrived", "completed"] as const;
export const ALL_STATUSES = ["booked", "confirmed", "arrived", "completed", "cancelled", "no_show"] as const;
export type AppointmentStatus = (typeof ALL_STATUSES)[number];

export function isActiveStatus(status: string): boolean {
  return (ACTIVE_STATUSES as readonly string[]).includes(status);
}
