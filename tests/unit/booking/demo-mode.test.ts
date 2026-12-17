import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isDemoConfig, resolveDbConfig } from "@/lib/db/config";
import { createPgliteDb, migrate } from "@/lib/db/core";
import { DEMO_ADMIN, DEMO_OWNER_ID, demoClosures, planDemoAppointments, seedDemo } from "@/lib/db/demo-seed";
import { sql, type Db } from "@/lib/db/sql";
import { verifyPassword } from "@/lib/auth/password";
import { getBookingByToken, getAvailability } from "@/lib/booking/service";
import { getServerSecret, manageTokenFor } from "@/lib/booking/security";
import { addDays, todayLocal, utcToLocal } from "@/lib/booking/time";

describe("resolveDbConfig", () => {
  it("a database URL always wins", () => {
    expect(resolveDbConfig({ DATABASE_URL: "postgres://x", BOOKING_DB: "demo" })).toEqual({ kind: "postgres", url: "postgres://x" });
    expect(resolveDbConfig({ POSTGRES_URL: "postgres://y", NODE_ENV: "production" })).toEqual({ kind: "postgres", url: "postgres://y" });
  });
  it("production / Vercel without a URL → demo (was 'none' in v1)", () => {
    expect(resolveDbConfig({ NODE_ENV: "production" }).kind).toBe("demo");
    expect(resolveDbConfig({ VERCEL: "1" }).kind).toBe("demo");
    expect(isDemoConfig({ VERCEL: "1" })).toBe(true);
  });
  it("BOOKING_DB=none / demo / pglite are explicit overrides", () => {
    expect(resolveDbConfig({ NODE_ENV: "production", BOOKING_DB: "none" }).kind).toBe("none");
    expect(resolveDbConfig({ NODE_ENV: "development", BOOKING_DB: "demo" }).kind).toBe("demo");
    expect(resolveDbConfig({ NODE_ENV: "production", BOOKING_DB: "pglite", PGLITE_DIR: "/tmp/x" })).toEqual({ kind: "pglite", dataDir: "/tmp/x" });
    expect(resolveDbConfig({ BOOKING_DB: " DEMO " }).kind).toBe("demo");
  });
  it("development → PGlite on disk, tests → in-memory PGlite", () => {
    expect(resolveDbConfig({ NODE_ENV: "development", PGLITE_DIR: "/tmp/dev" })).toEqual({ kind: "pglite", dataDir: "/tmp/dev" });
    expect(resolveDbConfig({ NODE_ENV: "test" })).toEqual({ kind: "pglite" });
    expect(resolveDbConfig({ VITEST: "true", BOOKING_DB: "pglite" })).toEqual({ kind: "pglite" });
    expect(isDemoConfig({ NODE_ENV: "development" })).toBe(false);
  });
});

