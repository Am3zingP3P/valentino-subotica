import type { NextRequest } from "next/server";
import { isDemoMode, getDb } from "@/lib/db";
import { safeEqual } from "@/lib/booking/security";
import { claimDueReminders, releaseReminder } from "@/lib/booking/reminders";
import { siteOrigin } from "@/lib/booking/urls";
import { sendBookingEmail } from "@/lib/email/booking";
import { emailEnabled } from "@/lib/email/send";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Sends reminder e-mails for appointments starting within REMINDER_HOURS_BEFORE (default 24 h).
 * Protected by CRON_SECRET (Vercel Cron sends "Authorization: Bearer <CRON_SECRET>").
 * Idempotent: an appointment is claimed before sending and released again only if the send fails.
 */
export async function GET(request: NextRequest) {
  // Demo mode: in-memory fake data, e-mails are never sent — nothing to do (and no CRON_SECRET needed).
  if (isDemoMode()) return Response.json({ ok: true, skipped: "demo mode", sent: 0 });
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (!emailEnabled()) return Response.json({ ok: true, skipped: "RESEND_API_KEY not set", sent: 0 });
  const db = await getDb();
  if (!db) return Response.json({ ok: true, skipped: "no database", sent: 0 });

  const due = await claimDueReminders(db);
  const origin = siteOrigin(request.headers);
  let sent = 0;
  let failed = 0;
  for (const r of due) {
    const result = await sendBookingEmail("reminder", r, origin);
    if (result && result.sent) sent++;
    else {
      failed++;
      await releaseReminder(db, r.id);
    }
  }
  return Response.json({ ok: true, due: due.length, sent, failed });
}
