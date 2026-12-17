import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { AppPathname as AnyPathname, Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { weekRows } from "./hours";
import { ArrowIcon, PhoneIcon } from "@/components/ui/Icons";
import { SectionTag } from "@/components/ui/SectionTag";
import { LiveStatus } from "@/components/motion/LiveStatus";
import { Wordmark } from "@/components/motion/Wordmark";

type AppPathname = Exclude<AnyPathname, "/book/manage/[token]">;

// Team stays out until names/roles/consent are confirmed.
const EXPLORE: { href: AppPathname; key: string }[] = [
  { href: "/men", key: "men" },
  { href: "/women", key: "women" },
  { href: "/services", key: "services" },
  { href: "/gallery", key: "gallery" },
  { href: "/about", key: "about" },
  { href: "/contact", key: "contact" },
  { href: "/book", key: "book" },
];

/** Footer (skill §Components): ink, rounded top corners, link columns, live hours, giant wordmark at 5 %. */
export async function SiteFooter() {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("site");
  const tn = await getTranslations("common.nav");
  const td = await getTranslations("common.days");
  const th = await getTranslations("common.hours");
  const tc = await getTranslations("common.chrome");
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer world-dark">
      <div className="container-v footer-top">
        <div className="footer-cta">
          <SectionTag>
            {salon.name} · {salon.address.city[locale]}
          </SectionTag>
          <p className="footer-lead">{t("footer.lead")}</p>
          <div className="footer-actions">
            <Link href="/book" className="btn btn-primary">
              {tn("book")}
              <ArrowIcon className="btn-arrow" />
            </Link>
            <a className="btn btn-secondary" href={`tel:${salon.phone.e164}`}>
              <PhoneIcon className="btn-icon" />
              {salon.phone.display}
            </a>
          </div>
        </div>

        <div className="footer-cols">
          <div className="footer-col">
            <h2 className="footer-title mono">{t("footer.visit")}</h2>
            <address className="not-italic">
              {salon.address.street}
              <br />
              {salon.address.postalCode} {salon.address.city[locale]}
              <br />
              {salon.address.country[locale]}
            </address>
            <p className="footer-col-links">
              <a className="link" href={`tel:${salon.phone.e164}`}>
                {salon.phone.display}
              </a>
              <a className="link" href={salon.googleDirectionsUrl} target="_blank" rel="noopener noreferrer">
                {t("footer.directions")}
                <span className="sr-only"> {t("a11y.opensNewTab")}</span>
              </a>
            </p>
          </div>

          <div className="footer-col">
            <h2 className="footer-title mono">{tc("hours")}</h2>
            <LiveStatus variant="full" showClock={false} className="footer-status" />
            <dl className="footer-hours">
              {weekRows().map((r) => (
                <div key={r.day}>
                  <dt>{td(String(r.day))}</dt>
                  <dd className="mono">
                    {r.open && r.close ? t("contactInfo.timeRange", { open: r.open, close: r.close }) : th("closed")}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <nav className="footer-col" aria-label={t("a11y.footerNav")}>
            <h2 className="footer-title mono">{t("footer.explore")}</h2>
            <ul className="footer-links">
              {EXPLORE.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="footer-link">
                    {tn(l.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      <div className="container-v footer-wordmark">
        <Wordmark fit />
      </div>

      <div className="container-v footer-bottom">
        <p className="mono">{t("footer.rights", { year })}</p>
        <nav aria-label={t("a11y.legalNav")}>
          <ul className="footer-legal">
            <li>
              <Link href="/privacy" className="link">
                {t("footer.privacy")}
              </Link>
            </li>
            <li>
              <Link href="/cookies" className="link">
                {t("footer.cookies")}
              </Link>
            </li>
            <li>
              <Link href="/terms" className="link">
                {t("footer.terms")}
              </Link>
            </li>
          </ul>
        </nav>
        {salon.sampleContent ? <p className="footer-note">{t("footer.sampleNote")}</p> : null}
      </div>
    </footer>
  );
}
