/**
 * Pure availability engine (no I/O) — the single source of truth for "which start times are free".
 * Used by the public availability API (as a hint for the UI) AND re-run inside the booking transaction.
 *
 * Slots are generated per LOCAL day in Europe/Belgrade wall time on a fixed grid (default 15 min from
 * local midnight) and converted to UTC one by one, so DST changes never shift or duplicate slots.
 *
 * A start time t is free for a staff member when:
 *  - the date is within [today, today + horizon] and the salon is open (special hours / closures override
 *    the weekly opening hours),
 *  - [t, t + duration) lies inside the staff member's working hours ∩ the salon's hours for that day,
 *  - [t, t + duration) does not touch a break or time off,
 *  - t ≥ now + minimum notice,
 *  - [t, t + duration + buffer) does not overlap any active appointment's [start, blocked_until).
 */
import type { WorkingHours } from "@/lib/types";
import { BOOKING_RULES } from "./config";
import { addDays, formatHm, isoWeekday, localToUtc, overlaps, parseHm, todayLocal, utcToLocal, type LocalDate } from "./time";

export interface Closure {
  date: LocalDate;
  closed: boolean;
  open?: string | null;
  close?: string | null;
}

export interface StaffRange {
  staffId: string;
  start: Date;
  end: Date;
}

export interface SalonHours {
  day: number;
  open: string;
  close: string;
}

export interface AvailabilityRules {
  timeZone: string;
  minNoticeMin: number;
  horizonDays: number;
  slotStepMin: number;
}

export interface AvailabilityInput {
  now: Date;
  from: LocalDate;
  to: LocalDate;
  durationMin: number;
  bufferMin: number;
  /** Candidate staff, in preference order. */
  staffIds: string[];
  workingHours: WorkingHours[];
  salonHours: readonly SalonHours[];
  closures: Closure[];
  timeOff: StaffRange[];
  /** Active appointments as [starts_at, blocked_until). */
  busy: StaffRange[];
  rules?: Partial<AvailabilityRules>;
}

export interface Slot {
  /** Local wall time "HH:mm". */
  time: string;
  /** UTC instant, ISO string. */
  start: string;
  /** Staff members free at this time (preference order). */
  staffIds: string[];
}

export interface DayAvailability {
  date: LocalDate;
  slots: Slot[];
}

export function resolveRules(rules?: Partial<AvailabilityRules>): AvailabilityRules {
  return {
    timeZone: rules?.timeZone ?? BOOKING_RULES.timeZone,
    minNoticeMin: rules?.minNoticeMin ?? BOOKING_RULES.minNoticeMin,
    horizonDays: rules?.horizonDays ?? BOOKING_RULES.horizonDays,
    slotStepMin: rules?.slotStepMin ?? BOOKING_RULES.slotStepMin,
  };
}

/** Salon opening window for a local date in minutes, or null when closed. */
export function salonWindow(
  date: LocalDate,
  salonHours: readonly SalonHours[],
  closures: Closure[],
): { open: number; close: number } | null {
  const special = closures.find((c) => c.date === date);
  if (special) {
    if (special.closed || !special.open || !special.close) return null;
    return { open: parseHm(special.open), close: parseHm(special.close) };
  }
  const day = isoWeekday(date);
  const regular = salonHours.find((h) => h.day === day);
  return regular ? { open: parseHm(regular.open), close: parseHm(regular.close) } : null;
}

/** Last bookable local date. */
export function horizonEnd(now: Date, rules: AvailabilityRules): LocalDate {
  return addDays(todayLocal(now, rules.timeZone), rules.horizonDays);
}

function groupByStaff(ranges: StaffRange[]): Map<string, { start: number; end: number }[]> {
  const map = new Map<string, { start: number; end: number }[]>();
  for (const r of ranges) {
    const list = map.get(r.staffId) ?? [];
    list.push({ start: r.start.getTime(), end: r.end.getTime() });
    map.set(r.staffId, list);
  }
  return map;
}

