import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { PasswordForm } from "@/components/admin/Forms";

export default async function AccountPage() {
  const user = await requireUser();
  const t = await getTranslations({ locale: await getAdminLocale(), namespace: "admin" });
  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">{t("account.title")}</h1>
      </div>
      <div className="adm-card" style={{ maxWidth: "32rem" }}>
        <p style={{ marginTop: 0 }}>
          <b>{user.name}</b> · {user.email} · {t(`roles.${user.role}`)}
        </p>
        <h2>{t("account.password")}</h2>
        <PasswordForm />
      </div>
    </>
  );
}
