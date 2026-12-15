import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { listAudit } from "@/lib/booking/admin";
import { formatInstant } from "@/lib/booking/format";

export default async function AuditPage() {
  await requireUser("audit.view");
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const rows = await listAudit(db);
  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">{t("audit.title")}</h1>
      </div>
      <p className="adm-sub">{t("audit.intro")}</p>
      {rows.length === 0 ? (
        <p className="adm-hint">{t("audit.empty")}</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>{t("audit.when")}</th>
                <th>{t("audit.who")}</th>
                <th>{t("audit.action")}</th>
                <th>{t("audit.entity")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{formatInstant(new Date(r.at).toISOString(), locale, { dateStyle: "short", timeStyle: "medium" })}</td>
                  <td>{r.actor_type === "customer" ? `${t("audit.customer")}${r.actor_label ? `: ${r.actor_label}` : ""}` : r.actor_type === "system" ? t("audit.system") : r.actor_label}</td>
                  <td>
                    <code>{r.action}</code>
                    {r.data && Object.keys(r.data).length ? (
                      <details>
                        <summary className="adm-hint">JSON</summary>
                        <pre style={{ whiteSpace: "pre-wrap", fontSize: "0.75rem", margin: 0 }}>{JSON.stringify(r.data, null, 1)}</pre>
                      </details>
                    ) : null}
                  </td>
                  <td className="adm-muted">
                    {r.entity}
                    {r.entity_id ? ` · ${r.entity_id.slice(0, 12)}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
