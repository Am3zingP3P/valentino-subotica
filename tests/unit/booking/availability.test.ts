import { describe, expect, it } from "vitest";
import type { WorkingHours } from "@/lib/types";
import { computeAvailability, freeStaffAt, nearestSlots, pickBalancedStaff, type AvailabilityInput } from "@/lib/booking/availability";
import { localToUtc } from "@/lib/booking/time";

const TZ = "Europe/Belgrade";
const SALON = [1, 2, 3, 4, 5].map((day) => ({ day, open: "08:00", close: "19:00" })).concat([{ day: 6, open: "08:00", close: "14:00" }]);

function weekHours(staffId: string, extra: Partial<WorkingHours> = {}): WorkingHours[] {
  return [
    ...[1, 2, 3, 4, 5].map((day) => ({ staffId, day, start: "08:00", end: "19:00", breaks: [{ start: "13:00", end: "13:30" }], ...extra })),
    { staffId, day: 6, start: "08:00", end: "14:00", breaks: [] },
  ];
}

// Monday 11 Jan 2027, 06:00 local — far enough before opening that min notice does not bite on Tuesday.
const NOW = new Date("2027-01-11T05:00:00Z");

function input(over: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    now: NOW,
    from: "2027-01-12",
    to: "2027-01-12",
    durationMin: 30,
    bufferMin: 5,
    staffIds: ["a"],
    workingHours: weekHours("a"),
    salonHours: SALON,
    closures: [],
    timeOff: [],
    busy: [],
    rules: { timeZone: TZ, minNoticeMin: 120, horizonDays: 60, slotStepMin: 15 },
    ...over,
  };
}

const times = (inp: AvailabilityInput, date = inp.from) =>
  computeAvailability(inp).find((d) => d.date === date)!.slots.map((s) => s.time);

const at = (date: string, hm: string) => localToUtc(date, Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)), TZ)!;

describe("availability engine", () => {
  it("generates 15-minute slots inside working hours and skips the break", () => {
    const t = times(input());
    expect(t[0]).toBe("08:00");
    expect(t.at(-1)).toBe("18:30");
    expect(t).toContain("12:30"); // ends exactly when the break starts
    expect(t).not.toContain("12:45");
    expect(t).not.toContain("13:00");
    expect(t).not.toContain("13:15");
    expect(t).toContain("13:30");
    expect(t).toHaveLength(40);
  });

  it("returns slot instants in UTC", () => {
    const [day] = computeAvailability(input());
    expect(day.slots[0].start).toBe("2027-01-12T07:00:00.000Z");
  });

  it("honours salon opening hours: Sunday closed, Saturday short day", () => {
    expect(times(input({ from: "2027-01-17", to: "2027-01-17" }))).toHaveLength(0);
    const sat = times(input({ from: "2027-01-16", to: "2027-01-16" }));
    expect(sat[0]).toBe("08:00");
    expect(sat.at(-1)).toBe("13:30");
  });

  it("intersects staff hours with salon hours", () => {
    const hours = weekHours("a", { start: "07:00", end: "20:00", breaks: [] });
    const t = times(input({ workingHours: hours }));
    expect(t[0]).toBe("08:00");
    expect(t.at(-1)).toBe("18:30");
  });

  it("enforces the minimum notice (2 h)", () => {
    const now = at("2027-01-12", "09:05");
    const t = times(input({ now }));
    expect(t[0]).toBe("11:15");
  });

  it("enforces the booking horizon (60 days) and ignores past days", () => {
    const days = computeAvailability(input({ from: "2027-01-01", to: "2027-03-31" }));
    const withSlots = days.filter((d) => d.slots.length).map((d) => d.date);
    expect(withSlots[0]).toBe("2027-01-11"); // today: afternoon slots are still bookable
    expect(withSlots.at(-1)! <= "2027-03-12").toBe(true); // 11 Jan + 60 days
    expect(days.find((d) => d.date === "2027-03-13")!.slots).toHaveLength(0);
    expect(days.find((d) => d.date === "2027-01-05")!.slots).toHaveLength(0);
  });

  it("blocks existing appointments including both buffers", () => {
    const busy = [{ staffId: "a", start: at("2027-01-12", "10:00"), end: at("2027-01-12", "10:35") }]; // 30 min + 5 min buffer
    const t = times(input({ busy }));
    expect(t).toContain("09:15"); // 09:15–09:45 (+5) ends before 10:00
    expect(t).not.toContain("09:30"); // its own buffer would run into 10:00
    expect(t).not.toContain("10:00");
    expect(t).not.toContain("10:30"); // still inside the other appointment's buffer
    expect(t).toContain("10:45");
  });

  it("blocks time off", () => {
    const timeOff = [{ staffId: "a", start: at("2027-01-12", "14:00"), end: at("2027-01-12", "16:00") }];
    const t = times(input({ timeOff }));
    expect(t).toContain("13:30");
    expect(t).not.toContain("13:45");
    expect(t).not.toContain("15:45");
    expect(t).toContain("16:00");
  });

  it("applies salon closures and special hours", () => {
    expect(times(input({ closures: [{ date: "2027-01-12", closed: true }] }))).toHaveLength(0);
    const special = times(input({ closures: [{ date: "2027-01-12", closed: false, open: "10:00", close: "12:00" }] }));
    expect(special[0]).toBe("10:00");
    expect(special.at(-1)).toBe("11:30");
  });

  it("fits long multi-service appointments before closing", () => {
    const t = times(input({ durationMin: 90, bufferMin: 10 }));
    expect(t.at(-1)).toBe("17:30");
    expect(t).not.toContain("12:00"); // 12:00–13:30 would cross the break
    expect(t).toContain("11:30");
  });

  it("first available: unions staff and lists who is free", () => {
    const busy = [{ staffId: "a", start: at("2027-01-12", "10:00"), end: at("2027-01-12", "10:35") }];
    const inp = input({ staffIds: ["a", "b"], workingHours: [...weekHours("a"), ...weekHours("b")], busy });
    const [day] = computeAvailability(inp);
    expect(day.slots.find((s) => s.time === "10:00")!.staffIds).toEqual(["b"]);
    expect(day.slots.find((s) => s.time === "11:00")!.staffIds).toEqual(["a", "b"]);
    expect(freeStaffAt(inp, "2027-01-12", "10:00")!.staffIds).toEqual(["b"]);
    expect(freeStaffAt(inp, "2027-01-12", "10:05")).toBeNull(); // off-grid
  });

  it("balances 'first available' by booked minutes that day", () => {
    const busy = [{ staffId: "a", start: at("2027-01-12", "08:00"), end: at("2027-01-12", "09:00") }];
    expect(pickBalancedStaff(["a", "b"], busy, "2027-01-12", TZ)).toBe("b");
    expect(pickBalancedStaff(["a", "b"], [], "2027-01-12", TZ)).toBe("a");
  });

  it("suggests the nearest alternatives", () => {
    const days = computeAvailability(input());
    const alt = nearestSlots(days, at("2027-01-12", "10:05"), 3);
    expect(alt.map((a) => a.time)).toEqual(["09:45", "10:00", "10:15"]);
  });
});