describe("demo plan (pure, deterministic)", () => {
  const now = new Date("2026-12-17T09:20:00Z"); // Thu 10:20 in Belgrade
  const plan = planDemoAppointments(now);

  it("is identical for the same moment (every instance shows the same data)", () => {
    expect(planDemoAppointments(now).map((a) => [a.id, a.startsAt.toISOString(), a.status])).toEqual(plan.map((a) => [a.id, a.startsAt.toISOString(), a.status]));
  });
  it("stays in range on other dates too", () => {
    for (const iso of ["2026-12-19T07:00:00Z", "2026-12-20T12:00:00Z", "2027-03-29T16:00:00Z", "2026-07-06T05:00:00Z"]) {
      const n = planDemoAppointments(new Date(iso)).length;
      expect(n, iso).toBeGreaterThanOrEqual(22);
      expect(n, iso).toBeLessThanOrEqual(34);
    }
  });
  it("has 25–35 appointments across both departments, all staff, today and the next days", () => {
    expect(plan.length).toBeGreaterThanOrEqual(25);
    expect(plan.length).toBeLessThanOrEqual(35);
    expect(new Set(plan.map((a) => a.department))).toEqual(new Set(["men", "women"]));
    expect(new Set(plan.map((a) => a.staffId)).size).toBe(4);
    const today = todayLocal(now, "Europe/Belgrade");
    expect(plan.filter((a) => utcToLocal(a.startsAt, "Europe/Belgrade").date === today).length).toBeGreaterThanOrEqual(3);
  });
  it("mixes statuses: completed in the past, upcoming confirmed/booked, cancelled and a no-show", () => {
    const statuses = new Set(plan.map((a) => a.status));
    for (const s of ["completed", "confirmed", "booked", "cancelled", "no_show"]) expect(statuses).toContain(s);
    for (const a of plan) {
      if (a.status === "completed" || a.status === "no_show") expect(a.endsAt.getTime()).toBeLessThanOrEqual(now.getTime());
      if (a.status === "booked" || a.status === "confirmed") expect(a.startsAt.getTime()).toBeGreaterThan(now.getTime());
    }
  });
  it("never overlaps on one chair and skips closed days", () => {
    const closed = new Set(demoClosures("2026-12-17").filter((c) => c.closed).map((c) => c.date));
    const active = plan.filter((a) => a.status !== "cancelled" && a.status !== "no_show");
    for (const a of active) {
      expect(closed.has(utcToLocal(a.startsAt, "Europe/Belgrade").date)).toBe(false);
      for (const b of active) {
        if (a === b || a.staffId !== b.staffId) continue;
        expect(a.startsAt < b.blockedUntil && b.startsAt < a.blockedUntil).toBe(false);
      }
    }
  });
  it("customers are clearly fake", () => {
    for (const a of plan) {
      expect(a.customer.name.startsWith("Demo – ")).toBe(true);
      if (a.customer.email) expect(a.customer.email.endsWith("@example.com")).toBe(true);
    }
  });
  it("closures include a public holiday and special hours", () => {
    const c = demoClosures("2026-12-17");
    expect(c.some((x) => x.date === "2026-12-25" && x.closed)).toBe(true);
    expect(c.some((x) => x.date === "2026-12-24" && !x.closed && x.close === "13:00")).toBe(true);
    expect(demoClosures("2026-07-10").length).toBeGreaterThanOrEqual(2);
  });
});

describe("seedDemo (in-memory PGlite)", () => {
  let db: Db;
  const now = new Date();
  beforeAll(async () => {
    db = await createPgliteDb();
    await migrate(db);
    await seedDemo(db, now);
    await seedDemo(db, now); // idempotent
  }, 60_000);
  afterAll(async () => {
    await db?.close();
  });

  it("creates the demo owner with the documented password", async () => {
    const [u] = await db.query<{ email: string; role: string; password_hash: string }>(sql`select email, role, password_hash from staff_users where id = ${DEMO_OWNER_ID}`);
    expect(u.email).toBe(DEMO_ADMIN.email);
    expect(u.role).toBe("owner");
    expect(await verifyPassword(DEMO_ADMIN.password, u.password_hash)).toBe(true);
  });
  it("stores the planned appointments, closures, time off and an audit trail", async () => {
    const [{ n }] = await db.query<{ n: number }>(sql`select count(*)::int as n from appointments`);
    expect(n).toBe(planDemoAppointments(now).length);
    const [{ c }] = await db.query<{ c: number }>(sql`select count(*)::int as c from salon_closures`);
    expect(c).toBeGreaterThanOrEqual(2);
    const [{ t }] = await db.query<{ t: number }>(sql`select count(*)::int as t from time_off`);
    expect(t).toBe(1);
    const [{ a }] = await db.query<{ a: number }>(sql`select count(*)::int as a from audit_log`);
    expect(a).toBeGreaterThan(n);
  });
  it("seeded manage links work (deterministic token secret)", async () => {
    const [row] = await db.query<{ id: string }>(sql`select id from appointments where status in ('booked','confirmed') order by starts_at limit 1`);
    const token = manageTokenFor(row.id, await getServerSecret(db));
    const booking = await getBookingByToken(db, token);
    expect(booking?.customerName.startsWith("Demo – ")).toBe(true);
  });
  it("availability still works on top of the demo data", async () => {
    const from = todayLocal(new Date(), "Europe/Belgrade");
    const result = await getAvailability(db, { serviceIds: ["men-haircut"], staffId: "any", from, to: addDays(from, 10) });
    expect(result.ok).toBe(true);
  });
});
