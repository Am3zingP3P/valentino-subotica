"use server";
/**
 * Admin Server Actions. Each one authenticates + authorises on the server (assertUser / permission checks
 * inside src/lib/booking/admin.ts) — rendering a form is never treated as a security boundary.
 * Next.js additionally rejects cross-origin action POSTs (Origin/Host check), so these are CSRF-safe.
 */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, isDemoMode, sql, type Db } from "@/lib/db";
import { DEMO_ADMIN, DEMO_OWNER_ID } from "@/lib/db/demo-seed";
import { journalAppointment } from "@/lib/db/demo-journal-server";
import { assertUser, AuthError, getCurrentUser, type Capability, type SessionUser } from "@/lib/auth";
import { ADMIN_LOCALE_COOKIE } from "@/lib/auth/locale";
import { dummyVerify, verifyPassword } from "@/lib/auth/password";
import { SESSION_COOKIE, cookieOptions, sessionKey, signSession } from "@/lib/auth/session";
import { audit, rateLimit, safeEqual } from "@/lib/booking/security";
import * as admin from "@/lib/booking/admin";
import type { AdminResult } from "@/lib/booking/admin";

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}

async function run<T>(cap: Capability | null, fn: (db: Db, user: SessionUser) => Promise<AdminResult<T>>): Promise<AdminResult<T>> {
  try {
    const user = await assertUser(cap ?? undefined);
    const db = await getDb();
    if (!db) return { ok: false, error: "no_database" };
    const result = await fn(db, user);
    if (result.ok) revalidatePath("/admin", "layout");
    return result;
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: error.code === "forbidden" ? "forbidden" : "unauthenticated" };
    console.error("[admin] action failed:", error);
    return { ok: false, error: "generic" };
  }
}

// ---------------------------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------------------------

export type FormState = { error?: string; done?: boolean; email?: string } | undefined;

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!email || !password) return { error: "invalid", email };
  const db = await getDb().catch(() => null);
  if (!db) return { error: "no_database", email };
  const ip = await clientIp();
  const okIp = await rateLimit(db, `login:ip:${ip}`, 20, 900);
  const okEmail = await rateLimit(db, `login:email:${email}`, 8, 900);
  if (!okIp || !okEmail) return { error: "rate_limited", email };
  const key = await sessionKey(db);
  if (!key.ok) return { error: "notConfigured", email };
  const [user] = await db.query<{ id: string; password_hash: string; active: boolean; session_version: number; name: string; role: string }>(
    sql`select id, password_hash, active, session_version, name, role from staff_users where email = ${email}`,
  );
  if (!user || !user.active) {
    await dummyVerify(password);
    return { error: "loginInvalid", email };
  }
  if (!(await verifyPassword(password, user.password_hash))) return { error: "loginInvalid", email };
  const token = await signSession(key.key, { sub: user.id, sv: user.session_version });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions());
  await db.query(sql`update staff_users set last_login_at = now() where id = ${user.id}`);
  await audit(db, { actorType: "staff", actorId: user.id, actorLabel: `${user.name} (${user.role})`, action: "auth.login", entity: "staff_user", entityId: user.id, ip });
  redirect("/admin");
}

/**
 * Logout revokes the session on the server: bumping session_version invalidates every token issued for this
 * account (this device and any copied/stolen cookie). Exception: the shared demo owner in demo mode — there only
 * the cookie is removed, so one visitor logging out does not sign out everyone else watching the demo.
 */
export async function logoutAction() {
  const jar = await cookies();
  if (jar.get(SESSION_COOKIE)?.value) {
    const user = await getCurrentUser().catch(() => null);
    const db = user ? await getDb().catch(() => null) : null;
    if (user && db && !(isDemoMode() && user.id === DEMO_OWNER_ID)) {
      await db.query(sql`update staff_users set session_version = session_version + 1, updated_at = now() where id = ${user.id}`);
      await audit(db, { actorType: "staff", actorId: user.id, actorLabel: `${user.name} (${user.role})`, action: "auth.logout", entity: "staff_user", entityId: user.id, ip: await clientIp() }).catch(() => {});
    }
  }
  jar.delete(SESSION_COOKIE);
  redirect("/admin/login");
}

/** Demo mode only: one-click sign-in as the seeded demo owner (no password). Refused outside demo mode. */
export async function enterDemoAction(): Promise<FormState> {
  if (!isDemoMode()) return { error: "forbidden" };
  const db = await getDb().catch(() => null);
  if (!db) return { error: "no_database" };
  const key = await sessionKey(db);
  if (!key.ok) return { error: "notConfigured" };
  // Self-heal if a visitor deactivated / demoted the demo owner on this instance.
  const [user] = await db.query<{ id: string; session_version: number }>(
    sql`update staff_users set active = true, role = 'owner', updated_at = now() where id = ${DEMO_OWNER_ID} returning id, session_version`,
  );
  if (!user) return { error: "generic" };
  (await cookies()).set(SESSION_COOKIE, await signSession(key.key, { sub: user.id, sv: user.session_version }), cookieOptions());
  await db.query(sql`update staff_users set last_login_at = now() where id = ${user.id}`);
  await audit(db, { actorType: "staff", actorId: user.id, actorLabel: `${DEMO_ADMIN.name} (owner)`, action: "auth.login", entity: "staff_user", entityId: user.id, data: { demo: true }, ip: await clientIp() });
  redirect("/admin");
}

