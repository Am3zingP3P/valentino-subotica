/**
 * Integration tests against a real Postgres engine (PGlite, in-memory) with the real schema,
 * including the btree_gist exclusion constraint.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createTestDb } from "@/lib/db/core";
import { pgErrorCode, sql, type Db } from "@/lib/db/sql";
import { cancelByToken, createBooking, getAvailability, getBookingByToken, rescheduleByToken } from "@/lib/booking/service";
import { localToUtc } from "@/lib/booking/time";

let db: Db;
const NOW = new Date("2027-01-11T05:00:00Z"); // Monday 06:00 local
const ctx = (ip = "203.0.113.1", now = NOW) => ({ ip, now });
const at = (date: string, hm: string) => localToUtc(date, Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)), "Europe/Belgrade")!;

let phoneSeq = 0;
function input(over: Record<string, unknown> = {}) {
  phoneSeq += 1;
  return {
    serviceIds: ["men-haircut"],
    staffId: "sample-barber-1",
    date: "2027-01-12",
    time: "10:00",
    name: "Test Client",
    phone: `064 555 ${String(1000 + phoneSeq).padStart(4, "0")}`,
    email: "client@example.com",
    note: "",
    marketingConsent: false,
    locale: "hu",
    idempotencyKey: randomUUID(),
    website: "",
    ...over,
  };
}

beforeAll(async () => {
  db = await createTestDb();
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.query(sql`delete from appointment_services`);
  await db.query(sql`delete from appointments`);
  await db.query(sql`delete from customers`);
  await db.query(sql`delete from rate_limits`);
  await db.query(sql`delete from time_off`);
  await db.query(sql`delete from salon_closures`);
});

describe("schema", () => {
  it("is migrated and seeded with the sample catalog", async () => {
    const [counts] = await db.query<{ services: number; staff: number; hours: number }>(sql`
      select (select count(*)::int from services) as services, (select count(*)::int from staff) as staff,
             (select count(*)::int from working_hours) as hours`);
    expect(counts).toEqual({ services: 12, staff: 4, hours: 24 });
  });

  it("the exclusion constraint makes overlapping active appointments impossible", async () => {
    const [c] = await db.query<{ id: string }>(sql`insert into customers (name, phone) values ('A', '+381641112222') returning id`);
    const insert = (start: string, end: string, status = "booked") =>
      db.query(sql`
        insert into appointments (staff_id, customer_id, department_id, starts_at, ends_at, blocked_until, status, customer_name)
        values ('sample-barber-1', ${c.id}, 'men', ${new Date(start)}, ${new Date(end)}, ${new Date(end)}, ${status}, 'A')`);
    await insert("2027-01-12T09:00:00Z", "2027-01-12T09:30:00Z");
    const err = await insert("2027-01-12T09:15:00Z", "2027-01-12T09:45:00Z").catch((e) => e);
    expect(pgErrorCode(err)).toBe("23P01");
    await insert("2027-01-12T09:30:00Z", "2027-01-12T10:00:00Z"); // adjacent is fine ([) ranges)
    await insert("2027-01-12T09:15:00Z", "2027-01-12T09:45:00Z", "cancelled"); // cancelled rows do not block
  });
});

describe("createBooking", () => {
  it("stores a booking and returns a manage token (only its hash is stored)", async () => {
    const res = await createBooking(db, input(), ctx());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.booking.date).toBe("2027-01-12");
    expect(res.booking.time).toBe("10:00");
    expect(res.booking.endTime).toBe("10:30");
    expect(res.booking.startsAt).toBe("2027-01-12T09:00:00.000Z");
    expect(res.manageToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const rows = await db.query<{ manage_token_hash: string; customer_email: string; blocked_until: Date }>(
      sql`select manage_token_hash, customer_email, blocked_until from appointments`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].manage_token_hash).not.toContain(res.manageToken);
    expect(rows[0].manage_token_hash).toHaveLength(64);
    expect(new Date(rows[0].blocked_until).toISOString()).toBe("2027-01-12T09:35:00.000Z"); // + 5 min buffer
    const [{ phone }] = await db.query<{ phone: string }>(sql`select phone from customers`);
    expect(phone).toMatch(/^\+38164555\d{4}$/);
  });

  it("two simultaneous requests for the same stylist and slot → exactly one succeeds", async () => {
    const [a, b] = await Promise.all([createBooking(db, input(), ctx("198.51.100.1")), createBooking(db, input(), ctx("198.51.100.2"))]);
    const results = [a, b];
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const loser = results.find((r) => !r.ok)!;
    expect(loser.ok === false && loser.code).toBe("slot_taken");
    if (!loser.ok && loser.code === "slot_taken") {
      expect(loser.alternatives.length).toBeGreaterThan(0);
      expect(loser.alternatives.some((s) => s.date === "2027-01-12" && s.time === "10:00")).toBe(false);
    }
    const [{ n }] = await db.query<{ n: number }>(sql`select count(*)::int as n from appointments`);
    expect(n).toBe(1);
  });

  it("'first available' spreads simultaneous requests over free stylists, then reports the slot taken", async () => {
    const reqs = [1, 2, 3].map((i) => createBooking(db, input({ staffId: "any" }), ctx(`198.51.100.${10 + i}`)));
    const results = await Promise.all(reqs);
    const ok = results.filter((r) => r.ok);
    expect(ok).toHaveLength(2);
    const staff = ok.map((r) => (r.ok ? r.booking.staff.id : "")).sort();
    expect(staff).toEqual(["sample-barber-1", "sample-barber-2"]);
    expect(results.filter((r) => !r.ok && r.code === "slot_taken")).toHaveLength(1);
  });

  it("duplicate submit with the same idempotency key → one booking, same token", async () => {
    const body = input();
    const first = await createBooking(db, body, ctx());
    const second = await createBooking(db, body, ctx());
    const [third, fourth] = await Promise.all([createBooking(db, body, ctx()), createBooking(db, body, ctx())]);
    expect(first.ok && second.ok && third.ok && fourth.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(second.duplicate).toBe(true);
      expect(second.manageToken).toBe(first.manageToken);
    }
    const [{ n }] = await db.query<{ n: number }>(sql`select count(*)::int as n from appointments`);
    expect(n).toBe(1);
  });

  it("double tap: two simultaneous first requests with the same idempotency key → both succeed, one booking", async () => {
    for (const staffId of ["sample-barber-1", "any"]) {
      await db.query(sql`delete from appointment_services`);
      await db.query(sql`delete from appointments`);
      const body = input({ staffId });
      const [a, b] = await Promise.all([createBooking(db, body, ctx()), createBooking(db, body, ctx())]);
      expect(a.ok && b.ok).toBe(true);
      if (a.ok && b.ok) expect(a.manageToken).toBe(b.manageToken);
      const [{ n }] = await db.query<{ n: number }>(sql`select count(*)::int as n from appointments`);
      expect(n).toBe(1);
    }
  });

  it("respects the cleanup buffer between appointments", async () => {
    expect((await createBooking(db, input(), ctx())).ok).toBe(true);
    const next = await createBooking(db, input({ time: "10:30" }), ctx());
    expect(next.ok === false && next.code).toBe("slot_taken");
    expect((await createBooking(db, input({ time: "10:45" }), ctx())).ok).toBe(true);
  });

  it("rejects invalid phone numbers and missing fields with field codes", async () => {
    const bad = await createBooking(db, input({ phone: "12345" }), ctx());
    expect(bad).toEqual({ ok: false, code: "validation", fieldErrors: { phone: "invalid_phone" } });
    const missing = await createBooking(db, input({ name: "", phone: "", date: undefined, email: "nope@" }), ctx());
    expect(missing.ok).toBe(false);
    if (!missing.ok && missing.code === "validation") {
      expect(missing.fieldErrors).toMatchObject({ name: "required", phone: "required", date: "required", email: "invalid_email" });
    }
    const long = await createBooking(db, input({ note: "x".repeat(501) }), ctx());
    expect(!long.ok && long.code === "validation" && long.fieldErrors.note).toBe("too_long");
  });

  it("rejects bots (honeypot), consultation-only services and unqualified stylists", async () => {
    expect(await createBooking(db, input({ website: "http://spam" }), ctx())).toEqual({ ok: false, code: "rejected" });
    const consult = await createBooking(db, input({ serviceIds: ["women-colour-correction"], staffId: "any" }), ctx());
    expect(consult).toEqual({ ok: false, code: "unavailable_selection", reason: "consultation_only" });
    const wrong = await createBooking(db, input({ serviceIds: ["women-updo"], staffId: "sample-stylist-2" }), ctx());
    expect(wrong).toEqual({ ok: false, code: "unavailable_selection", reason: "staff_not_qualified" });
  });

  it("refuses slots outside availability (min notice, closed day, closure, time off)", async () => {
    const soon = await createBooking(db, input({ date: "2027-01-11", time: "07:00" }), ctx());
    expect(!soon.ok && soon.code).toBe("slot_taken");
    const sunday = await createBooking(db, input({ date: "2027-01-17", time: "10:00" }), ctx());
    expect(!sunday.ok && sunday.code).toBe("slot_taken");
    await db.query(sql`insert into salon_closures (date, closed) values ('2027-01-13', true)`);
    const closed = await createBooking(db, input({ date: "2027-01-13" }), ctx());
    expect(!closed.ok && closed.code).toBe("slot_taken");
    await db.query(sql`insert into time_off (staff_id, starts_at, ends_at) values ('sample-barber-1', ${at("2027-01-14", "09:00")}, ${at("2027-01-14", "12:00")})`);
    const off = await createBooking(db, input({ date: "2027-01-14" }), ctx());
    expect(!off.ok && off.code).toBe("slot_taken");
    const anyOff = await createBooking(db, input({ date: "2027-01-14", staffId: "any" }), ctx());
    expect(anyOff.ok && anyOff.booking.staff.id).toBe("sample-barber-2");
  });

  it("returns 'not_connected' without a database (after validating the input)", async () => {
    expect(await createBooking(null, input(), ctx())).toEqual({ ok: false, code: "not_connected" });
    const invalid = await createBooking(null, input({ phone: "x" }), ctx());
    expect(!invalid.ok && invalid.code).toBe("validation");
  });

  it("rate limits per phone number", async () => {
    const phone = "+381 65 999 0000";
    const times = ["08:00", "08:45", "09:30", "10:15", "11:00", "11:45", "14:00"];
    const results = [];
    for (const time of times) results.push(await createBooking(db, input({ phone, time }), ctx()));
    expect(results.slice(0, 6).every((r) => r.ok)).toBe(true);
    expect(results[6]).toEqual({ ok: false, code: "rate_limited" });
  });

  it("rate limits per IP address", async () => {
    const results = [];
    for (let i = 0; i < 11; i++) {
      const time = `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`;
      results.push(await createBooking(db, input({ time, staffId: i % 2 ? "sample-barber-2" : "sample-barber-1" }), ctx("192.0.2.77")));
    }
    expect(results.slice(0, 10).every((r) => r.ok)).toBe(true);
    expect(results[10]).toEqual({ ok: false, code: "rate_limited" });
  });
});

describe("manage by token", () => {
  it("loads, reschedules and cancels a booking; the old slot is released", async () => {
    const created = await createBooking(db, input(), ctx());
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const token = created.manageToken;

    const loaded = await getBookingByToken(db, token, NOW);
    expect(loaded?.time).toBe("10:00");
    expect(loaded?.canChange).toBe(true);
    expect(await getBookingByToken(db, "x".repeat(43), NOW)).toBeNull();

    const before = await getAvailability(db, { serviceIds: ["men-haircut"], staffId: "sample-barber-1", from: "2027-01-12", to: "2027-01-12" }, NOW);
    expect(before.ok && before.days[0].times.includes("10:00")).toBe(false);

    // Reschedule availability includes the booking's own current slot (it is excluded from "busy").
    const own = await getAvailability(db, { serviceIds: [], staffId: "any", from: "2027-01-12", to: "2027-01-12", token }, NOW);
    expect(own.ok && own.days[0].times.includes("10:00")).toBe(true);

    const moved = await rescheduleByToken(db, token, { date: "2027-01-12", time: "15:00" }, ctx());
    expect(moved.ok && moved.booking.time).toBe("15:00");
    expect(moved.ok && moved.booking.staff.id).toBe("sample-barber-1");

    const after = await getAvailability(db, { serviceIds: ["men-haircut"], staffId: "sample-barber-1", from: "2027-01-12", to: "2027-01-12" }, NOW);
    expect(after.ok && after.days[0].times.includes("10:00")).toBe(true);
    expect(after.ok && after.days[0].times.includes("15:00")).toBe(false);

    const cancelled = await cancelByToken(db, token, ctx());
    expect(cancelled.ok && cancelled.booking.status).toBe("cancelled");
    const again = await cancelByToken(db, token, ctx());
    expect(again).toMatchObject({ ok: false, code: "not_active" });
    const reschedAfterCancel = await rescheduleByToken(db, token, { date: "2027-01-12", time: "16:00" }, ctx());
    expect(reschedAfterCancel).toMatchObject({ ok: false, code: "not_active" });
  });

  it("enforces the 12-hour cancellation window", async () => {
    const created = await createBooking(db, input({ time: "10:00" }), ctx()); // starts 2027-01-12T09:00Z
    if (!created.ok) throw new Error("setup failed");
    const thirteenHoursBefore = new Date("2027-01-11T20:00:00Z");
    const tenHoursBefore = new Date("2027-01-11T23:00:00Z");
    expect((await getBookingByToken(db, created.manageToken, tenHoursBefore))?.canChange).toBe(false);
    expect(await cancelByToken(db, created.manageToken, ctx("192.0.2.5", tenHoursBefore))).toMatchObject({ ok: false, code: "too_late" });
    expect(await rescheduleByToken(db, created.manageToken, { date: "2027-01-13", time: "10:00" }, ctx("192.0.2.5", tenHoursBefore))).toMatchObject({
      ok: false,
      code: "too_late",
    });
    const ok = await cancelByToken(db, created.manageToken, ctx("192.0.2.5", thirteenHoursBefore));
    expect(ok.ok).toBe(true);
  });

  it("reschedule into an occupied slot is refused with alternatives", async () => {
    const a = await createBooking(db, input({ time: "10:00" }), ctx());
    const b = await createBooking(db, input({ time: "11:00" }), ctx());
    if (!a.ok || !b.ok) throw new Error("setup failed");
    const res = await rescheduleByToken(db, b.manageToken, { date: "2027-01-12", time: "10:00" }, ctx());
    expect(res.ok === false && res.code).toBe("slot_taken");
  });
});

describe("availability API core", () => {
  it("clamps to the horizon and returns only days with free times", async () => {
    const res = await getAvailability(db, { serviceIds: ["men-haircut"], staffId: "any", from: "2027-01-10", to: "2027-01-17" }, NOW);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.firstDate).toBe("2027-01-11");
    expect(res.lastDate).toBe("2027-03-12");
    expect(res.days.map((d) => d.date)).toEqual(["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15", "2027-01-16"]);
    expect(await getAvailability(db, { serviceIds: ["men-haircut"], staffId: "any", from: "2027-01-10", to: "2027-04-17" }, NOW)).toEqual({
      ok: false,
      error: "invalid_request",
    });
  });

  it("works without a database from the sample schedule", async () => {
    const res = await getAvailability(null, { serviceIds: ["women-updo"], staffId: "any", from: "2027-01-12", to: "2027-01-12" }, NOW);
    expect(res.ok && res.days[0].times[0]).toBe("08:00");
  });
});
