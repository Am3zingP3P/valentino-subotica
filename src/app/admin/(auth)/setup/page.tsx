import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getDb, isDemoMode } from "@/lib/db";
import { getAdminLocale } from "@/lib/auth/locale";
import { ownerExists } from "@/lib/booking/admin";
import { SetupForm } from "@/components/admin/AuthForms";

/** First-owner setup: only while no owner exists AND ADMIN_SETUP_TOKEN is configured (checked again in the action). */
export default async function SetupPage() {
  const t = await getTranslations({ locale: await getAdminLocale(), namespace: "admin" });
  const db = await getDb().catch(() => null);
  const configured = Boolean(process.env.ADMIN_SETUP_TOKEN && process.env.ADMIN_SETUP_TOKEN.length >= 12);
  const done = db ? await ownerExists(db) : false;
  return (
    <main className="adm-auth">
      <div className="adm-auth-card">
        <p className="adm-brand">
          <b>Valentino</b>
          <span>{t("brand")}</span>
        </p>
        <h1>{t("setup.title")}</h1>
        {isDemoMode() ? (
          <>
            <p className="adm-sub">{t("setup.alreadyDone")}</p>
            <p className="adm-msg adm-msg--info">{t("demo.setupNotNeeded")}</p>
            <Link className="adm-btn" href="/admin/login" style={{ width: "100%" }}>
              {t("setup.toLogin")}
            </Link>
          </>
        ) : !db ? (
          <p className="adm-sub">{t("errors.no_database")}</p>
        ) : done ? (
          <>
            <p className="adm-sub">{t("setup.alreadyDone")}</p>
            <Link className="adm-btn" href="/admin/login" style={{ width: "100%" }}>
              {t("setup.toLogin")}
            </Link>
          </>
        ) : !configured ? (
          <p className="adm-sub">{t("setup.notConfigured")}</p>
        ) : (
          <>
            <p className="adm-sub">{t("setup.intro")}</p>
            <SetupForm />
          </>
        )}
      </div>
    </main>
  );
}
