import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { buildMetadata } from "@/lib/seo/metadata";
import { Section, Container } from "@/components/ui/Section";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Photo } from "@/components/ui/Photo";
import { CtaBand, PageHero } from "@/components/site/blocks";
import { LazyBoombox } from "@/components/site/Lazy3D";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/about" });
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("site.aboutPage");

  return (
    <>
      <PageHero
        tone="saffron"
        title={t("title")}
        media={<Photo id="arch-and-beam" shape="arch" ratio={0.82} eager gilt sizes="(min-width: 1024px) 30vw, min(80vw, 34rem)" className="mx-auto w-[min(100%,34rem)]" />}
      >
        <p className="about-statement rise">{t("statement")}</p>
      </PageHero>

      <Section tone="ivory" aria-labelledby="place-title">
        <Container className="story">
          <div className="story-text">
            <SectionLabel no={1}>{t("placeLabel")}</SectionLabel>
            <h2 id="place-title" className="t-d1">
              {t("placeTitle")}
            </h2>
            <p className="t-lead">{t("placeBody1")}</p>
            <p className="t-lead t-muted">{t("placeBody2")}</p>
          </div>
          <div className="story-media">
            <Photo id="wall-clock" shape="round" ratio={1} gilt sizes="(min-width: 1024px) 26vw, 70vw" className="w-[min(80%,18rem)]" />
          </div>
        </Container>
      </Section>

      <Section tone="green" grain aria-labelledby="rooms-title">
        <Container className="story story--flip">
          <div className="story-text">
            <SectionLabel no={2}>{t("roomsLabel")}</SectionLabel>
            <h2 id="rooms-title" className="t-d1">
              {t("roomsTitle")}
            </h2>
            <p className="t-lead">{t("roomsBody")}</p>
          </div>
          <div className="story-media">
            <div className="dept-hero-media">
              <Photo id="gilded-mirror" shape="arch" ratio={0.72} gilt sizes="(min-width: 1024px) 22vw, 56vw" />
              <Photo id="hood-dryer" shape="arch" ratio={0.62} gilt className="small" sizes="(min-width: 1024px) 12vw, 30vw" />
            </div>
          </div>
        </Container>
      </Section>

      <Section tone="butter" aria-labelledby="regulars-title" className="overflow-x-clip">
        <Container className="story">
          <div className="story-text">
            <SectionLabel no={3}>{t("regularsLabel")}</SectionLabel>
            <h2 id="regulars-title" className="t-d1">
              {t("regularsTitle")}
            </h2>
            <p className="t-lead">{t("regularsBody")}</p>
          </div>
          <figure className="story-media">
            <div className="boombox-stage">
              <Photo id="boombox-shelf" ratio={1.16} gilt sizes="(min-width: 1024px) 26vw, 80vw" />
              <div className="boombox-3d" aria-hidden="true">
                <LazyBoombox />
              </div>
            </div>
            <figcaption className="object-caption text-center">{t("radioCaption")}</figcaption>
          </figure>
        </Container>
      </Section>

      <Section tone="espresso" grain aria-labelledby="atmo-title">
        <Container className="story story--flip">
          <div className="story-text">
            <SectionLabel no={4}>{t("atmosphereLabel")}</SectionLabel>
            <h2 id="atmo-title" className="t-d1">
              {t("atmosphereTitle")}
            </h2>
            <p className="t-lead t-muted">{t("atmosphereBody")}</p>
          </div>
          <div className="story-media">
            <Photo id="people-selfie" shape="arch" ratio={0.75} gilt sizes="(min-width: 1024px) 30vw, 80vw" className="w-[min(100%,26rem)]" />
          </div>
        </Container>
      </Section>

      <CtaBand />
    </>
  );
}
