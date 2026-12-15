/**
 * Wall-time ↔ UTC helpers. Schedules are expressed in local wall time (Europe/Belgrade), instants are
 * stored in UTC. Local calendar dates are plain "YYYY-MM-DD" strings and are stepped with pure calendar
 * arithmetic — never by adding 24 h to an instant — so DST transitions cannot create or lose days/slots.
 */
import { TZDate } from "@date-fns/tz";

export type LocalDate = string; // YYYY-MM-DD

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HM_RE = /^([01]\d|2[0-4]):([0-5]\d)$/;

export function isLocalDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function parseLocalDate(date: LocalDate): { y: number; m: number; d: number } {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Invalid local date: ${date}`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

/** "HH:mm" → minutes after local midnight ("24:00" → 1440). */
export function parseHm(hm: string): number {
  const m = HM_RE.exec(hm);
  if (!m) throw new Error(`Invalid time: ${hm}`);
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  if (minutes > 1440) throw new Error(`Invalid time: ${hm}`);
  return minutes;
}

export function isHm(value: string): boolean {
  if (!HM_RE.test(value)) return false;
  return parseHm(value) <= 1440;
}

export function formatHm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Calendar arithmetic on local dates. */
export function addDays(date: LocalDate, days: number): LocalDate {
  const { y, m, d } = parseLocalDate(date);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDays(a: LocalDate, b: LocalDate): number {
  const pa = parseLocalDate(a);
  const pb = parseLocalDate(b);
  return Math.round((Date.UTC(pa.y, pa.m - 1, pa.d) - Date.UTC(pb.y, pb.m - 1, pb.d)) / 86_400_000);
}

/** ISO weekday 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: LocalDate): number {
  const { y, m, d } = parseLocalDate(date);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function utcToLocal(instant: Date, timeZone: string): { date: LocalDate; minutes: number; weekday: number } {
  const z = new TZDate(instant.getTime(), timeZone);
  const date = `${z.getFullYear()}-${String(z.getMonth() + 1).padStart(2, "0")}-${String(z.getDate()).padStart(2, "0")}`;
  return { date, minutes: z.getHours() * 60 + z.getMinutes(), weekday: isoWeekday(date) };
}

/**
 * Local wall time → UTC instant. Returns null for wall times that do not exist (spring-forward gap).
 * For ambiguous wall times (fall-back) the first occurrence is used.
 */
export function localToUtc(date: LocalDate, minutes: number, timeZone: string): Date | null {
  const { y, m, d } = parseLocalDate(date);
  const z = new TZDate(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, timeZone);
  const instant = new Date(z.getTime());
  if (Number.isNaN(instant.getTime())) return null;
  const back = utcToLocal(instant, timeZone);
  if (back.date !== date || back.minutes !== minutes) return null;
  // Fall-back ambiguity: prefer the earlier instant if one hour earlier maps to the same wall time.
  const earlier = new Date(instant.getTime() - 3_600_000);
  const e = utcToLocal(earlier, timeZone);
  if (e.date === date && e.minutes === minutes) return earlier;
  return instant;
}

export function todayLocal(now: Date, timeZone: string): LocalDate {
  return utcToLocal(now, timeZone).date;
}

/** UTC instant of local midnight at the start of `date` (falls back to scanning forward if midnight is skipped). */
export function startOfLocalDayUtc(date: LocalDate, timeZone: string): Date {
  for (let min = 0; min < 180; min += 15) {
    const t = localToUtc(date, min, timeZone);
    if (t) return new Date(t.getTime() - min * 60_000);
  }
  throw new Error(`Cannot resolve start of day ${date} in ${timeZone}`);
}

/** [start, end) UTC range covering local dates from..to inclusive. */
export function localRangeToUtc(from: LocalDate, to: LocalDate, timeZone: string): { start: Date; end: Date } {
  return { start: startOfLocalDayUtc(from, timeZone), end: startOfLocalDayUtc(addDays(to, 1), timeZone) };
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}
