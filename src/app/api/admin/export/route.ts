import type { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { assertUser, AuthError } from "@/lib/auth";
import { audit } from "@/lib/booking/security";
import { exportAppointmentsCsv } from "@/lib/booking/admin";
import { diffDays, isLocalDate } from "@/lib/booking/time";

export const dynamic = "force-dynamic";

/** GET /api/admin/export?from=YYYY-MM-DD&to=YYYY-MM-DD → appointments CSV (owner/reception). */
export async function GET(request: NextRequest) {
  try {
    const user = await assertUser("export");
    const db = await getDb();
    if (!db) return new Response("No database", { status: 503 });
    const from = request.nextUrl.searchParams.get("from") ?? "";
    const to = request.nextUrl.searchParams.get("to") ?? "";
    if (!isLocalDate(from) || !isLocalDate(to) || to < from || diffDays(to, from) > 400) return new Response("Invalid range", { status: 400 });
    const csv = await exportAppointmentsCsv(db, user, from, to);
    await audit(db, { actorType: "staff", actorId: user.id, actorLabel: `${user.name} (${user.role})`, action: "export.csv", entity: "appointment", data: { from, to } });
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="valentino-${from}_${to}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthError) return new Response(error.code, { status: error.code === "forbidden" ? 403 : 401 });
    console.error("[export] failed", error);
    return new Response("Error", { status: 500 });
  }
}