export async function setupOwnerAction(_prev: FormState, form: FormData): Promise<FormState> {
  if (isDemoMode()) return { error: "alreadyDone" };
  const expected = process.env.ADMIN_SETUP_TOKEN;
  if (!expected || expected.length < 12) return { error: "setupNotConfigured" };
  const db = await getDb().catch(() => null);
  if (!db) return { error: "no_database" };
  const ip = await clientIp();
  if (!(await rateLimit(db, `setup:ip:${ip}`, 10, 900))) return { error: "rate_limited" };
  if (!safeEqual(String(form.get("token") ?? ""), expected)) return { error: "invalidToken" };
  if (await admin.ownerExists(db)) return { error: "alreadyDone" };
  const result = await admin.createUser(
    db,
    null,
    { email: String(form.get("email") ?? ""), name: String(form.get("name") ?? ""), password: String(form.get("password") ?? ""), role: "owner" },
    ip,
  );
  return result.ok ? { done: true } : { error: result.error };
}

export async function setAdminLocaleAction(locale: string) {
  const value = locale === "sr" || locale === "en" ? locale : "hu";
  (await cookies()).set(ADMIN_LOCALE_COOKIE, value, { path: "/admin", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  revalidatePath("/admin", "layout");
}

// ---------------------------------------------------------------------------------------------
// Appointments
// ---------------------------------------------------------------------------------------------

/** Demo mode only: record the appointment in the browser's journal cookie after a successful change. */
function journaled<T>(id: () => string | null | undefined, fn: (db: Db, user: SessionUser) => Promise<AdminResult<T>>) {
  return async (db: Db, user: SessionUser) => {
    const result = await fn(db, user);
    if (result.ok) await journalAppointment(db, id() ?? (result.value as { id?: string } | undefined)?.id);
    return result;
  };
}

export async function setStatusAction(id: string, status: string) {
  return run(null, journaled(() => String(id), (db, user) => admin.setAppointmentStatus(db, user, String(id), String(status))));
}

export async function rescheduleAction(id: string, target: { date: string; time: string; staffId: string }) {
  return run(null, journaled(() => String(id), (db, user) => admin.rescheduleAppointment(db, user, String(id), { date: String(target.date), time: String(target.time), staffId: String(target.staffId) })));
}

export async function saveNoteAction(id: string, note: string) {
  return run(null, (db, user) => admin.saveInternalNote(db, user, String(id), String(note ?? "")));
}

export async function freeTimesAction(serviceIds: string[], staffId: string, date: string): Promise<string[]> {
  const r = await run<string[]>(null, async (db) => ({ ok: true, value: await admin.adminFreeTimes(db, (serviceIds ?? []).map(String).slice(0, 4), String(staffId), String(date)) }));
  return r.ok ? r.value ?? [] : [];
}

export async function createManualBookingAction(input: admin.ManualBookingInput) {
  return run(null, journaled(() => null, (db, user) => admin.createManualBooking(db, user, input)));
}

// ---------------------------------------------------------------------------------------------
// Customers, catalog, staff, closures, users
// ---------------------------------------------------------------------------------------------

export async function updateCustomerAction(id: string, data: { notes: string; marketingConsent: boolean }) {
  return run("customers.edit", (db, user) => admin.updateCustomer(db, user, String(id), { notes: String(data.notes ?? ""), marketingConsent: data.marketingConsent === true }));
}

export async function saveServiceAction(input: admin.ServiceInput) {
  return run("services.manage", (db, user) => admin.saveService(db, user, input));
}

export async function deleteServiceAction(id: string) {
  return run("services.manage", (db, user) => admin.deleteService(db, user, String(id)));
}

export async function saveCategoryAction(input: { department: "men" | "women"; name: { hu: string; sr: string; en: string }; sort: number }) {
  return run("services.manage", (db, user) => admin.saveCategory(db, user, input));
}

export async function saveStaffAction(input: admin.StaffInput) {
  return run("staff.manage", (db, user) => admin.saveStaff(db, user, input));
}

export async function saveHoursAction(staffId: string, days: admin.DayHours[]) {
  return run("staff.manage", (db, user) => admin.saveWorkingHours(db, user, String(staffId), days));
}

export async function addTimeOffAction(input: { staffId: string; startDate: string; startTime: string; endDate: string; endTime: string; reason?: string }) {
  return run(null, (db, user) => admin.addTimeOff(db, user, input));
}

export async function deleteTimeOffAction(id: string) {
  return run(null, (db, user) => admin.deleteTimeOff(db, user, String(id)));
}

export async function saveClosureAction(input: { date: string; closed: boolean; open?: string; close?: string; note?: string }) {
  return run("closures.manage", (db, user) => admin.saveClosure(db, user, input));
}

export async function deleteClosureAction(id: string) {
  return run("closures.manage", (db, user) => admin.deleteClosure(db, user, String(id)));
}

export async function createUserAction(input: { email: string; name: string; password: string; role: "owner" | "reception" | "stylist"; staffId?: string | null }) {
  return run("users.manage", (db, user) => admin.createUser(db, user, input));
}

export async function updateUserAction(id: string, input: { role: "owner" | "reception" | "stylist"; staffId: string | null; active: boolean }) {
  return run("users.manage", (db, user) => admin.updateUser(db, user, String(id), input));
}

export async function setPasswordAction(id: string | null, password: string) {
  return run(null, async (db, user) => {
    const target = id ?? user.id;
    const result = await admin.setPassword(db, user, target, String(password ?? ""));
    if (result.ok && target === user.id) {
      // Other devices are signed out (session_version bump); keep this one signed in with a fresh token.
      const key = await sessionKey(db);
      const [row] = await db.query<{ session_version: number }>(sql`select session_version from staff_users where id = ${user.id}`);
      if (key.ok && row) (await cookies()).set(SESSION_COOKIE, await signSession(key.key, { sub: user.id, sv: row.session_version }), cookieOptions());
    }
    return result;
  });
}
