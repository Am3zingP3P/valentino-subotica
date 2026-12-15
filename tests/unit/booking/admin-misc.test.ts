import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestDb } from "@/lib/db/core";
import { sql, type Db } from "@/lib/db/sql";
import { MIGRATIONS } from "@/lib/db/migrations";
import { readMigrationFiles } from "../../../scripts/db-sync-migrations";
import { can, canActForStaff, type SessionUser } from "@/lib/auth/permissions";
import { signSession, verifySession } from "@/lib/auth/session";
import * as admin from "@/lib/booking/admin";
import { buildIcs } from "@/lib/booking/ics";
import { renderBookingEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";
import { claimDueReminders } from "@/lib/booking/reminders";
import { createBooking } from "@/lib/booking/service";
import type { PublicBooking } from "@/lib/booking/public-types";

const owner: SessionUser = { id: "00000000-0000-0000-0000-000000000001", email: "o@x.rs", name: "Owner", role: "owner", staffId: null, locale: "hu" };
const reception: SessionUser = { ...owner, id: "00000000-0000-0000-0000-000000000002", role: "reception" };
const stylist: SessionUser = { ...owner, id: "00000000-0000-0000-0000-000000000003", role: "stylist", staffId: "sample-barber-1" };

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  for (const u of [owner, reception, stylist]) {
    await db.query(sql`insert into staff_users (id, email, name, password_hash, role, staff_id) values (${u.id}, ${u.role + "@x.rs"}, ${u.name}, 'x', ${u.role}, ${u.staffId})`);
  }
}, 60_000);
afterAll(async () => db?.close());

