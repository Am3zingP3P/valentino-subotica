import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { getCatalog } from "@/lib/catalog";
import { buildMetadata } from "@/lib/seo/metadata";
import { Section, Container } from "@/components/ui/Section";
import { CtaBand, PageHero } from "@/components/site/blocks";
import { ServicesTabs } from "@/components/site/ServicesTabs";
import { StickyBookBar } from "@/components/site/StickyBookBar";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/services" });
}

export default async function ServicesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("site.servicesPage");
  const tc = await getTranslations("common.preview");
  const catalog = await getCatalog();

  return (
    <>
      <PageHero tone="saffron" title={t("title")} lead={t("lead")}>
        {salon.sampleContent ? <p className="badge rise">{tc("samplePrices")}</p> : null}
      </PageHero>
      <Section tone="ivory" aria-label={t("title")}>
        <Container className="max-w-[60rem]">
          <ServicesTabs
            departments={catalog.departments}
            categories={catalog.categories}
            services={catalog.services.filter((s) => s.active)}
            sample={salon.sampleContent}
          />
        </Container>
      </Section>
      <CtaBand />
      <StickyBookBar />
    </>
  );
}
