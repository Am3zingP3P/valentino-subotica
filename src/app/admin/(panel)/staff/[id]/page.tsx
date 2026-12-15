import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { loadAdminCatalog, upcomingTimeOff, type DayHours, type StaffInput } from "@/lib/booking/admin";
import { l10n } from "@/lib/booking/format";
import { todayLocal } from "@/lib/booking/time";
import { HoursEditor, StaffEditor, TimeOffManager } from "@/components/admin/Forms";

export default async function StaffMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const manage = can(user, "staff.manage");
  if (!manage && !(can(user, "staff.ownTime") && user.staffId === id)) redirect("/admin?denied=1");
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const c = await loadAdminCatalog(db);
  const services = c.services.map((s) => ({ id: s.id, name: l10n(s.name, locale), department: s.department }));

  if (id === "new") {
    if (!manage) redirect("/admin?denied=1");
    const initial: StaffInput = { displayName: "", role: { hu: "", sr: "", en: "" }, bio: { hu: "", sr: "", en: "" }, department: "men", active: true, bookableOnline: true, sort: 50, serviceIds: [] };
    return (
      <>
        <div className="adm-head">
          <Link className="adm-btn adm-btn--ghost adm-btn--sm" href="/admin/staff">← {t("common.back")}</Link>
          <h1 className="adm-title">{t("staff.new")}</h1>
        </div>
        <div className="adm-card" style={{ maxWidth: "44rem" }}>
          <StaffEditor initial={initial} services={services} />
        </div>
      </>
    );
  }

  const m = c.staff.find((x) => x.id === id);
  const row = c.staffRows.find((x) => x.id === id);
  if (!m || !row) notFound();
  const days: DayHours[] = [1, 2, 3, 4, 5, 6, 7].map((day) => {
    const h = c.workingHours.find((x) => x.staffId === id && x.day === day);
    return h ? { day, enabled: true, start: h.start, end: h.end, breaks: h.breaks } : { day, enabled: false, start: "08:00", end: "19:00", breaks: [] };
  });
  const off = (await upcomingTimeOff(db, id)).map((o) => ({ id: o.id, startsAt: new Date(o.starts_at).toISOString(), endsAt: new Date(o.ends_at).toISOString(), reason: o.reason }));
  return (
    <>
      <div className="adm-head">
        {manage ? <Link className="adm-btn adm-btn--ghost adm-btn--sm" href="/admin/staff">← {t("common.back")}</Link> : null}
        <h1 className="adm-title">{m.displayName.hu}</h1>
      </div>
      <div className="adm-grid2">
        <div>
          {manage ? (
            <div className="adm-card">
              <h2>{t("staff.profile")}</h2>
              <StaffEditor
                initial={{ id, displayName: m.displayName.hu, role: m.role, bio: m.bio, department: m.department, active: row.active, bookableOnline: row.bookable_online, sort: m.sort, serviceIds: m.serviceIds }}
                services={services}
              />
            </div>
          ) : null}
          <div className="adm-card">
            <h2>{t("staff.timeOff")}</h2>
            <TimeOffManager staffId={id} items={off} today={todayLocal(new Date(), "Europe/Belgrade")} />
          </div>
        </div>
        {manage ? (
          <div className="adm-card">
            <h2>{t("staff.hours")}</h2>
            <HoursEditor staffId={id} initial={days} />
          </div>
        ) : null}
      </div>
    </>
  );
}
