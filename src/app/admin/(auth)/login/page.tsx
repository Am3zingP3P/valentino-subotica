import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { ownerExists } from "@/lib/booking/admin";
import { LoginForm } from "@/components/admin/AuthForms";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/admin");
  const t = await getTranslations({ locale: await getAdminLocale(), namespace: "admin" });
  const db = await getDb().catch(() => null);
  const hasOwner = db ? await ownerExists(db) : true;
  return (
    <main className="adm-auth">
      <div className="adm-auth-card">
        <p className="adm-brand">
          <b>Valentino</b>
          <span>{t("brand")}</span>
        </p>
        <h1>{t("login.title")}</h1>
        <p className="adm-sub">{db ? t("login.intro") : t("errors.no_database")}</p>
        {db ? <LoginForm showSetup={!hasOwner} /> : null}
      </div>
    </main>
  );
}
