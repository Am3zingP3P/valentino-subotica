/**
 * Demo-mode seed (BOOKING_DB=demo, or production without DATABASE_URL).
 *
 * Runs once per server process on top of the normal migrations + sample catalog, into an in-memory PGlite.
 * Everything is deterministic for a given local date (seeded PRNG, ids derived from labels, fixed token
 * secret), so every serverless instance started on the same day shows the same base data and the same
 * appointment/user ids — a session cookie signed by one instance is valid on another.
 *
 * All customers are obviously fake ("Demo – …", example.com, +381 60 000 0xxx).
 */
import { createHash } from "node:crypto";
import { json, sql, type Db, type Queryable } from "./sql";
import { services as seedServices, staff as seedStaff, workingHours as seedHours } from "@/content/catalog.seed";
import { addDays, isoWeekday, localToUtc, parseHm, todayLocal, utcToLocal, type LocalDate } from "@/lib/booking/time";
import { BOOKING_TIME_ZONE } from "@/lib/booking/config";
import { DEMO_TOKEN_SECRET, getServerSecret, manageTokenFor, sha256 } from "@/lib/booking/security";

const TZ = BOOKING_TIME_ZONE;

/** Demo owner credentials — shown on /admin/login in demo mode. Never valid outside demo mode (no demo seed). */
export const DEMO_ADMIN = {
  email: "demo@example.com",
  password: "valentino-demo",
  name: "Demo – Tulajdonos",
} as const;
/** bcrypt (cost 12) of DEMO_ADMIN.password, precomputed so a cold start does not spend ~300 ms hashing. */
const DEMO_PASSWORD_HASH = "$2b$12$aEDFVkWtScBaReHHymwcxuRXneRWL6n.X5BKr3QuLfoJ1y5IzpNAm";

