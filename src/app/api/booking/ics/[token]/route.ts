import type { NextRequest } from "next/server";
import { getDbForRequest } from "@/lib/db/demo-journal-server";
import { getBookingByToken } from "@/lib/booking/service";
import { sha256 } from "@/lib/booking/security";
import { siteOrigin } from "@/lib/booking/urls";
import { icsForBooking } from "@/lib/email/booking";

export const dynamic = "force-dynamic";

/** Calendar file for the booking behind an (unguessable) manage token. */
export async function GET(request: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  let db = null;
  try {
    db = await getDbForRequest();
  } catch {
    return new Response("Service unavailable", { status: 503 });
  }
  const booking = await getBookingByToken(db, token);
  if (!booking) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const ics = icsForBooking(booking, sha256(token).slice(0, 32), siteOrigin(request.headers), token);
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="valentino-${booking.date}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
