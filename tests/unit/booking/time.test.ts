import { describe, expect, it } from "vitest";
import { addDays, diffDays, isLocalDate, isoWeekday, localRangeToUtc, localToUtc, todayLocal, utcToLocal } from "@/lib/booking/time";

const TZ = "Europe/Belgrade";

describe("time zone conversion (Europe/Belgrade)", () => {
  it("converts winter wall time (CET, UTC+1) to UTC", () => {
    expect(localToUtc("2027-01-15", 8 * 60, TZ)?.toISOString()).toBe("2027-01-15T07:00:00.000Z");
  });

  it("converts summer wall time (CEST, UTC+2) to UTC", () => {
    expect(localToUtc("2027-07-15", 8 * 60, TZ)?.toISOString()).toBe("2027-07-15T06:00:00.000Z");
  });

  it("round-trips UTC → local", () => {
    const local = utcToLocal(new Date("2027-07-15T16:45:00Z"), TZ);
    expect(local).toEqual({ date: "2027-07-15", minutes: 18 * 60 + 45, weekday: 4 });
  });

  it("maps late-evening UTC to the next local day", () => {
    expect(todayLocal(new Date("2027-01-14T23:30:00Z"), TZ)).toBe("2027-01-15");
  });

  it("returns null for wall times inside the spring-forward gap (28 Mar 2027, 02:00–03:00)", () => {
    expect(localToUtc("2027-03-28", 2 * 60 + 30, TZ)).toBeNull();
    expect(localToUtc("2027-03-28", 1 * 60 + 59, TZ)?.toISOString()).toBe("2027-03-28T00:59:00.000Z");
    expect(localToUtc("2027-03-28", 3 * 60, TZ)?.toISOString()).toBe("2027-03-28T01:00:00.000Z");
  });

  it("uses the first occurrence for ambiguous fall-back wall times (31 Oct 2027, 02:00–03:00)", () => {
    expect(localToUtc("2027-10-31", 2 * 60 + 30, TZ)?.toISOString()).toBe("2027-10-31T00:30:00.000Z");
    expect(localToUtc("2027-10-31", 3 * 60, TZ)?.toISOString()).toBe("2027-10-31T02:00:00.000Z");
  });

  it("local day ranges are 23 h / 25 h long on DST days", () => {
    const spring = localRangeToUtc("2027-03-28", "2027-03-28", TZ);
    const fall = localRangeToUtc("2027-10-31", "2027-10-31", TZ);
    expect((spring.end.getTime() - spring.start.getTime()) / 3_600_000).toBe(23);
    expect((fall.end.getTime() - fall.start.getTime()) / 3_600_000).toBe(25);
  });

  it("calendar arithmetic is independent of DST", () => {
    expect(addDays("2027-03-27", 1)).toBe("2027-03-28");
    expect(addDays("2027-03-28", 1)).toBe("2027-03-29");
    expect(addDays("2027-10-30", 2)).toBe("2027-11-01");
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(diffDays("2027-04-01", "2027-03-01")).toBe(31);
    expect(isoWeekday("2027-03-28")).toBe(7);
    expect(isoWeekday("2027-03-29")).toBe(1);
  });

  it("validates local dates", () => {
    expect(isLocalDate("2027-02-29")).toBe(false);
    expect(isLocalDate("2028-02-29")).toBe(true);
    expect(isLocalDate("2027-1-01")).toBe(false);
  });
});
