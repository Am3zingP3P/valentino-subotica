import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, sql } from "@/lib/db";
import { syncDemoJournal } from "@/lib/db/demo-journal-server";
import { can, type Capability, type Role, type SessionUser } from "./permissions";
import { SESSION_COOKIE, sessionKey, verifySession } from "./session";

export * from "./permissions";

/** Current admin user (verified JWT + live DB row), or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb().catch(() => null);
  if (!db) return null;
  await syncDemoJournal(db); // demo mode: bring the presenter's own bookings onto this instance first
  const key = await sessionKey(db);
  if (!key.ok) return null;
  const payload = await verifySession(key.key, token);
  if (!payload) return null;
  const [row] = await db.query<{ id: string; email: string; name: string; role: Role; staff_id: string | null; locale: SessionUser["locale"]; active: boolean; session_version: number }>(
    sql`select id, email, name, role, staff_id, locale, active, session_version from staff_users where id = ${payload.sub}`,
  );
  if (!row || !row.active || row.session_version !== payload.sv) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role, staffId: row.staff_id, locale: row.locale };
});

/** For pages: redirect to the login page when signed out; to the calendar when the capability is missing. */
export async function requireUser(cap?: Capability): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (cap && !can(user, cap)) redirect("/admin?denied=1");
  return user;
}

export class AuthError extends Error {
  constructor(readonly code: "unauthenticated" | "forbidden") {
    super(code);
  }
}

/** For Server Actions / route handlers: throws AuthError instead of redirecting. */
export async function assertUser(cap?: Capability): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("unauthenticated");
  if (cap && !can(user, cap)) throw new AuthError("forbidden");
  return user;
}