describe("messages", () => {
  const keys = (o: Record<string, unknown>, p = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`]));
  for (const ns of ["booking", "admin"]) {
    it(`${ns}.json has identical keys in hu / sr / en`, () => {
      const load = (l: string) => keys(JSON.parse(readFileSync(path.join(process.cwd(), "messages", l, `${ns}.json`), "utf8"))).sort();
      expect(load("sr")).toEqual(load("hu"));
      expect(load("en")).toEqual(load("hu"));
      expect(load("hu").length).toBeGreaterThan(50);
    });
  }
});

describe("migrations", () => {
  it("embedded migrations match db/migrations/*.sql (run `npx tsx scripts/db-sync-migrations.ts`)", () => {
    expect(MIGRATIONS).toEqual(readMigrationFiles());
  });
  it("the runner is idempotent", async () => {
    const { migrate } = await import("@/lib/db/core");
    expect(await migrate(db)).toEqual({ applied: [], seeded: false });
  });
});

describe("permissions", () => {
  it("follows the role matrix", () => {
    expect(can(owner, "users.manage")).toBe(true);
    expect(can(reception, "users.manage")).toBe(false);
    expect(can(reception, "appointments.manage")).toBe(true);
    expect(can(stylist, "calendar.all")).toBe(false);
    expect(canActForStaff(stylist, "sample-barber-1")).toBe(true);
    expect(canActForStaff(stylist, "sample-barber-2")).toBe(false);
  });

  it("is enforced in the admin use-cases, not only in the UI", async () => {
    const r = await admin.createManualBooking(db, stylist, { serviceIds: ["men-haircut"], staffId: "sample-barber-2", date: "2027-02-02", time: "10:00", name: "Ana", phone: "0641112233" });
    expect(r).toEqual({ ok: false, error: "forbidden" });
    expect(await admin.saveClosure(db, reception, { date: "2027-02-03", closed: true })).toEqual({ ok: false, error: "forbidden" });
    expect((await admin.saveService(db, stylist, {} as admin.ServiceInput)).ok).toBe(false);
  });
});

describe("admin use-cases", () => {
  it("manual booking, conflict check, status changes, reschedule and audit", async () => {
    const a = await admin.createManualBooking(db, reception, { serviceIds: ["men-haircut"], staffId: "sample-barber-1", date: "2027-02-02", time: "10:00", name: "Ana Kis", phone: "064 111 2233" });
    expect(a.ok).toBe(true);
    const clash = await admin.createManualBooking(db, reception, { serviceIds: ["men-fade"], staffId: "sample-barber-1", date: "2027-02-02", time: "10:15", name: "Béla", phone: "064 111 2244" });
    expect(clash).toEqual({ ok: false, error: "conflict" });
    const id = a.ok ? a.value!.id : "";
    expect(await admin.setAppointmentStatus(db, stylist, id, "arrived")).toEqual({ ok: true });
    expect(await admin.setAppointmentStatus(db, stylist, id, "booked")).toEqual({ ok: false, error: "invalid_transition" });
    const b = await admin.createManualBooking(db, owner, { serviceIds: ["men-haircut"], staffId: "sample-barber-2", date: "2027-02-02", time: "10:00", name: "Cili", phone: "064 111 2255" });
    const bid = b.ok ? b.value!.id : "";
    expect(await admin.rescheduleAppointment(db, owner, bid, { date: "2027-02-02", time: "10:10", staffId: "sample-barber-1" })).toEqual({ ok: false, error: "conflict" });
    expect(await admin.rescheduleAppointment(db, owner, bid, { date: "2027-02-02", time: "11:00", staffId: "sample-barber-1" })).toEqual({ ok: true });
    const list = await admin.listAppointments(db, stylist, { from: "2027-02-02", to: "2027-02-02" });
    expect(list.every((x) => x.staffId === "sample-barber-1")).toBe(true);
    expect(list).toHaveLength(2);
    const log = await admin.listAudit(db);
    expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(["appointment.create", "appointment.status", "appointment.reschedule"]));
  });

  it("CSV export escapes formulas and separators", async () => {
    await admin.createManualBooking(db, owner, { serviceIds: ["men-buzz"], staffId: "sample-barber-2", date: "2027-02-04", time: "09:00", name: "=HYPERLINK(1), Test", phone: "064 999 1111" });
    const csv = await admin.exportAppointmentsCsv(db, owner, "2027-02-04", "2027-02-04");
    expect(csv).toContain(`"'=HYPERLINK(1), Test"`);
    expect(csv.split("\r\n")[0]).toContain("date_time_local");
  });

  it("time off blocks availability and stylists may only block their own time", async () => {
    expect((await admin.addTimeOff(db, stylist, { staffId: "sample-barber-2", startDate: "2027-02-05", startTime: "08:00", endDate: "2027-02-05", endTime: "12:00" })).ok).toBe(false);
    expect(await admin.addTimeOff(db, stylist, { staffId: "sample-barber-1", startDate: "2027-02-05", startTime: "08:00", endDate: "2027-02-05", endTime: "12:00" })).toEqual({ ok: true });
    const free = await admin.adminFreeTimes(db, ["men-haircut"], "sample-barber-1", "2027-02-05");
    expect(free[0]).toBe("12:00");
  });

  it("first-owner setup creates exactly one owner and rejects weak passwords", async () => {
    const fresh = await createTestDb({ seed: false });
    expect(await admin.ownerExists(fresh)).toBe(false);
    expect(await admin.createUser(fresh, null, { email: "a@b.rs", name: "Owner", password: "short", role: "owner" })).toEqual({ ok: false, error: "password_too_short" });
    expect((await admin.createUser(fresh, null, { email: "A@B.rs", name: "Owner", password: "a long enough pass", role: "owner" })).ok).toBe(true);
    expect(await admin.ownerExists(fresh)).toBe(true);
    expect(await admin.createUser(fresh, null, { email: "a@b.rs", name: "Again", password: "a long enough pass", role: "owner" })).toEqual({ ok: false, error: "email_taken" });
    await fresh.close();
  });
});

describe("sessions", () => {
  it("signs and verifies, rejects tampering and wrong keys", async () => {
    const key = new TextEncoder().encode("k".repeat(40));
    const token = await signSession(key, { sub: owner.id, sv: 3 });
    expect(await verifySession(key, token)).toEqual({ sub: owner.id, sv: 3 });
    expect(await verifySession(new TextEncoder().encode("x".repeat(40)), token)).toBeNull();
    expect(await verifySession(key, token.slice(0, -2) + "aa")).toBeNull();
  });
});

describe("calendar file + e-mail", () => {
  const booking: PublicBooking = {
    status: "booked",
    startsAt: "2027-01-12T09:00:00.000Z",
    endsAt: "2027-01-12T09:30:00.000Z",
    date: "2027-01-12",
    time: "10:00",
    endTime: "10:30",
    durationMin: 30,
    department: "men",
    staff: { id: "sample-barber-1", name: { hu: "Borbély 1", sr: "Berber 1", en: "Barber 1" } },
    anyStaff: false,
    services: [{ id: "men-haircut", name: { hu: "Férfi hajvágás", sr: "Muško šišanje", en: "Men's haircut" }, durationMin: 30, priceRsd: 1200, priceFrom: false }],
    totalPriceRsd: 1200,
    priceFrom: false,
    customerName: "Teszt <b>Elek</b>",
    locale: "hu",
    canChange: true,
    changeDeadline: "2027-01-11T21:00:00.000Z",
  };

  it("builds a valid UTC .ics with escaping and folding", () => {
    const ics = buildIcs({ uid: "abc@v", start: new Date(booking.startsAt), end: new Date(booking.endsAt), summary: "Valentino – Férfi hajvágás, szakáll; extra", description: "x".repeat(200), now: new Date("2027-01-01T00:00:00Z") });
    expect(ics).toContain("DTSTART:20270112T090000Z");
    expect(ics).toContain("SUMMARY:Valentino – Férfi hajvágás\\, szakáll\\; extra");
    expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("renders localized e-mails with escaped user input", () => {
    for (const locale of ["hu", "sr", "en"] as const) {
      const r = renderBookingEmail("confirmation", { ...booking, locale }, { manageUrl: "https://x/m", bookUrl: "https://x/b" });
      expect(r.subject).toContain("10:00");
      expect(r.html).not.toContain("<b>Elek</b>");
      expect(r.html).toContain("Teszt &lt;b&gt;Elek&lt;/b&gt;");
      expect(r.text).toContain("https://x/m");
    }
    expect(renderBookingEmail("cancellation", booking, { manageUrl: "m", bookUrl: "https://x/b" }).text).toContain("https://x/b");
  });

  it("skips sending without RESEND_API_KEY and posts to Resend with it", async () => {
    delete process.env.RESEND_API_KEY;
    expect(await sendEmail({ to: "a@b.rs", subject: "s", html: "h", text: "t" })).toEqual({ sent: false, skipped: true });
    process.env.RESEND_API_KEY = "re_test";
    let captured: { url: string; init: RequestInit } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      captured = { url, init };
      return new Response(JSON.stringify({ id: "em_1" }), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await sendEmail({ to: "a@b.rs", subject: "s", html: "h", text: "t", idempotencyKey: "k1" }, fake)).toEqual({ sent: true, id: "em_1" });
    expect(captured!.url).toBe("https://api.resend.com/emails");
    expect((captured!.init.headers as Record<string, string>)["Idempotency-Key"]).toBe("k1");
    delete process.env.RESEND_API_KEY;
  });

  it("claims each due reminder exactly once", async () => {
    const res = await createBooking(
      db,
      { serviceIds: ["women-blowdry"], staffId: "any", date: "2027-01-12", time: "15:00", name: "Rita", phone: "065 222 3344", email: "rita@example.com", locale: "sr", idempotencyKey: "reminder-test-key-0001" },
      { ip: "192.0.2.9", now: new Date("2027-01-10T08:00:00Z") },
    );
    expect(res.ok).toBe(true);
    const now = new Date("2027-01-11T15:00:00Z"); // 23 h before
    const first = await claimDueReminders(db, now);
    expect(first.map((r) => r.to)).toEqual(["rita@example.com"]);
    expect(first[0].booking.locale).toBe("sr");
    expect(await claimDueReminders(db, now)).toEqual([]);
  });
});
