import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { getCustomer } from "@/lib/booking/admin";
import { formatInstant, formatRsd, l10n } from "@/lib/booking/format";
import { formatPhone } from "@/lib/booking/phone";
import { CustomerEditor } from "@/components/admin/Forms";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("customers.view");
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await getCustomer(db, id);
  if (!data) notFound();
  const { customer, history } = data;
  return (
    <>
      <div className="adm-head">
        <Link className="adm-btn adm-btn--ghost adm-btn--sm" href="/admin/customers">
          ← {t("common.back")}
        </Link>
        <h1 className="adm-title">{customer.name}</h1>
      </div>
      <div className="adm-grid2">
        <div className="adm-card">
          <dl className="adm-dl">
            <dt>{t("customers.phone")}</dt>
            <dd>
              <a href={`tel:${customer.phone}`}>{formatPhone(customer.phone)}</a>
            </dd>
            <dt>{t("customers.email")}</dt>
            <dd>{customer.email ? <a href={`mailto:${customer.email}`}>{customer.email}</a> : "—"}</dd>
            <dt>{t("customers.language")}</dt>
            <dd>{customer.locale.toUpperCase()}</dd>
            <dt>{t("customers.since")}</dt>
            <dd>{formatInstant(new Date(customer.created_at).toISOString(), locale, { dateStyle: "medium" })}</dd>
            <dt>{t("customers.marketing")}</dt>
            <dd>
              {customer.marketing_consent ? t("common.yes") : t("common.no")}
              {customer.marketing_consent && customer.marketing_consent_at
                ? ` (${t("customers.consentSince", { date: formatInstant(new Date(customer.marketing_consent_at).toISOString(), locale, { dateStyle: "medium" }) })})`
                : ""}
            </dd>
          </dl>
          {can(user, "customers.edit") ? (
            <div style={{ marginTop: "1rem" }}>
              <CustomerEditor id={customer.id} notes={customer.notes ?? ""} consent={customer.marketing_consent} />
            </div>
          ) : null}
        </div>
        <div className="adm-card">
          <h2>{t("customers.history")}</h2>
          {history.length === 0 ? (
            <p className="adm-hint">{t("customers.noHistory")}</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <tbody>
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{formatInstant(new Date(h.starts_at).toISOString(), locale)}</td>
                      <td>
                        {h.services.map((s) => l10n(s.name, locale)).join(" + ")}
                        <br />
                        <span className="adm-muted">
                          {l10n(h.staff_name, locale)}
                          {h.total_price_rsd != null ? ` · ${formatRsd(h.total_price_rsd, locale)}` : ""}
                        </span>
                      </td>
                      <td>
                        <span className="adm-pill" data-status={h.status}>
                          {t(`status.${h.status}`)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
