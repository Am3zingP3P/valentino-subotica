import type { NextRequest } from "next/server";
import { getDbForRequest } from "@/lib/db/demo-journal-server";
import { rateLimit } from "@/lib/booking/security";
import { getAvailability } from "@/lib/booking/service";
import type { AvailabilityError, AvailabilityResponse } from "@/lib/booking/public-types";

export const dynamic = "force-dynamic";

/**
 * GET /api/booking/availability?services=a,b&staff=any|<id>&from=YYYY-MM-DD&to=YYYY-MM-DD
 * GET /api/booking/availability?token=<manage token>&from=…&to=…   (reschedule: same services/stylist)
 * Returns only free local start times per day — never any customer data. A hint for the UI; the
 * server re-checks the exact slot inside the booking transaction.
 */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const json = (body: AvailabilityResponse | AvailabilityError, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

  let db = null;
  try {
    db = await getDbForRequest();
  } catch (error) {
    console.error("[availability] database unavailable:", error);
    return json({ ok: false, error: "error" }, 503);
  }
  if (db) {
    const ip = (request.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim().slice(0, 64);
    if (!(await rateLimit(db, `avail:ip:${ip}`, 120, 60))) return json({ ok: false, error: "rate_limited" }, 429);
  }
  const result = await getAvailability(db, {
    serviceIds: (p.get("services") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 6),
    staffId: p.get("staff") ?? "any",
    from: p.get("from") ?? "",
    to: p.get("to") ?? "",
    token: p.get("token") ?? undefined,
  });
  if (!result.ok) return json(result, result.error === "not_found" ? 404 : 400);
  return json({ ...result, connected: db !== null });
}
