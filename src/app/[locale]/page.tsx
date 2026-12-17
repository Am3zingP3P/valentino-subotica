import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { getCatalog } from "@/lib/catalog";
import { buildMetadata } from "@/lib/seo/metadata";
import { JsonLd, hairSalonJsonLd } from "@/lib/seo/jsonld";
import { PageTransition } from "@/components/site/PageTransition";
import { salonMonoData } from "@/components/site/salon-images-mono.generated";
import { ArchPassage } from "@/components/home/ArchPassage";
import { Hero } from "@/components/site/home/Hero";
import { Departments } from "@/components/site/home/Departments";
import { ServicesPreview } from "@/components/site/home/ServicesPreview";
import { InsideSalon } from "@/components/site/home/InsideSalon";
import { Numbers } from "@/components/site/home/Numbers";
import { Visit } from "@/components/site/home/Visit";
import { FinalCta } from "@/components/site/home/FinalCta";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/" });
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("site.home.arch");
  const ti = await getTranslations("site.images");
  const catalog = await getCatalog();

  return (
    <PageTransition>
      <JsonLd data={hairSalonJsonLd(locale as Locale)} />
      <Hero />
      <ArchPassage
        id="arch"
        tag={`02 · ${t("tag")}`}
        heading={t("heading")}
        beats={(["front", "beam", "back"] as const).map((k) => ({
          kicker: t(`${k}.kicker`),
          title: t(`${k}.title`),
          body: t(`${k}.body`),
        }))}
        fallbackImage={{
          src: salonMonoData["people-under-arch-wide"].monoSrc,
          alt: ti("people-under-arch-wide"),
        }}
      />
      <Departments catalog={catalog} />
      <ServicesPreview catalog={catalog} />
      <InsideSalon />
      <Numbers />
      <Visit />
      <FinalCta />
    </PageTransition>
  );
}
