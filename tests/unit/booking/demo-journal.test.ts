/**
 * Demo journal: the presenter's own changes travel in a signed cookie and are replayed into another
 * instance's in-memory database (simulated here with two independent PGlite databases).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createPgliteDb, migrate } from "@/lib/db/core";
import { seedDemo } from "@/lib/db/demo-seed";
import { decodeJournal, encodeJournal, JOURNAL_MAX_BYTES, JOURNAL_MAX_ENTRIES, replayJournal, snapshotAppointment, upsertEntry, type JournalEntry } from "@/lib/db/demo-journal";
import { sql, type Db } from "@/lib/db/sql";
import { createBooking, getAvailability, getBookingByToken } from "@/lib/booking/service";
import { sha256 } from "@/lib/booking/security";

const NOW = new Date("2027-01-11T05:00:00Z"); // Monday 06:00 Belgrade
let a: Db; // instance that handled the booking
let b: Db; // a fresh instance (other serverless function)

async function demoDb() {
  const db = await createPgliteDb();
  await migrate(db);
  await seedDemo(db, NOW);
  return db;
}

async function bookOn(db: Db) {
  const avail = await getAvailability(db, { serviceIds: ["men-haircut", "men-beard"], staffId: "sample-barber-1", from: "2027-01-13", to: "2027-01-13" }, NOW);
  if (!avail.ok) throw new Error("no availability");
  const time = avail.days[0].times[0];
  const res = await createBooking(
    db,
    { serviceIds: ["men-haircut", "men-beard"], staffId: "sample-barber-1", date: "2027-01-13", time, name: "Demo Presenter Ödön", phone: "064 555 0101", email: "presenter@example.com", note: "", marketingConsent: false, locale: "hu", idempotencyKey: randomUUID(), website: "" },
    { ip: "203.0.113.9", now: NOW },
  );
  if (!res.ok) throw new Error(`booking failed: ${res.code}`);
  const [row] = await db.query<{ id: string }>(sql`select id from appointments where manage_token_hash = ${sha256(res.manageToken)}`);
  return { id: row.id, token: res.manageToken, time };
}

const count = async (db: Db) => (await db.query<{ n: number }>(sql`select count(*)::int as n from appointments`))[0].n;

beforeAll(async () => {
  [a, b] = await Promise.all([demoDb(), demoDb()]);
}, 90_000);
afterAll(async () => {
  await Promise.all([a?.close(), b?.close()]);
});

describe("demo journal", () => {
  it("a booking made on instance A appears on a fresh instance B with the same id and manage token", async () => {
    const { id, token, time } = await bookOn(a);
    const entry = await snapshotAppointment(a, id);
    expect(entry).not.toBeNull();
    const cookie = encodeJournal(upsertEntry([], entry!));
    expect(await getBookingByToken(b, token, NOW)).toBeNull();

    const before = await count(b);
    expect(await replayJournal(b, decodeJournal(cookie))).toEqual({ inserted: 1, updated: 0, skipped: 0 });
    expect(await count(b)).toBe(before + 1);
    const onB = await getBookingByToken(b, token, NOW);
    expect(onB?.customerName).toBe("Demo Presenter Ödön");
    expect(onB?.time).toBe(time);
    expect(onB?.services.map((s) => s.id)).toEqual(["men-haircut", "men-beard"]);
    expect(onB?.totalPriceRsd).toBe(2000);

    // Idempotent: replaying the same cookie again changes nothing (also on A, which already has it).
    expect(await replayJournal(b, decodeJournal(cookie))).toEqual({ inserted: 0, updated: 0, skipped: 1 });
    expect(await replayJournal(a, decodeJournal(cookie))).toEqual({ inserted: 0, updated: 0, skipped: 1 });
    expect(await count(b)).toBe(before + 1);

    // A later change (status) replaces the snapshot and is applied on B.
    await a.query(sql`update appointments set status = 'cancelled', cancelled_at = now() where id = ${id}`);
    const cookie2 = encodeJournal(upsertEntry(decodeJournal(cookie), (await snapshotAppointment(a, id))!));
    expect(decodeJournal(cookie2)).toHaveLength(1);
    expect(await replayJournal(b, decodeJournal(cookie2))).toEqual({ inserted: 0, updated: 1, skipped: 0 });
    expect((await getBookingByToken(b, token, NOW))?.status).toBe("cancelled");
  });

  it("changes to seeded appointments replay too (deterministic ids)", async () => {
    const [seeded] = await a.query<{ id: string }>(sql`select id from appointments where status = 'booked' order by starts_at limit 1`);
    await a.query(sql`update appointments set status = 'confirmed' where id = ${seeded.id}`);
    const cookie = encodeJournal([(await snapshotAppointment(a, seeded.id))!]);
    expect((await replayJournal(b, decodeJournal(cookie))).updated).toBe(1);
    const [row] = await b.query<{ status: string }>(sql`select status from appointments where id = ${seeded.id}`);
    expect(row.status).toBe("confirmed");
  });

  it("a conflicting slot on the other instance is skipped quietly", async () => {
    const { id } = await bookOn(a);
    const entry = (await snapshotAppointment(a, id))!;
    // Someone else already holds that exact slot on B.
    const [c] = await b.query<{ id: string }>(sql`insert into customers (name, phone) values ('Other', '+381640009999') returning id`);
    const start = new Date(entry.t * 1000);
    await b.query(sql`insert into appointments (staff_id, customer_id, department_id, starts_at, ends_at, blocked_until, status, customer_name)
      values (${entry.s}, ${c.id}, 'men', ${start}, ${new Date(start.getTime() + 30 * 60_000)}, ${new Date(start.getTime() + 35 * 60_000)}, 'booked', 'Other')`);
    expect(await replayJournal(b, [entry])).toEqual({ inserted: 0, updated: 0, skipped: 1 });
  });

  it("rejects tampered cookies and caps entries and size", async () => {
    const [seeded] = await a.query<{ id: string }>(sql`select id from appointments limit 1`);
    const base = (await snapshotAppointment(a, seeded.id))!;
    const value = encodeJournal([base]);
    expect(decodeJournal(value)).toHaveLength(1);
    expect(decodeJournal(value.slice(0, -2) + "xx")).toEqual([]);
    expect(decodeJournal("garbage")).toEqual([]);
    const forged = Buffer.from(JSON.stringify([{ ...base, x: base.x === "completed" ? "booked" : "completed" }]), "utf8").toString("base64url") + "." + value.split(".")[1];
    expect(decodeJournal(forged)).toEqual([]);

    let list: JournalEntry[] = [];
    for (let i = 0; i < 15; i++) list = upsertEntry(list, { ...base, id: randomUUID(), n: `Demo – Hosszú Név Árvíztűrő ${i}`, e: `very.long.address.${i}@example.com` });
    expect(list).toHaveLength(JOURNAL_MAX_ENTRIES);
    const big = encodeJournal(list);
    expect(big.length).toBeLessThanOrEqual(JOURNAL_MAX_BYTES);
    expect(decodeJournal(big).length).toBeGreaterThan(5);
    expect(decodeJournal(big).at(-1)?.n).toBe("Demo – Hosszú Név Árvíztűrő 14"); // newest kept
  });
});
