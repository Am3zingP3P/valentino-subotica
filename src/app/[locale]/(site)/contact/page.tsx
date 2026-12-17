import "@/components/site/pages/pages.css";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { buildMetadata } from "@/lib/seo/metadata";
import { JsonLd, hairSalonJsonLd } from "@/lib/seo/jsonld";
import { LinkButton, AnchorButton } from "@/components/ui/Button";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { PhoneIcon, PinIcon } from "@/components/ui/Icons";
import { LiveStatus } from "@/components/motion/LiveStatus";
import { RevealItem } from "@/components/motion/Reveal";
import { HoursTable } from "@/components/site/OpenHours";
import { MapBlock } from "@/components/site/MapBlock";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/contact" });
}

/** Square names as used by the official tourist board (docs/RESEARCH.md #6). */
const SQUARE_NAMES = [
  { lang: "SR", name: "Trg Jakaba i Komora" },
  { lang: "HU", name: "Jakab és Komor tér" },
  { lang: "EN", name: "Jakab and Komor Square" },
];

/** Contact (dark): address headline, live status, Call + Route, hours with today highlighted, click-to-load map. */
export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  setRequestLocale(raw);
  const locale = raw as Locale;
  const t = await getTranslations("site");
  const tc = await getTranslations("common");
  const [streetA, streetB] = splitStreet(salon.address.street);

  return (
    <>
      <JsonLd data={hairSalonJsonLd(locale)} />
      <section data-header-overlay className="world-dark grain pg-hero" aria-labelledby="contact-title">
        <div className="container-v pg-contact-grid">
          <div className="pg-contact-main">
            <SectionTag no="01">{t("contactPage.tag")}</SectionTag>
            <Headline as="h1" id="contact-title" className="pg-h1" first={streetA} second={streetB} reveal waitForIntro />
            <RevealItem delay={250} waitForIntro distance={24}>
              <p className="pg-lead">{t("contactPage.lead")}</p>
            </RevealItem>
            <RevealItem delay={350} waitForIntro distance={24} className="grid gap-6 justify-items-start">
              <LiveStatus />
              <div className="pg-actions">
                <AnchorButton href={`tel:${salon.phone.e164}`} size="lg">
                  <PhoneIcon className="btn-icon" />
                  {tc("cta.call")} · {salon.phone.display}
                </AnchorButton>
                <AnchorButton
                  href={salon.googleDirectionsUrl}
                  variant="secondary"
                  size="lg"
                  external
                  newTabLabel={t("a11y.opensNewTab")}
                >
                  <PinIcon className="btn-icon" />
                  {tc("cta.directions")}
                </AnchorButton>
              </div>
            </RevealItem>
          </div>
          <RevealItem delay={300} waitForIntro className="pg-hours-card">
            <h2 className="tag">
              <span className="tag-dot" aria-hidden="true" />
              {t("contactPage.hoursTag")}
            </h2>
            <HoursTable className="pg-hours" caption={t("contactPage.hoursTag")} />
          </RevealItem>
        </div>
      </section>

      <section className="world-dark" aria-label={t("contactPage.tag")}>
        <div className="container-v">
          <div className="pg-info">
            <div>
              <h2 className="pg-meta">{t("contactPage.phoneLabel")}</h2>
              <a className="pg-info-big t-num" href={`tel:${salon.phone.e164}`}>
                {salon.phone.display}
              </a>
            </div>
            <div>
              <h2 className="pg-meta">{t("contactPage.addressLabel")}</h2>
              <address className="pg-info-big" style={{ fontStyle: "normal" }}>
                {salon.address.street}
                <br />
                {salon.address.postalCode} {salon.address.city[locale]}
              </address>
              <ul className="grid gap-1 t-small t-muted" aria-label={t("contactPage.squareNamesLabel")}>
                {SQUARE_NAMES.map((s) => (
                  <li key={s.lang} lang={s.lang.toLowerCase() === "sr" ? "sr-Latn" : s.lang.toLowerCase()}>
                    <span className="mono" aria-hidden="true" style={{ display: "inline-block", width: "2.5em" }}>
                      {s.lang}
                    </span>
                    {s.name}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="pg-meta">{t("contactPage.bookTitle")}</h2>
              <p className="t-muted">{t("contactPage.bookBody")}</p>
              <LinkButton href="/book">{tc("cta.book")}</LinkButton>
            </div>
          </div>
        </div>
      </section>

      <section className="world-dark section-pad" aria-labelledby="map-title">
        <div className="container-v pg-map-grid">
          <div className="pg-head-main">
            <SectionTag no="02">{t("contactPage.mapTag")}</SectionTag>
            <Headline id="map-title" first={t("contactPage.mapTitle1")} second={t("contactPage.mapTitle2")} reveal />
            <p className="t-muted" style={{ maxWidth: "32em" }}>
              {t("contactPage.mapBody")}
            </p>
          </div>
          <RevealItem>
            <MapBlock />
          </RevealItem>
        </div>
      </section>
    </>
  );
}

/** "Trg Jakaba i Komora 2" → ["Trg Jakaba", "i Komora 2"] for the two-line headline. */
function splitStreet(street: string): [string, string] {
  const m = street.match(/^(\S+\s+\S+)\s+(.+)$/);
  return m ? [m[1], m[2]] : [street, ""];
}
