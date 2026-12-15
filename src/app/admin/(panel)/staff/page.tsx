import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { loadAdminCatalog } from "@/lib/booking/admin";
import { l10n } from "@/lib/booking/format";

export default async function StaffPage() {
  const user = await requireUser();
  if (!can(user, "staff.manage")) {
    if (can(user, "staff.ownTime") && user.staffId) redirect(`/admin/staff/${user.staffId}`);
    redirect("/admin?denied=1");
  }
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const c = await loadAdminCatalog(db);
  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">{t("staff.title")}</h1>
        <span className="adm-spacer" />
        <Link className="adm-btn adm-btn--saffron" href="/admin/staff/new">
          + {t("staff.new")}
        </Link>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>{t("staff.name")}</th>
              <th>{t("staff.role")}</th>
              <th>{t("staff.department")}</th>
              <th>{t("staff.services")}</th>
              <th>{t("staff.active")}</th>
              <th>{t("staff.bookable")}</th>
            </tr>
          </thead>
          <tbody>
            {c.staffRows.map((r) => {
              const m = c.staff.find((x) => x.id === r.id)!;
              return (
                <tr key={r.id}>
                  <td>
                    <Link href={`/admin/staff/${r.id}`}>{m.displayName.hu}</Link>
                    {m.isSample ? <span className="adm-pill" style={{ marginLeft: 6 }}>{t("common.sample")}</span> : null}
                  </td>
                  <td>{l10n(m.role, locale)}</td>
                  <td>{m.department === "both" ? t("staff.both") : t(`departments.${m.department}`)}</td>
                  <td>{m.serviceIds.length}</td>
                  <td>{r.active ? t("common.yes") : t("common.no")}</td>
                  <td>{r.bookable_online ? t("common.yes") : t("common.no")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
