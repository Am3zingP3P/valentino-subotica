import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { isDemoMode } from "@/lib/db";
import { getDbForRequest } from "@/lib/db/demo-journal-server";
import { getBookingByToken } from "@/lib/booking/service";
import { buildMetadata } from "@/lib/seo/metadata";
import { ManageBooking } from "@/components/booking/ManageBooking";
import { DemoNotice } from "@/components/booking/DemoNotice";
import "@/components/booking/booking.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  // Private page: buildMetadata marks "/book/manage/[token]" noindex and omits canonical/alternates.
  return { ...(await buildMetadata({ locale, page: "/book/manage/[token]", noindex: true })), referrer: "no-referrer" as const };
}

export default async function ManagePage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "booking.manage" });

  let booking = null;
  let unavailable = false;
  try {
    const db = await getDbForRequest();
    if (!db) unavailable = true;
    else booking = await getBookingByToken(db, token);
  } catch (error) {
    console.error("[manage] database unavailable:", error);
    unavailable = true;
  }

  if (booking) return <ManageBooking initial={booking} token={token} demo={isDemoMode()} />;

  return (
    <section className="bk" data-header="cream">
      <div className="bk-wrap">
        {isDemoMode() ? <DemoNotice /> : null}
        <div className="bk-done">
          <p className="bk-eyebrow">
            <span className="bk-dot" aria-hidden="true" />
            {t("eyebrow")}
          </p>
          <h1 className="bk-title">{unavailable ? t("title") : t("notFoundTitle")}</h1>
          <p className="bk-intro">{unavailable ? t("notConnected", { phone: salon.phone.display }) : t("notFound", { phone: salon.phone.display })}</p>
          <div className="bk-actions">
            <a className="bk-btn bk-btn--primary" href={`tel:${salon.phone.e164}`}>
              {salon.phone.display}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