export function computeAvailability(input: AvailabilityInput): DayAvailability[] {
  const rules = resolveRules(input.rules);
  const tz = rules.timeZone;
  const step = Math.max(5, rules.slotStepMin);
  const duration = input.durationMin;
  const buffer = input.bufferMin;
  const today = todayLocal(input.now, tz);
  const lastDate = horizonEnd(input.now, rules);
  const earliest = input.now.getTime() + rules.minNoticeMin * 60_000;

  const hours = new Map<string, Map<number, WorkingHours>>();
  for (const wh of input.workingHours) {
    const byDay = hours.get(wh.staffId) ?? new Map<number, WorkingHours>();
    byDay.set(wh.day, wh);
    hours.set(wh.staffId, byDay);
  }
  const timeOff = groupByStaff(input.timeOff);
  const busy = groupByStaff(input.busy);

  const days: DayAvailability[] = [];
  if (duration <= 0 || input.from > input.to) return days;

  for (let date = input.from; date <= input.to; date = addDays(date, 1)) {
    const day: DayAvailability = { date, slots: [] };
    days.push(day);
    if (date < today || date > lastDate) continue;
    const win = salonWindow(date, input.salonHours, input.closures);
    if (!win) continue;
    const weekday = isoWeekday(date);
    const byMinute = new Map<number, Slot>();

    input.staffIds.forEach((staffId) => {
      const wh = hours.get(staffId)?.get(weekday);
      if (!wh) return;
      const ws = Math.max(parseHm(wh.start), win.open);
      const we = Math.min(parseHm(wh.end), win.close);
      if (we - ws < duration) return;
      const breaks = (wh.breaks ?? []).map((b) => [parseHm(b.start), parseHm(b.end)] as const);
      const offs = timeOff.get(staffId) ?? [];
      const taken = busy.get(staffId) ?? [];

      for (let t = Math.ceil(ws / step) * step; t + duration <= we; t += step) {
        if (breaks.some(([bs, be]) => overlaps(t, t + duration, bs, be))) continue;
        const startAt = localToUtc(date, t, tz);
        if (!startAt) continue; // wall time does not exist (DST gap)
        const s = startAt.getTime();
        if (s < earliest) continue;
        const e = s + duration * 60_000;
        const blocked = e + buffer * 60_000;
        if (offs.some((o) => overlaps(s, e, o.start, o.end))) continue;
        if (taken.some((b) => overlaps(s, blocked, b.start, b.end))) continue;
        const existing = byMinute.get(t);
        if (existing) existing.staffIds.push(staffId);
        else byMinute.set(t, { time: formatHm(t), start: startAt.toISOString(), staffIds: [staffId] });
      }
    });

    day.slots = [...byMinute.entries()].sort((a, b) => a[0] - b[0]).map(([, slot]) => slot);
  }
  return days;
}

/** Free staff for one exact local date + time ("HH:mm"); empty when the slot is not bookable. */
export function freeStaffAt(input: Omit<AvailabilityInput, "from" | "to">, date: LocalDate, time: string): Slot | null {
  const [day] = computeAvailability({ ...input, from: date, to: date });
  return day?.slots.find((s) => s.time === time) ?? null;
}

/**
 * "First available stylist": among the free staff, choose the one with the fewest booked minutes on
 * that local day (keeps the chairs balanced); ties go to display order.
 */
export function pickBalancedStaff(freeStaffIds: string[], busy: StaffRange[], date: LocalDate, timeZone: string): string {
  if (freeStaffIds.length <= 1) return freeStaffIds[0];
  const load = new Map<string, number>(freeStaffIds.map((id) => [id, 0]));
  for (const b of busy) {
    if (!load.has(b.staffId)) continue;
    if (utcToLocal(b.start, timeZone).date !== date) continue;
    load.set(b.staffId, (load.get(b.staffId) ?? 0) + (b.end.getTime() - b.start.getTime()) / 60_000);
  }
  return [...freeStaffIds].sort((a, b) => (load.get(a)! - load.get(b)!) || freeStaffIds.indexOf(a) - freeStaffIds.indexOf(b))[0];
}

/** Nearest free slots to a requested instant (for "slot just taken" suggestions). */
export function nearestSlots(days: DayAvailability[], around: Date, limit = 6): { date: LocalDate; time: string; start: string }[] {
  const all = days.flatMap((d) => d.slots.map((s) => ({ date: d.date, time: s.time, start: s.start })));
  const target = around.getTime();
  return all
    .map((s) => ({ ...s, dist: Math.abs(new Date(s.start).getTime() - target) + (new Date(s.start).getTime() < target ? 1 : 0) }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, limit)
    .sort((a, b) => a.start.localeCompare(b.start))
    .map(({ date, time, start }) => ({ date, time, start }));
}
