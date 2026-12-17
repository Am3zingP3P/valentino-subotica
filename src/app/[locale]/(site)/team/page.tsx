import "@/components/site/pages/pages.css";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { buildMetadata } from "@/lib/seo/metadata";
import { SectionTag } from "@/components/ui/SectionTag";
import { Headline } from "@/components/ui/Headline";
import { LinkButton } from "@/components/ui/Button";
import { RevealItem } from "@/components/motion/Reveal";
import { ArchLines } from "@/components/site/pages/Ornaments";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  // hidden from navigation until names, roles and consent exist: keep the route, keep it out of search
  return buildMetadata({ locale, page: "/team", noindex: true });
}

/** Team: a quiet notice until the salon confirms names, roles and publication consent. No invented people. */
export default async function TeamPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("site.teamPage");
  const tn = await getTranslations("common");

  return (
    <section data-header-overlay className="world-dark grain pg-hero pg-notice" aria-labelledby="team-title">
      <ArchLines className="pg-notice-arch" />
      <div className="container-v">
        <div className="pg-notice-inner">
          <SectionTag no="01">{t("tag")}</SectionTag>
          <Headline as="h1" id="team-title" className="pg-h1" first={t("title1")} second={t("title2")} reveal waitForIntro />
          <RevealItem delay={250} waitForIntro distance={24}>
            <p className="pg-lead">{t("body")}</p>
          </RevealItem>
          <RevealItem delay={350} waitForIntro distance={24} className="pg-actions">
            <LinkButton href="/book" size="lg">
              {tn("cta.book")}
            </LinkButton>
            <LinkButton href="/men" variant="secondary" size="lg">
              {tn("nav.men")}
            </LinkButton>
            <LinkButton href="/women" variant="secondary" size="lg">
              {tn("nav.women")}
            </LinkButton>
          </RevealItem>
        </div>
      </div>
    </section>
  );
}