describe("availability across DST transitions", () => {
  it("keeps 08:00 local on the Monday after spring-forward (UTC shifts by one hour)", () => {
    const inp = input({ now: new Date("2027-03-20T05:00:00Z"), from: "2027-03-26", to: "2027-03-29" });
    const days = computeAvailability(inp);
    const fri = days.find((d) => d.date === "2027-03-26")!;
    const mon = days.find((d) => d.date === "2027-03-29")!;
    expect(fri.slots[0].start).toBe("2027-03-26T07:00:00.000Z");
    expect(mon.slots[0].start).toBe("2027-03-29T06:00:00.000Z");
    expect(fri.slots.length).toBe(40);
    expect(mon.slots.length).toBe(40);
    expect(days.find((d) => d.date === "2027-03-28")!.slots).toHaveLength(0); // Sunday, closed
  });

  it("keeps 08:00 local on the Monday after fall-back", () => {
    const inp = input({ now: new Date("2027-10-25T05:00:00Z"), from: "2027-10-29", to: "2027-11-01" });
    const days = computeAvailability(inp);
    expect(days.find((d) => d.date === "2027-10-29")!.slots[0].start).toBe("2027-10-29T06:00:00.000Z");
    expect(days.find((d) => d.date === "2027-11-01")!.slots[0].start).toBe("2027-11-01T07:00:00.000Z");
    expect(days.find((d) => d.date === "2027-11-01")!.slots.length).toBe(40);
  });

  const night = (day: number) => [{ day, open: "00:00", close: "06:00" }];
  const nightHours = (day: number): WorkingHours[] => [{ staffId: "a", day, start: "00:00", end: "06:00", breaks: [] }];

  it("spring-forward night: no phantom slots in the missing hour, no duplicates", () => {
    const inp = input({
      now: new Date("2027-03-20T00:00:00Z"),
      from: "2027-03-28",
      to: "2027-03-28",
      durationMin: 15,
      bufferMin: 0,
      salonHours: night(7),
      workingHours: nightHours(7),
    });
    const [day] = computeAvailability(inp);
    const t = day.slots.map((s) => s.time);
    expect(t.some((x) => x.startsWith("02:"))).toBe(false);
    expect(t).toHaveLength(24 - 4); // 6 h × 4 slots minus the 4 missing quarter-hours
    const starts = day.slots.map((s) => s.start);
    expect(new Set(starts).size).toBe(starts.length);
    expect([...starts].sort()).toEqual(starts);
    expect(day.slots.find((s) => s.time === "03:00")!.start).toBe("2027-03-28T01:00:00.000Z");
  });

  it("fall-back night: the repeated hour yields each wall time exactly once", () => {
    const inp = input({
      now: new Date("2027-10-20T00:00:00Z"),
      from: "2027-10-31",
      to: "2027-10-31",
      durationMin: 15,
      bufferMin: 0,
      salonHours: night(7),
      workingHours: nightHours(7),
    });
    const [day] = computeAvailability(inp);
    const t = day.slots.map((s) => s.time);
    expect(t).toHaveLength(24);
    expect(new Set(t).size).toBe(24);
    expect(day.slots.find((s) => s.time === "02:30")!.start).toBe("2027-10-31T00:30:00.000Z");
    expect(day.slots.find((s) => s.time === "03:00")!.start).toBe("2027-10-31T02:00:00.000Z");
  });
});
