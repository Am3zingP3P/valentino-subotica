import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { buildMetadata } from "@/lib/seo/metadata";
import { Section, Container } from "@/components/ui/Section";
import { CtaBand, PageHero } from "@/components/site/blocks";
import { galleryOrder, salonImage } from "@/components/site/salon-images";
import { GalleryGrid, type GalleryPhoto } from "@/components/site/GalleryGrid";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/gallery" });
}

const ARCHED = new Set(["people-under-arch", "people-selfie", "studded-chair", "gilded-mirror", "hood-dryer"]);

export default async function GalleryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("site");

  const photos: GalleryPhoto[] = galleryOrder.map((id) => {
    const img = salonImage(id);
    return {
      id,
      src: img.src,
      width: img.width,
      height: img.height,
      category: img.category,
      blurDataURL: img.blurDataURL,
      alt: t(`images.${id}`),
      shape: ARCHED.has(id) ? "arch" : "rect",
    };
  });

  return (
    <>
      <PageHero tone="green" title={t("galleryPage.title")} lead={t("galleryPage.lead")} />
      <Section tone="ivory" aria-label={t("galleryPage.title")}>
        <Container>
          <GalleryGrid photos={photos} />
        </Container>
      </Section>
      <CtaBand />
    </>
  );
}
