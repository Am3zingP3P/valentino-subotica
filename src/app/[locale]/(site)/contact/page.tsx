import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { buildMetadata } from "@/lib/seo/metadata";
import { JsonLd, hairSalonJsonLd } from "@/lib/seo/jsonld";
import { Section, Container } from "@/components/ui/Section";
import { LinkButton, AnchorButton } from "@/components/ui/Button";
import { PhoneIcon } from "@/components/ui/Icons";
import { LocationBlock, PageHero } from "@/components/site/blocks";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/contact" });
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("site.contactPage");
  const tc = await getTranslations("common.cta");

  return (
    <>
      <JsonLd data={hairSalonJsonLd(locale as Locale)} />
      <PageHero tone="saffron" title={t("title")} lead={t("lead")} />

      <Section tone="green" grain aria-label={t("title")}>
        <Container>
          <LocationBlock headingId="contact-address" asPage />
        </Container>
      </Section>

      <Section tone="ivory">
        <Container className="contact-cards">
          <div className="contact-card surface-butter">
            <h2 className="t-d2">{t("bookTitle")}</h2>
            <p className="t-muted">{t("bookBody")}</p>
            <LinkButton href="/book" size="lg">
              {tc("book")}
            </LinkButton>
          </div>
          <div className="contact-card surface-espresso">
            <h2 className="t-d2">{t("callTitle")}</h2>
            <p className="t-muted">{t("callBody")}</p>
            <AnchorButton href={`tel:${salon.phone.e164}`} size="lg">
              <PhoneIcon className="btn-icon" />
              {salon.phone.display}
            </AnchorButton>
          </div>
        </Container>
      </Section>
    </>
  );
}
