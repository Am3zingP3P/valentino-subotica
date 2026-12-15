import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { getCatalog } from "@/lib/catalog";
import { buildMetadata } from "@/lib/seo/metadata";
import { JsonLd, hairSalonJsonLd } from "@/lib/seo/jsonld";
import { Section, Container } from "@/components/ui/Section";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { LinkButton, AnchorButton } from "@/components/ui/Button";
import { Photo } from "@/components/ui/Photo";
import { SampleBadge } from "@/components/ui/Price";
import { ExternalIcon, StarIcon } from "@/components/ui/Icons";
import { salonImage } from "@/components/site/salon-images";
import { LazyHeroMirror } from "@/components/site/Lazy3D";
import { HeroMirrorFallback } from "@/components/three/HeroMirrorFallback";
import { CtaBand, LocationBlock, ServiceRow } from "@/components/site/blocks";
import { PageTransition } from "@/components/site/PageTransition";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/" });
}

const MENU_PICKS = {
  men: ["men-haircut", "men-fade", "men-cut-beard"],
  women: ["women-cut-blowdry", "women-roots", "women-highlights"],
} as const;

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  setRequestLocale(raw);
  const locale = raw as Locale;
  const t = await getTranslations("site");
  const tc = await getTranslations("common");
  const format = await getFormatter();
  const catalog = await getCatalog();

  const rating = format.number(salon.rating.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const asOf = format.dateTime(new Date(`${salon.rating.asOf}T12:00:00Z`), { year: "numeric", month: "long" });
  const heroImg = salonImage("people-under-arch");
  const heroImage = { src: heroImg.src, width: heroImg.width, height: heroImg.height, alt: t("images.people-under-arch") };
  const dept = (id: "men" | "women") => catalog.departments.find((d) => d.id === id)!;
  const pick = (ids: readonly string[]) =>
    ids.map((id) => catalog.services.find((s) => s.id === id && s.active)).filter((s) => s !== undefined);

  return (
    <PageTransition>
      <JsonLd data={hairSalonJsonLd(locale as Locale)} />
      {/* ───────── Hero: the saffron wall, the arch, the gilded mirror ───────── */}
      <Section tone="saffron" top grain pad={false} className="hero" aria-labelledby="hero-title">
        <Container className="hero-grid">
          <div className="hero-text">
            <p className="hero-location rise">{t("home.hero.location")}</p>
            <h1 id="hero-title" className="t-hero hero-title">
              <span className="line">
                <span className="line-inner">{t("home.hero.titleA")}</span>
              </span>
              <span className="line">
                <span className="line-inner t-italic" style={{ ["--d" as string]: "90ms" }}>
                  {t("home.hero.titleB")}
                </span>
              </span>
            </h1>
            <p className="t-lead hero-lead rise" style={{ ["--d" as string]: "220ms" }}>
              {t("home.hero.lead")}
            </p>
            <div className="hero-actions rise" style={{ ["--d" as string]: "300ms" }}>
              <LinkButton href="/book" size="lg">
                {tc("cta.book")}
              </LinkButton>
              <LinkButton href="/services" variant="secondary" size="lg">
                {tc("cta.services")}
              </LinkButton>
            </div>
            <a
              className="hero-rating rise"
              style={{ ["--d" as string]: "380ms" }}
              href={salon.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="hero-stars" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => (
                  <StarIcon key={i} width={15} height={15} />
                ))}
              </span>
              <span>
                <strong>{t("home.hero.rating", { value: rating })}</strong>
                <span className="hero-rating-count">
                  {" "}
                  {t("home.hero.ratingCount", { count: salon.rating.count, date: asOf })}
                </span>
                <ExternalIcon width={15} height={15} className="hero-rating-ext" />
              </span>
              <span className="sr-only">
                {" "}
                {t("home.hero.ratingLink")} {t("a11y.opensNewTab")}
              </span>
            </a>
          </div>

          <div className="hero-stage">
            <div className="hero-arch">
              <div className="hero-arch-reveal" aria-hidden="true" />
              <div className="hero-arch-room">
                <HeroMirrorFallback image={heroImage} sizes="(min-width: 1024px) 34vw, (min-width: 768px) 60vw, 78vw" />
                <LazyHeroMirror image={heroImage} />
              </div>
            </div>
          </div>
        </Container>
      </Section>

      {/* ───────── 01 Two departments ───────── */}
      <Section tone="ivory" aria-labelledby="dept-title" className="departments">
        <Container>
          <div className="section-head">
            <SectionLabel no={1}>{t("home.departments.label")}</SectionLabel>
            <h2 id="dept-title" className="t-d1">
              {t("home.departments.title")}
            </h2>
            <p className="t-lead t-muted">{t("home.departments.intro")}</p>
          </div>
          <ul className="dept-split">
            {(
              [
                { id: "men", href: "/men", img: "barber-in-the-room", pos: "50% 30%", tone: "saffron" },
                { id: "women", href: "/women", img: "arch-and-beam-tall", pos: "50% 50%", tone: "green" },
              ] as const
            ).map((d) => (
              <li key={d.id} className={`dept-card dept-${d.id} surface-${d.tone} grain`}>
                <Link href={d.href} className="dept-link">
                  <div className="dept-mirror">
                    <Photo
                      id={d.img}
                      shape="arch"
                      ratio={0.78}
                      position={d.pos}
                      decorative
                      sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 52vw"
                      className="gilt dept-photo"
                    />
                  </div>
                  <div className="dept-text">
                    <p className="dept-tagline">{dept(d.id).tagline[locale]}</p>
                    <h3 className="t-d1 dept-name">{dept(d.id).name[locale]}</h3>
                    <p className="dept-body">{t(`home.departments.${d.id}.body`)}</p>
                    <span className="link-cta dept-cta">
                      <span className="arch-dot" aria-hidden="true" />
                      <span className="link-cta-text">{t(`home.departments.${d.id}.cta`)}</span>
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </Section>

      {/* ───────── 02 The salon ───────── */}
      <Section tone="butter" aria-labelledby="intro-title" className="intro">
        <Container className="grid-12 intro-grid">
          <div className="intro-text">
            <SectionLabel no={2}>{t("home.intro.label")}</SectionLabel>
            <h2 id="intro-title" className="t-d1">
              {t("home.intro.title")}
            </h2>
            <p className="t-lead">{t("home.intro.body1")}</p>
            <p className="t-lead t-muted">{t("home.intro.body2")}</p>
            <Link href="/about" className="link-cta">
              <span className="arch-dot" aria-hidden="true" />
              <span className="link-cta-text">{t("home.intro.more")}</span>
            </Link>
          </div>
          <ul className="objects" aria-label={t("home.intro.label")}>
            <li className="object object-clock">
              <Photo id="wall-clock" shape="round" ratio={1} sizes="(min-width: 1024px) 200px, 38vw" className="gilt" />
              <p className="object-caption">{t("home.intro.objects.clock")}</p>
            </li>
            <li className="object object-radio">
              <Photo id="boombox-shelf" ratio={1.16} sizes="(min-width: 1024px) 280px, 52vw" className="gilt" />
              <p className="object-caption">{t("home.intro.objects.radio")}</p>
            </li>
            <li className="object object-chair">
              <Photo id="studded-chair" shape="arch" ratio={0.62} sizes="(min-width: 1024px) 200px, 38vw" className="gilt" />
              <p className="object-caption">{t("home.intro.objects.chair")}</p>
            </li>
            <li className="object object-mirror">
              <Photo id="mirror-and-sconce" shape="arch-soft" ratio={0.74} sizes="(min-width: 1024px) 240px, 46vw" className="gilt" />
              <p className="object-caption">{t("home.intro.objects.mirror")}</p>
            </li>
          </ul>
        </Container>
      </Section>

      {/* ───────── 03 From the menu ───────── */}
      <Section tone="ivory" aria-labelledby="menu-title" className="menu-preview">
        <Container>
          <div className="section-head section-head--row">
            <div>
              <SectionLabel no={3}>{t("home.menu.label")}</SectionLabel>
              <h2 id="menu-title" className="t-d1">
                {t("home.menu.title")}
              </h2>
            </div>
            <div className="section-head-aside">
              <p className="t-muted">{t("home.menu.intro")}</p>
              {salon.sampleContent ? <p className="sample-note">{tc("preview.samplePrices")}</p> : null}
            </div>
          </div>
          <div className="menu-cols">
            {(["men", "women"] as const).map((id) => (
              <div key={id} className={`menu-col menu-col-${id}`}>
                <div className="menu-col-head">
                  <h3 className="t-d3">
                    <Link href={id === "men" ? "/men" : "/women"} className="link-sweep">
                      {dept(id).name[locale]}
                    </Link>
                  </h3>
                  {salon.sampleContent ? <SampleBadge /> : null}
                </div>
                <ul className="svc-list">
                  {pick(MENU_PICKS[id]).map((s) => (
                    <ServiceRow key={s.id} service={s} headingLevel={4} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="section-foot">
            <LinkButton href="/services" variant="secondary">
              {t("home.menu.all")}
            </LinkButton>
          </div>
        </Container>
      </Section>

      {/* ───────── 04 The people ───────── */}
      <Section tone="espresso" grain aria-labelledby="people-title" className="people">
        <Container className="grid-12 people-grid">
          <div className="people-photo">
            <Photo id="people-thumbs-up" sizes="(min-width: 1024px) 58vw, 92vw" className="gilt" position="50% 40%" />
          </div>
          <div className="people-text">
            <SectionLabel no={4}>{t("home.people.label")}</SectionLabel>
            <h2 id="people-title" className="t-d1">
              {t("home.people.title")}
            </h2>
            <p className="t-lead">{t("home.people.body")}</p>
            <LinkButton href="/team" className="mt-8">
              {t("home.people.cta")}
            </LinkButton>
          </div>
        </Container>
      </Section>

      {/* ───────── 05 Gallery ───────── */}
      <Section tone="ivory" aria-labelledby="gallery-title" className="gallery-preview">
        <Container>
          <div className="section-head section-head--row">
            <div>
              <SectionLabel no={5}>{t("home.gallery.label")}</SectionLabel>
              <h2 id="gallery-title" className="t-d1">
                {t("home.gallery.title")}
              </h2>
            </div>
            <div className="section-head-aside">
              <p className="t-muted">{t("home.gallery.body")}</p>
              <Link href="/gallery" className="link-cta">
                <span className="arch-dot" aria-hidden="true" />
                <span className="link-cta-text">{t("home.gallery.cta")}</span>
              </Link>
            </div>
          </div>
          <div className="collage">
            <Photo id="people-selfie" shape="arch" ratio={0.75} sizes="(min-width: 1024px) 30vw, 60vw" className="gilt c-a" />
            <Photo id="arch-and-beam" ratio={1.25} sizes="(min-width: 1024px) 34vw, 92vw" className="c-b" />
            <Photo id="gilded-mirror" shape="arch-soft" ratio={0.7} sizes="(min-width: 1024px) 18vw, 44vw" className="gilt c-c" />
            <Photo id="green-room" shape="round" ratio={1} sizes="(min-width: 1024px) 14vw, 36vw" className="c-d" />
            <Photo id="regular-by-the-mirrors" ratio={0.8} sizes="(min-width: 1024px) 20vw, 44vw" className="c-e" position="50% 30%" />
          </div>
        </Container>
      </Section>

      {/* ───────── 06 Reviews ───────── */}
      <Section tone="saffron" grain aria-labelledby="reviews-title" className="reviews">
        <Container className="grid-12 reviews-grid">
          <div className="reviews-score">
            <SectionLabel no={6}>{t("home.reviews.label")}</SectionLabel>
            <p className="reviews-number" aria-hidden="true">
              {rating}
            </p>
            <p className="reviews-stars" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <StarIcon key={i} width={22} height={22} />
              ))}
              <span className="reviews-outof">{t("home.reviews.outOf")}</span>
            </p>
          </div>
          <div className="reviews-text">
            <h2 id="reviews-title" className="t-d2">
              {t("home.reviews.title")}
            </h2>
            <p className="t-lead">
              <span className="sr-only">
                {rating} {t("home.reviews.outOf")}.{" "}
              </span>
              {t("home.reviews.basis", { count: salon.rating.count, date: asOf })}
            </p>
            <p>{t("home.reviews.honest")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <AnchorButton href={salon.googleMapsUrl} external newTabLabel={t("a11y.opensNewTab")}>
                {t("home.reviews.read")}
                <ExternalIcon className="btn-icon" />
              </AnchorButton>
              {salon.googleReviewUrl ? (
                <AnchorButton href={salon.googleReviewUrl} variant="secondary" external newTabLabel={t("a11y.opensNewTab")}>
                  {t("home.reviews.leave")}
                </AnchorButton>
              ) : null}
            </div>
            {!salon.googleReviewUrl ? <p className="t-small t-muted mt-5">{t("home.reviews.leaveSoon")}</p> : null}
          </div>
        </Container>
      </Section>

      {/* ───────── 07 Location ───────── */}
      <Section tone="green" grain aria-labelledby="location-title" className="location-section">
        <Container>
          <LocationBlock no={7} headingId="location-title" />
        </Container>
      </Section>

      <CtaBand />
    </PageTransition>
  );
}
