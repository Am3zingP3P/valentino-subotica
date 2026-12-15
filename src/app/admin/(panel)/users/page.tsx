import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { listUsers, loadAdminCatalog } from "@/lib/booking/admin";
import { formatInstant } from "@/lib/booking/format";
import { UserCreateForm, UserRowEditor } from "@/components/admin/Forms";

export default async function UsersPage() {
  await requireUser("users.manage");
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const [users, c] = await Promise.all([listUsers(db), loadAdminCatalog(db)]);
  const staff = c.staff.map((m) => ({ id: m.id, name: m.displayName.hu }));
  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">{t("users.title")}</h1>
      </div>
      <p className="adm-sub">{t("users.intro")}</p>
      <div className="adm-grid2">
        <div>
          {users.map((u) => (
            <div key={u.id} className="adm-card">
              <p style={{ margin: "0 0 0.5rem" }}>
                <b>{u.name}</b> <span className="adm-muted">· {u.email}</span>
                <br />
                <span className="adm-hint">
                  {t("users.lastLogin")}: {u.last_login_at ? formatInstant(new Date(u.last_login_at).toISOString(), locale) : t("users.never")}
                </span>
              </p>
              <UserRowEditor user={{ id: u.id, role: u.role, staffId: u.staff_id, active: u.active }} staff={staff} />
            </div>
          ))}
        </div>
        <div className="adm-card">
          <h2>{t("users.new")}</h2>
          <UserCreateForm staff={staff} />
        </div>
      </div>
    </>
  );
}
