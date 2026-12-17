"use server";
/**
 * Public booking Server Actions. Thin wrappers: they read the client IP, call the use-case and
 * strip private notification data from the result before it is serialised to the browser.
 */
import { after } from "next/server";
import { headers } from "next/headers";
import { getDbForRequest, journalByToken } from "@/lib/db/demo-journal-server";
import { sendBookingEmail } from "@/lib/email/booking";
import type { CreateBookingResult, ManageResult } from "./public-types";
import { cancelByToken, createBooking, rescheduleByToken, type WithNotify } from "./service";
import { siteOrigin } from "./urls";

async function requestInfo() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
  return { ip, origin: siteOrigin(h) };
}

async function db() {
  try {
    return { db: await getDbForRequest(), failed: false };
  } catch (error) {
    console.error("[booking] database unavailable:", error);
    return { db: null, failed: true };
  }
}

function strip<T extends object>(result: WithNotify<T>): T {
  const { notify: _notify, ...rest } = result as WithNotify<T> & { notify?: unknown };
  return rest as T;
}

export async function createBookingAction(input: unknown): Promise<CreateBookingResult> {
  const { ip, origin } = await requestInfo();
  const conn = await db();
  if (conn.failed) return { ok: false, code: "error" };
  try {
    const result = await createBooking(conn.db, input, { ip });
    if (result.ok) await journalByToken(conn.db, result.manageToken); // demo mode only
    if (result.ok && result.notify && !result.duplicate) {
      const n = result.notify;
      after(() => sendBookingEmail("confirmation", n, origin));
    }
    return strip(result);
  } catch (error) {
    console.error("[booking] createBooking failed:", error);
    return { ok: false, code: "error" };
  }
}

export async function cancelBookingAction(token: string): Promise<ManageResult> {
  const { ip, origin } = await requestInfo();
  const conn = await db();
  if (conn.failed) return { ok: false, code: "error" };
  try {
    const result = await cancelByToken(conn.db, String(token ?? ""), { ip });
    if (result.ok) await journalByToken(conn.db, String(token)); // demo mode only
    if (result.ok && result.notify) {
      const n = result.notify;
      after(() => sendBookingEmail("cancellation", n, origin));
    }
    return strip(result);
  } catch (error) {
    console.error("[booking] cancel failed:", error);
    return { ok: false, code: "error" };
  }
}

export async function rescheduleBookingAction(token: string, target: { date: string; time: string }): Promise<ManageResult> {
  const { ip, origin } = await requestInfo();
  const conn = await db();
  if (conn.failed) return { ok: false, code: "error" };
  try {
    const safeTarget = { date: String(target?.date ?? ""), time: String(target?.time ?? "") };
    const result = await rescheduleByToken(conn.db, String(token ?? ""), safeTarget, { ip });
    if (result.ok) await journalByToken(conn.db, String(token)); // demo mode only
    if (result.ok && result.notify) {
      const n = result.notify;
      after(() => sendBookingEmail("reschedule", n, origin));
    }
    return strip(result);
  } catch (error) {
    console.error("[booking] reschedule failed:", error);
    return { ok: false, code: "error" };
  }
}
