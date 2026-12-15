import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { AppPathname as AnyPathname, Locale } from "@/i18n/routing";
type AppPathname = Exclude<AnyPathname, "/book/manage/[token]">;
import { salon } from "@/content/salon";
import { weekRows } from "./hours";
import { ArchMark } from "@/components/ui/Icons";

const EXPLORE: { href: AppPathname; key: string }[] = [
  { href: "/men", key: "men" },
  { href: "/women", key: "women" },
  { href: "/services", key: "services" },
  { href: "/team", key: "team" },
  { href: "/gallery", key: "gallery" },
  { href: "/about", key: "about" },
  { href: "/contact", key: "contact" },
  { href: "/book", key: "book" },
];

export async function SiteFooter() {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("site");
  const tn = await getTranslations("common.nav");
  const td = await getTranslations("common.days");
  const th = await getTranslations("common.hours");
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer surface-espresso grain">
      <div className="container-v footer-grid">
        <div className="footer-brand">
          <ArchMark className="footer-mark" />
          <p className="t-d4 footer-lead">{t("footer.lead")}</p>
        </div>

        <div className="footer-col">
          <h2 className="footer-title">{t("footer.visit")}</h2>
          <address className="not-italic">
            {salon.address.street}
            <br />
            {salon.address.postalCode} {salon.address.city[locale]}
            <br />
            {salon.address.country[locale]}
          </address>
          <p className="mt-3">
            <a className="link" href={`tel:${salon.phone.e164}`}>
              {salon.phone.display}
            </a>
          </p>
          <p className="mt-1">
            <a className="link" href={salon.googleDirectionsUrl} target="_blank" rel="noopener noreferrer">
              {t("footer.directions")}
              <span className="sr-only"> {t("a11y.opensNewTab")}</span>
            </a>
          </p>
        </div>

        <div className="footer-col">
          <h2 className="footer-title">{t("contactInfo.hoursTitle")}</h2>
          <dl className="footer-hours">
            {weekRows().map((r) => (
              <div key={r.day}>
                <dt>{td(String(r.day))}</dt>
                <dd>{r.open && r.close ? t("contactInfo.timeRange", { open: r.open, close: r.close }) : th("closed")}</dd>
              </div>
            ))}
          </dl>
        </div>

        <nav className="footer-col" aria-label={t("a11y.footerNav")}>
          <h2 className="footer-title">{t("footer.explore")}</h2>
          <ul className="footer-links">
            {EXPLORE.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="link-sweep">
                  {tn(l.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="container-v">
        <p className="footer-wordmark" aria-hidden="true">
          Valentino
        </p>
      </div>

      <div className="container-v footer-bottom">
        <p>{t("footer.rights", { year })}</p>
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
