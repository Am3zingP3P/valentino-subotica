import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDb, isDemoMode } from "@/lib/db";
import { DEMO_ADMIN } from "@/lib/db/demo-seed";
import { getCurrentUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { ownerExists } from "@/lib/booking/admin";
import { DemoAccessPanel, LoginForm } from "@/components/admin/AuthForms";
import { AdminDemoRibbon } from "@/components/admin/AdminShell";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/admin");
  const t = await getTranslations({ locale: await getAdminLocale(), namespace: "admin" });
  const db = await getDb().catch(() => null);
  const hasOwner = db ? await ownerExists(db) : true;
  const demo = isDemoMode() && !!db;
  return (
    <main className="adm-auth">
      {demo ? <AdminDemoRibbon /> : null}
      <div className="adm-auth-card">
        <p className="adm-brand">
          <b>Valentino</b>
          <span>{t("brand")}</span>
        </p>
        <h1>{t("login.title")}</h1>
        <p className="adm-sub">{db ? t("login.intro") : t("errors.no_database")}</p>
        {demo ? <DemoAccessPanel email={DEMO_ADMIN.email} password={DEMO_ADMIN.password} /> : null}
        {db ? <LoginForm showSetup={!hasOwner && !demo} /> : null}
      </div>
    </main>
  );
}
