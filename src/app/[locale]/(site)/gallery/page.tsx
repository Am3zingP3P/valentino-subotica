import "@/components/site/pages/pages.css";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { buildMetadata } from "@/lib/seo/metadata";
import { galleryOrder, salonImage } from "@/components/site/salon-images";
import { GalleryGrid, type GalleryPhoto } from "@/components/site/GalleryGrid";
import { PageIntro } from "@/components/site/pages/PageIntro";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/gallery" });
}

/** Gallery: dark masonry of mono photos, colour on hover/tap, full-screen viewer. */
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
    };
  });

  return (
    <>
      <PageIntro
        tag={t("galleryPage.tag")}
        first={t("galleryPage.title1")}
        second={t("galleryPage.title2")}
        lead={t("galleryPage.lead")}
      />
      <section className="world-dark" style={{ paddingBottom: "var(--space-section)" }} aria-label={t("galleryPage.tag")}>
        <div className="container-v">
          <GalleryGrid photos={photos} />
        </div>
      </section>
    </>
  );
}