/** Stable UUID derived from a label (same on every instance). */
export function demoUuid(label: string): string {
  const h = createHash("sha256").update(`valentino-demo:${label}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const DEMO_OWNER_ID = demoUuid("user:owner");

/** mulberry32 — tiny deterministic PRNG. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Loc = "hu" | "sr" | "en";
interface DemoCustomer {
  key: string;
  name: string;
  dept: "men" | "women";
  locale: Loc;
  email: string | null;
  notes?: string;
  consent?: boolean;
}

const CUSTOMERS: DemoCustomer[] = [
  { key: "kovacs-anna", name: "Demo – Kovács Anna", dept: "women", locale: "hu", email: "anna.kovacs.demo@example.com", notes: "Érzékeny fejbőr – ammóniamentes festék.", consent: true },
  { key: "petrovic-marko", name: "Demo – Petrović Marko", dept: "men", locale: "sr", email: "marko.petrovic.demo@example.com", notes: "Kratko sa strane, mašinica 2." },
  { key: "nagy-peter", name: "Demo – Nagy Péter", dept: "men", locale: "hu", email: null },
  { key: "jovanovic-milica", name: "Demo – Jovanović Milica", dept: "women", locale: "sr", email: "milica.jovanovic.demo@example.com", consent: true },
  { key: "szabo-daniel", name: "Demo – Szabó Dániel", dept: "men", locale: "hu", email: "daniel.szabo.demo@example.com" },
  { key: "horvath-eszter", name: "Demo – Horváth Eszter", dept: "women", locale: "hu", email: "eszter.horvath.demo@example.com", notes: "Mindig Anitához szeret járni (minta)." },
  { key: "nikolic-stefan", name: "Demo – Nikolić Stefan", dept: "men", locale: "sr", email: null },
  { key: "toth-reka", name: "Demo – Tóth Réka", dept: "women", locale: "hu", email: "reka.toth.demo@example.com" },
  { key: "djordjevic-ana", name: "Demo – Đorđević Ana", dept: "women", locale: "sr", email: "ana.djordjevic.demo@example.com", consent: true },
  { key: "varga-bence", name: "Demo – Varga Bence", dept: "men", locale: "hu", email: "bence.varga.demo@example.com", consent: true },
  { key: "stojanovic-nemanja", name: "Demo – Stojanović Nemanja", dept: "men", locale: "sr", email: "nemanja.stojanovic.demo@example.com" },
  { key: "molnar-zsofia", name: "Demo – Molnár Zsófia", dept: "women", locale: "hu", email: null },
  { key: "ilic-jelena", name: "Demo – Ilić Jelena", dept: "women", locale: "sr", email: "jelena.ilic.demo@example.com" },
  { key: "kiss-gergo", name: "Demo – Kiss Gergő", dept: "men", locale: "hu", email: "gergo.kiss.demo@example.com", notes: "Szakállat csak ollóval." },
  { key: "simic-luka", name: "Demo – Šimić Luka", dept: "men", locale: "sr", email: null },
  { key: "farkas-lili", name: "Demo – Farkas Lili", dept: "women", locale: "hu", email: "lili.farkas.demo@example.com" },
  { key: "popovic-teodora", name: "Demo – Popović Teodora", dept: "women", locale: "sr", email: "teodora.popovic.demo@example.com" },
  { key: "balogh-adam", name: "Demo – Balogh Ádám", dept: "men", locale: "hu", email: "adam.balogh.demo@example.com" },
  { key: "clarke-emma", name: "Demo – Emma Clarke", dept: "women", locale: "en", email: "emma.clarke.demo@example.com" },
  { key: "zivkovic-dusan", name: "Demo – Živković Dušan", dept: "men", locale: "sr", email: "dusan.zivkovic.demo@example.com" },
];

const CUSTOMER_NOTES: Record<Loc, string[]> = {
  hu: ["Kicsit késhetek, max. 5 percet.", "Rövidebbet szeretnék, mint legutóbb."],
  sr: ["Možda kasnim par minuta.", "Malo kraće nego prošli put."],
  en: ["First visit – a little shorter than now, please."],
};

const SERVICE_BY_ID = new Map(seedServices.map((s) => [s.id, s]));

/** Fixed-date holidays (Serbia; Subotica observes both Catholic and Orthodox Christmas). */
const HOLIDAYS: { md: string; note: string }[] = [
  { md: "12-25", note: "Karácsony · Božić (katolički) · Christmas" },
  { md: "01-01", note: "Újév · Nova godina · New Year" },
  { md: "01-02", note: "Újév · Nova godina · New Year" },
  { md: "01-07", note: "Pravoslavni Božić · Orthodox Christmas" },
  { md: "02-15", note: "Dan državnosti · Statehood Day" },
  { md: "05-01", note: "Munka ünnepe · Praznik rada · Labour Day" },
  { md: "05-02", note: "Munka ünnepe · Praznik rada · Labour Day" },
  { md: "11-11", note: "Dan primirja · Armistice Day" },
];

interface Closure {
  date: LocalDate;
  closed: boolean;
  open?: string;
  close?: string;
  note: string;
}

export function demoClosures(today: LocalDate): Closure[] {
  const out: Closure[] = [];
  const year = Number(today.slice(0, 4));
  for (const y of [year, year + 1]) {
    for (const h of HOLIDAYS) {
      const date = `${y}-${h.md}`;
      const diff = (Date.parse(date) - Date.parse(today)) / 86_400_000;
      if (diff >= 0 && diff <= 45) out.push({ date, closed: true, note: h.note });
    }
  }
  if (out.length === 0) {
    let d = addDays(today, 12);
    if (isoWeekday(d) === 7) d = addDays(d, 1);
    out.push({ date: d, closed: true, note: "Demo – zárva (példa) · zatvoreno · closed" });
  }
  // Special (shortened) hours: Christmas Eve when it is near, otherwise an example day.
  const eve = `${year}-12-24`;
  const eveDiff = (Date.parse(eve) - Date.parse(today)) / 86_400_000;
  let special: LocalDate = eveDiff >= 1 && eveDiff <= 30 ? eve : addDays(today, 9);
  while (isoWeekday(special) === 7 || out.some((c) => c.date === special)) special = addDays(special, 1);
  out.push({ date: special, closed: false, open: "08:00", close: "13:00", note: special === eve ? "Szenteste · Badnje veče · Christmas Eve" : "Demo – rövidített nyitvatartás" });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export interface DemoAppointment {
  id: string;
  staffId: string;
  department: "men" | "women";
  customer: DemoCustomer;
  serviceIds: string[];
  startsAt: Date;
  endsAt: Date;
  blockedUntil: Date;
  status: "booked" | "confirmed" | "arrived" | "completed" | "cancelled" | "no_show";
  source: "online" | "admin";
  anyStaff: boolean;
  customerNote: string | null;
  internalNote: string | null;
  createdAt: Date;
  priceRsd: number | null;
  priceFrom: boolean;
}

const TIME_OFF = { staffId: "sample-barber-2", dayOffset: 6, reason: "Demo – szabadság" };

/** Pure: the demo appointment plan for a given "now" (exported for tests). */
export function planDemoAppointments(now: Date): DemoAppointment[] {
  const today = todayLocal(now, TZ);
  const closures = demoClosures(today);
  const rand = prng(0x5a1e5);
  const out: DemoAppointment[] = [];
  let n = 0;
  const rotation = { men: 0, women: 0 };
  const dayStarts: Record<number, number[]> = {
    1: [9 * 60, 10 * 60 + 30, 11 * 60 + 45, 14 * 60, 15 * 60 + 30, 17 * 60],
    6: [8 * 60 + 30, 10 * 60, 11 * 60 + 30, 12 * 60 + 45],
  };
  for (let offset = -2; offset <= 10; offset++) {
    const date = addDays(today, offset);
    const weekday = isoWeekday(date);
    const closure = closures.find((c) => c.date === date);
    if (closure?.closed) continue;
    for (const member of seedStaff) {
      if (member.id === TIME_OFF.staffId && offset === TIME_OFF.dayOffset) continue;
      const hours = seedHours.find((h) => h.staffId === member.id && h.day === weekday);
      if (!hours) continue;
      const dayEnd = Math.min(parseHm(hours.end), closure?.close ? parseHm(closure.close) : 24 * 60);
      const starts = dayStarts[weekday === 6 ? 6 : 1];
      // Busier today so the day view looks alive; quieter further out.
      const p = offset === 0 ? 0.5 : offset < 0 ? 0.12 : offset <= 3 ? 0.2 : 0.17;
      let busyUntil = 0;
      for (const start of starts) {
        const roll = rand();
        if (roll > p || start < busyUntil) continue;
        const bookable = member.serviceIds.filter((id) => !SERVICE_BY_ID.get(id)?.requiresConsultation);
        let chosen = [bookable[Math.floor(rand() * bookable.length)]];
        // Men: sometimes haircut + beard as two combinable services.
        if (member.department === "men" && chosen[0] === "men-haircut" && rand() < 0.5) chosen = ["men-haircut", "men-beard"];
        const svc = chosen.map((id) => SERVICE_BY_ID.get(id)!);
        const duration = svc.reduce((sum, s) => sum + s.durationMin, 0);
        const buffer = Math.max(...svc.map((s) => s.bufferMin));
        const end = start + duration;
        const crossesBreak = hours.breaks.some((b) => start < parseHm(b.end) && parseHm(b.start) < end);
        if (end + buffer > dayEnd || crossesBreak) continue;
        const startsAt = localToUtc(date, start, TZ);
        if (!startsAt) continue;
        // Rotate through each department's customers (with a random stride) so names do not repeat within a day.
        const pool = CUSTOMERS.filter((c) => c.dept === member.department);
        const dept = member.department === "women" ? "women" : "men";
        rotation[dept] = (rotation[dept] + 1 + Math.floor(rand() * 3)) % pool.length;
        const customer = pool[rotation[dept]];
        const endsAt = new Date(startsAt.getTime() + duration * 60_000);
        const past = endsAt.getTime() <= now.getTime();
        const ongoing = startsAt.getTime() <= now.getTime() && !past;
        const status: DemoAppointment["status"] = past ? "completed" : ongoing ? "arrived" : rand() < 0.6 ? "confirmed" : "booked";
        const source = rand() < 0.3 ? "admin" : "online";
        const leadDays = 1 + Math.floor(rand() * 9);
        const createdAt = new Date(Math.min(now.getTime() - 3_600_000 * (1 + Math.floor(rand() * 20)), startsAt.getTime() - leadDays * 86_400_000));
        const noteRoll = rand();
        out.push({
          id: demoUuid(`appointment:${offset}:${member.id}:${start}`),
          staffId: member.id,
          department: member.department === "women" ? "women" : "men",
          customer,
          serviceIds: chosen,
          startsAt,
          endsAt,
          blockedUntil: new Date(endsAt.getTime() + buffer * 60_000),
          status,
          source,
          anyStaff: source === "online" && rand() < 0.35,
          customerNote: source === "online" && noteRoll < 0.18 ? CUSTOMER_NOTES[customer.locale][n % CUSTOMER_NOTES[customer.locale].length] : null,
          internalNote: noteRoll > 0.9 ? "Telefonon egyeztetve (demo)." : null,
          createdAt,
          priceRsd: svc.every((s) => s.priceRsd !== null) ? svc.reduce((sum, s) => sum + (s.priceRsd ?? 0), 0) : null,
          priceFrom: svc.some((s) => s.priceFrom),
        });
        n++;
        busyUntil = end + buffer;
      }
    }
  }
  // Keep the volume in the 25–34 range on any date: trim the busiest other day first (today is never trimmed).
  const dayOf = (a: DemoAppointment) => utcToLocal(a.startsAt, TZ).date;
  while (out.length > 34) {
    const counts = new Map<string, number>();
    for (const a of out) if (dayOf(a) !== today) counts.set(dayOf(a), (counts.get(dayOf(a)) ?? 0) + 1);
    const busiest = [...counts.entries()].sort((x, y) => y[1] - x[1] || y[0].localeCompare(x[0]))[0]?.[0];
    if (!busiest) break;
    const victim = out.filter((a) => dayOf(a) === busiest).at(-1)!;
    out.splice(out.indexOf(victim), 1);
  }
  // A realistic mix: one past no-show, two future cancellations.
  const past = out.filter((a) => a.status === "completed");
  if (past.length > 2) past[Math.floor(past.length / 2)].status = "no_show";
  const future = out.filter((a) => a.status === "booked" || a.status === "confirmed");
  if (future.length > 4) {
    future[1].status = "cancelled";
    future[future.length - 2].status = "cancelled";
  }
  return out;
}

/** q(db)`insert …` — run a tagged-template statement. */
const q =
  (db: Queryable) =>
  (strings: TemplateStringsArray, ...values: unknown[]) =>
    db.query(sql(strings, ...values));

/** Seeds the demo data. Idempotent per database (skips when the demo owner exists). */
export async function seedDemo(db: Db, now = new Date()): Promise<void> {
  const [exists] = await db.query<{ has: boolean }>(sql`select exists(select 1 from staff_users where id = ${DEMO_OWNER_ID}) as has`);
  if (exists?.has) return;
  const today = todayLocal(now, TZ);
  const plan = planDemoAppointments(now);
  const closures = demoClosures(today);

  await db.tx(async (tx) => {
    await q(tx)`insert into app_settings (key, value) values ('token_secret', ${DEMO_TOKEN_SECRET}) on conflict (key) do update set value = excluded.value`;
    await q(tx)`insert into app_settings (key, value) values ('demo_seeded_at', ${now.toISOString()}) on conflict (key) do update set value = excluded.value`;
    const secret = await getServerSecret(tx);

    // Staff accounts: owner (one-click demo login), reception and a stylist so the Users screen is not empty.
    const users = [
      { id: DEMO_OWNER_ID, email: DEMO_ADMIN.email, name: DEMO_ADMIN.name, role: "owner", staffId: null },
      { id: demoUuid("user:reception"), email: "recepcio.demo@example.com", name: "Demo – Recepció", role: "reception", staffId: null },
      { id: demoUuid("user:stylist"), email: "stylist.demo@example.com", name: "Demo – Stylist 1", role: "stylist", staffId: "sample-stylist-1" },
    ];
    for (const u of users) {
      await q(tx)`insert into staff_users (id, email, name, password_hash, role, staff_id, locale, last_login_at, created_at)
        values (${u.id}, ${u.email}, ${u.name}, ${DEMO_PASSWORD_HASH}, ${u.role}, ${u.staffId}, 'hu',
          ${u.role === "owner" ? new Date(now.getTime() - 26 * 3_600_000) : null}, ${new Date(now.getTime() - 30 * 86_400_000)})`;
    }
    const ownerLabel = `${DEMO_ADMIN.name} (owner)`;
    const receptionId = users[1].id;

    // Customers (one row each, stable ids).
    const customerIds = new Map<string, string>();
    for (const [i, c] of CUSTOMERS.entries()) {
      const id = demoUuid(`customer:${c.key}`);
      customerIds.set(c.key, id);
      const phone = `+38160000${String(101 + i * 7).padStart(4, "0")}`;
      await q(tx)`insert into customers (id, name, phone, email, locale, marketing_consent, marketing_consent_at, notes, created_at)
        values (${id}, ${c.name}, ${phone}, ${c.email}, ${c.locale}, ${c.consent ?? false},
          ${c.consent ? new Date(now.getTime() - 20 * 86_400_000) : null}, ${c.notes ?? null}, ${new Date(now.getTime() - (40 + i) * 86_400_000)})`;
    }

    // Closures + audit.
    for (const c of closures) {
      await q(tx)`insert into salon_closures (id, date, closed, open_time, close_time, note, created_at)
        values (${demoUuid(`closure:${c.date}`)}, ${c.date}, ${c.closed}, ${c.open ?? null}, ${c.close ?? null}, ${c.note}, ${new Date(now.getTime() - 8 * 86_400_000)})`;
      await q(tx)`insert into audit_log (at, actor_type, actor_id, actor_label, action, entity, entity_id, data)
        values (${new Date(now.getTime() - 8 * 86_400_000)}, 'staff', ${DEMO_OWNER_ID}, ${ownerLabel}, 'closure.save', 'closure', ${c.date},
          ${json({ closed: c.closed, open: c.open, close: c.close })})`;
    }

    // Time off for one barber.
    const offDate = addDays(today, TIME_OFF.dayOffset);
    const offStart = localToUtc(offDate, 8 * 60, TZ);
    const offEnd = localToUtc(offDate, 19 * 60, TZ);
    if (offStart && offEnd) {
      const id = demoUuid("timeoff:1");
      await q(tx)`insert into time_off (id, staff_id, starts_at, ends_at, reason, created_at)
        values (${id}, ${TIME_OFF.staffId}, ${offStart}, ${offEnd}, ${TIME_OFF.reason}, ${new Date(now.getTime() - 6 * 86_400_000)})`;
      await q(tx)`insert into audit_log (at, actor_type, actor_id, actor_label, action, entity, entity_id, data)
        values (${new Date(now.getTime() - 6 * 86_400_000)}, 'staff', ${DEMO_OWNER_ID}, ${ownerLabel}, 'timeoff.create', 'time_off', ${id},
          ${json({ staffId: TIME_OFF.staffId, start: offStart.toISOString(), end: offEnd.toISOString() })})`;
    }

    // Appointments + their services + audit trail.
    for (const a of plan) {
      const token = manageTokenFor(a.id, secret);
      const cancelled = a.status === "cancelled";
      const cancelledAt = cancelled ? new Date(Math.min(now.getTime() - 2 * 3_600_000, a.createdAt.getTime() + 86_400_000)) : null;
      await q(tx)`insert into appointments (id, staff_id, customer_id, department_id, starts_at, ends_at, blocked_until, status, source,
          any_staff, locale, customer_name, customer_email, customer_note, internal_note, total_price_rsd, price_from, manage_token_hash,
          cancelled_at, cancelled_by, created_by, created_at, updated_at)
        values (${a.id}, ${a.staffId}, ${customerIds.get(a.customer.key)!}, ${a.department}, ${a.startsAt}, ${a.endsAt}, ${a.blockedUntil},
          ${a.status}, ${a.source}, ${a.anyStaff}, ${a.customer.locale}, ${a.customer.name}, ${a.customer.email}, ${a.customerNote},
          ${a.internalNote}, ${a.priceRsd}, ${a.priceFrom}, ${sha256(token)}, ${cancelledAt}, ${cancelled ? (a.source === "admin" ? "staff" : "customer") : null},
          ${a.source === "admin" ? receptionId : null}, ${a.createdAt}, ${cancelledAt ?? a.createdAt})`;
      for (const [position, id] of a.serviceIds.entries()) {
        const s = SERVICE_BY_ID.get(id)!;
        await q(tx)`insert into appointment_services (appointment_id, position, service_id, name, duration_min, price_rsd, price_from)
          values (${a.id}, ${position}, ${s.id}, ${json(s.name)}, ${s.durationMin}, ${s.priceRsd}, ${s.priceFrom})`;
      }
      if (a.source === "admin") {
        await q(tx)`insert into audit_log (at, actor_type, actor_id, actor_label, action, entity, entity_id, data)
          values (${a.createdAt}, 'staff', ${receptionId}, 'Demo – Recepció (reception)', 'appointment.create', 'appointment', ${a.id},
            ${json({ source: "admin", staffId: a.staffId, startsAt: a.startsAt.toISOString() })})`;
      } else {
        await q(tx)`insert into audit_log (at, actor_type, actor_label, action, entity, entity_id, data, ip)
          values (${a.createdAt}, 'customer', ${a.customer.name}, 'appointment.create', 'appointment', ${a.id},
            ${json({ staffId: a.staffId, startsAt: a.startsAt.toISOString(), services: a.serviceIds, source: "online" })}, '198.51.100.10')`;
      }
      if (cancelled && cancelledAt) {
        await q(tx)`insert into audit_log (at, actor_type, actor_id, actor_label, action, entity, entity_id, data)
          values (${cancelledAt}, ${a.source === "admin" ? "staff" : "customer"}, ${a.source === "admin" ? receptionId : null},
            ${a.source === "admin" ? "Demo – Recepció (reception)" : a.customer.name}, ${a.source === "admin" ? "appointment.status" : "appointment.cancel"},
            'appointment', ${a.id}, ${json(a.source === "admin" ? { from: "booked", to: "cancelled" } : { via: "manage_link" })})`;
      } else if (a.status === "completed" || a.status === "no_show" || a.status === "confirmed" || a.status === "arrived") {
        const at = a.status === "confirmed" ? new Date(Math.min(now.getTime() - 3_600_000, a.createdAt.getTime() + 3 * 3_600_000)) : new Date(Math.min(now.getTime(), a.endsAt.getTime() + 5 * 60_000));
        await q(tx)`insert into audit_log (at, actor_type, actor_id, actor_label, action, entity, entity_id, data)
          values (${at}, 'staff', ${receptionId}, 'Demo – Recepció (reception)', 'appointment.status', 'appointment', ${a.id},
            ${json({ from: a.status === "confirmed" ? "booked" : "confirmed", to: a.status })})`;
      }
    }

    await q(tx)`insert into audit_log (at, actor_type, actor_id, actor_label, action, entity, entity_id)
      values (${new Date(now.getTime() - 26 * 3_600_000)}, 'staff', ${DEMO_OWNER_ID}, ${ownerLabel}, 'auth.login', 'staff_user', ${DEMO_OWNER_ID})`;
  });
}
