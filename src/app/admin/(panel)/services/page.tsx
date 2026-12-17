import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { loadAdminCatalog } from "@/lib/booking/admin";
import { formatRsd, l10n } from "@/lib/booking/format";
import { CategoryForm } from "@/components/admin/Forms";

export default async function ServicesPage() {
  await requireUser("services.manage");
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const c = await loadAdminCatalog(db);
  const staffCount = (id: string) => c.staff.filter((m) => m.serviceIds.includes(id)).length;
  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">{t("services.title")}</h1>
        <span className="adm-spacer" />
        <Link className="adm-btn adm-btn--saffron" href="/admin/services/new">
          + {t("services.new")}
        </Link>
      </div>
      {c.services.some((s) => s.isSample) ? <p className="adm-msg adm-msg--info" style={{ marginBottom: "1rem" }}>{t("services.sampleNote")}</p> : null}
      {c.departments.map((d) => (
        <section key={d.id} style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ margin: "0 0 0.5rem" }}>{l10n(d.name, locale)}</h2>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>{t("services.name")}</th>
                  <th>{t("services.category")}</th>
                  <th>{t("services.duration")}</th>
                  <th>{t("services.price")}</th>
                  <th>{t("services.staff")}</th>
                  <th>{t("services.active")}</th>
                </tr>
              </thead>
              <tbody>
                {c.services
                  .filter((s) => s.department === d.id)
                  .map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link href={`/admin/services/${s.id}`}>{l10n(s.name, locale)}</Link>
                        {s.isSample ? <span className="adm-pill" style={{ marginLeft: 6 }}>{t("common.sample")}</span> : null}
                        {s.requiresConsultation ? <><br /><span className="adm-muted">{t("services.consultation")}</span></> : null}
                      </td>
                      <td>{l10n(c.categories.find((x) => x.id === s.categoryId)?.name, locale)}</td>
                      <td>
                        {t("common.minutes", { count: s.durationMin })}
                        {s.bufferMin ? <span className="adm-muted"> +{s.bufferMin}</span> : null}
                      </td>
                      <td>{s.priceRsd == null ? t("common.onConsultation") : s.priceFrom ? t("common.from", { price: formatRsd(s.priceRsd, locale) }) : formatRsd(s.priceRsd, locale)}</td>
                      <td>{staffCount(s.id)}</td>
                      <td>{s.active ? t("common.yes") : <span className="adm-pill">{t("common.inactive")}</span>}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <div className="adm-card" style={{ maxWidth: "40rem" }}>
        <h2>{t("services.categories")}</h2>
        <p className="adm-hint" style={{ marginBottom: "0.75rem" }}>
          {c.categories.map((x) => l10n(x.name, locale)).join(" · ")}
        </p>
        <CategoryForm />
      </div>
    </>
  );
}
