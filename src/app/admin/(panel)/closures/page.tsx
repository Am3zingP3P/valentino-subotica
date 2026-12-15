import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { listClosures } from "@/lib/booking/admin";
import { formatDateLong, weekdayNames } from "@/lib/booking/format";
import { salon } from "@/content/salon";
import { ClosureForm, DeleteClosureButton } from "@/components/admin/Forms";

export default async function ClosuresPage() {
  await requireUser("closures.manage");
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const rows = await listClosures(db);
  const names = weekdayNames(locale, "long");
  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">{t("closures.title")}</h1>
      </div>
      <p className="adm-sub">{t("closures.intro")}</p>
      <div className="adm-grid2">
        <div className="adm-card">
          {rows.length === 0 ? (
            <p className="adm-hint">{t("closures.empty")}</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>{formatDateLong(r.date, locale)}</td>
                      <td>
                        {r.closed ? t("closures.closed") : `${r.open_time}–${r.close_time}`}
                        {r.note ? <><br /><span className="adm-muted">{r.note}</span></> : null}
                      </td>
                      <td>
                        <DeleteClosureButton id={r.id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h2 style={{ marginTop: "1.25rem" }}>{t("closures.weekly")}</h2>
          <dl className="adm-dl">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const h = salon.openingHours.find((x) => x.day === d);
              return [<dt key={`t${d}`}>{names[d - 1]}</dt>, <dd key={`d${d}`}>{h ? `${h.open}–${h.close}` : t("calendar.closed")}</dd>];
            })}
          </dl>
        </div>
        <div className="adm-card">
          <ClosureForm />
        </div>
      </div>
    </>
  );
}
