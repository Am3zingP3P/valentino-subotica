import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { listCustomers } from "@/lib/booking/admin";
import { formatInstant } from "@/lib/booking/format";
import { formatPhone } from "@/lib/booking/phone";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser("customers.view");
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const { q = "" } = await searchParams;
  const rows = await listCustomers(db, q.slice(0, 80));
  const fmt = (d: Date | null) => (d ? formatInstant(new Date(d).toISOString(), locale, { dateStyle: "medium", timeStyle: "short" }) : "—");
  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">{t("customers.title")}</h1>
      </div>
      <form className="adm-actions" style={{ marginBottom: "1rem" }} role="search">
        <label className="sr-only" htmlFor="cust-q">
          {t("customers.search")}
        </label>
        <input id="cust-q" className="adm-input" style={{ maxWidth: "26rem" }} name="q" defaultValue={q} placeholder={t("customers.search")} type="search" />
        <button className="adm-btn" type="submit">
          {t("common.search")}
        </button>
      </form>
      {rows.length === 0 ? (
        <p className="adm-hint">{t("customers.empty")}</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>{t("customers.name")}</th>
                <th>{t("customers.phone")}</th>
                <th>{t("customers.email")}</th>
                <th>{t("customers.visits")}</th>
                <th>{t("customers.lastVisit")}</th>
                <th>{t("customers.nextVisit")}</th>
                <th>{t("customers.marketing")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/admin/customers/${c.id}`}>{c.name}</Link>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <a href={`tel:${c.phone}`}>{formatPhone(c.phone)}</a>
                  </td>
                  <td>{c.email ?? "—"}</td>
                  <td>{c.visits}</td>
                  <td>{fmt(c.last_visit)}</td>
                  <td>{fmt(c.next_visit)}</td>
                  <td>{c.marketing_consent ? t("common.yes") : t("common.no")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
