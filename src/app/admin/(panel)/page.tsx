import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { can, canSeeStaff, requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { listAppointments, listClosures, listTimeOff, loadAdminCatalog } from "@/lib/booking/admin";
import { BOOKING_RULES } from "@/lib/booking/config";
import { addDays, isLocalDate, isoWeekday, todayLocal, utcToLocal } from "@/lib/booking/time";
import { salon } from "@/content/salon";
import { CalendarView, type CalAppointment, type CalData } from "@/components/admin/CalendarView";

type View = "day" | "week" | "month";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  const sp = await searchParams;
  const tz = BOOKING_RULES.timeZone;
  const today = todayLocal(new Date(), tz);
  const view: View = sp.view === "week" || sp.view === "month" ? sp.view : "day";
  const date = typeof sp.date === "string" && isLocalDate(sp.date) ? sp.date : today;
  const staffFilter = typeof sp.staff === "string" ? sp.staff : "";

  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;

  let from = date;
  let to = date;
  if (view === "week") {
    from = addDays(date, 1 - isoWeekday(date));
    to = addDays(from, 6);
  } else if (view === "month") {
    from = `${date.slice(0, 7)}-01`;
    const [y, m] = [Number(date.slice(0, 4)), Number(date.slice(5, 7))];
    to = `${date.slice(0, 7)}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  }

  const catalog = await loadAdminCatalog(db);
  const visibleStaff = catalog.staff.filter((m) => m.active && canSeeStaff(user, m.id));
  const filtered = staffFilter && visibleStaff.some((m) => m.id === staffFilter) ? visibleStaff.filter((m) => m.id === staffFilter) : visibleStaff;
  const [appointments, timeOff, closures] = await Promise.all([
    listAppointments(db, user, { from, to, staffId: staffFilter || null }),
    listTimeOff(db, user, { from, to }),
    listClosures(db),
  ]);

  const enrich = (iso: string) => utcToLocal(new Date(iso), tz);
  const data: CalData = {
    view,
    date,
    today,
    from,
    to,
    staffFilter,
    canExport: can(user, "export"),
    canViewCustomers: can(user, "customers.view"),
    canCreate: can(user, "appointments.manage") || (can(user, "appointments.own") && !!user.staffId),
    staff: filtered.map((m) => ({ id: m.id, name: m.displayName.hu, role: m.role, actionable: can(user, "appointments.manage") || user.staffId === m.id })),
    allStaff: visibleStaff.map((m) => ({ id: m.id, name: m.displayName.hu })),
    appointments: appointments.map((a): CalAppointment => {
      const s = enrich(a.startsAt);
      const e = enrich(a.endsAt);
      return { ...a, date: s.date, startMin: s.minutes, endMin: e.date === s.date ? e.minutes : 24 * 60 };
    }),
    timeOff: timeOff.map((o) => {
      const s = enrich(o.startsAt);
      const e = enrich(o.endsAt);
      return { ...o, startDate: s.date, startMin: s.minutes, endDate: e.date, endMin: e.minutes };
    }),
    hours: catalog.workingHours.filter((h) => filtered.some((m) => m.id === h.staffId)),
    closures: closures.filter((c) => c.date >= from && c.date <= to).map((c) => ({ date: c.date, closed: c.closed, open: c.open_time, close: c.close_time })),
    salonHours: salon.openingHours.map((h) => ({ ...h })),
    denied: sp.denied === "1",
  };
  return <CalendarView data={data} />;
}
