import "@/components/site/pages/pages.css";
import type { ReactNode } from "react";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { buildMetadata } from "@/lib/seo/metadata";
import { LinkButton } from "@/components/ui/Button";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { Photo } from "@/components/ui/Photo";
import { ArchFrame } from "@/components/ui/ArchFrame";
import { ArrowIcon, StarIcon } from "@/components/ui/Icons";
import { RevealItem } from "@/components/motion/Reveal";
import { cx } from "@/components/ui/cx";
import { PageIntro } from "@/components/site/pages/PageIntro";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/about" });
}

const CHAPTERS = ["square", "building", "rooms", "regulars"] as const;
type Chapter = (typeof CHAPTERS)[number];
/** cream chapters that follow a dark band: rounded panel that settles in (ScrollFx) */
const SETTLE = new Set<Chapter>(["square", "rooms"]);

/** Square names as used by the official tourist board (docs/RESEARCH.md #6). */
const SQUARE_NAMES = [
  { lang: "sr-Latn", code: "SR", name: "Trg Jakaba i Komora" },
  { lang: "hu", code: "HU", name: "Jakab és Komor tér" },
  { lang: "en", code: "EN", name: "Jakab and Komor Square" },
];

/**
 * About: dark → cream four-chapter scroll story. Facts only from docs/RESEARCH.md and src/content/salon.ts:
 * the square bears the architects' names (no naming date claimed), synagogue completed 1902, City Hall 1908–1910,
 * the dairy market and fountain park, the rooms as seen in the photos, the Google rating snapshot.
 */
export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("site.aboutPage");
  const tc = await getTranslations("common");
  const format = await getFormatter();
  const rating = format.number(salon.rating.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const asOf = format.dateTime(new Date(`${salon.rating.asOf}T12:00:00Z`), { year: "numeric", month: "long" });

  const chapter = (id: Chapter, i: number, cream: boolean, content: ReactNode) => (
    <section
      key={id}
      id={id}
      className={cx(cream ? "world-cream" : "world-dark", "pg-chapter section-pad")}
      aria-labelledby={`${id}-title`}
      data-settle={cream && SETTLE.has(id) ? "" : undefined}
    >
      <div className="container-v pg-chapter-grid">
        <div className="pg-chapter-side">
          <span className="pg-chapter-index" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </span>
          <div className="pg-chapter-meta">
            <SectionTag>{t(`${id}.label`)}</SectionTag>
            <span className="pg-meta" aria-hidden="true">
              {t("progress", { index: i + 1, total: CHAPTERS.length })}
            </span>
            <span className="pg-chapter-bar" aria-hidden="true">
              <span style={{ width: `${((i + 1) / CHAPTERS.length) * 100}%` }} />
            </span>
          </div>
        </div>
        <div className="pg-chapter-main">
          <Headline id={`${id}-title`} size="display" first={t(`${id}.title1`)} second={t(`${id}.title2`)} reveal />
          <RevealItem distance={24}>
            <p className="pg-chapter-body">{t(`${id}.body`)}</p>
          </RevealItem>
          {content}
        </div>
      </div>
    </section>
  );

  return (
    <>
      <PageIntro
        tag={t("tag")}
        first={t("title1")}
        second={t("title2")}
        lead={t("lead")}
        aside={
          <nav aria-label={t("tag")} className="w-full">
            <ol className="pg-toc">
              {CHAPTERS.map((id, i) => (
                <li key={id}>
                  <a href={`#${id}`}>
                    <span className="pg-meta">{String(i + 1).padStart(2, "0")}</span>
                    <span>{t(`${id}.label`)}</span>
                    <ArrowIcon />
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        }
      />

      {chapter(
        "square",
        0,
        false,
        <>
          <RevealItem className="w-full" distance={24}>
            <p className="pg-meta" style={{ marginBottom: "1rem" }}>
              {t("square.namesLabel")}
            </p>
            <ul className="pg-names">
              {SQUARE_NAMES.map((s) => (
                <li key={s.code}>
                  <span className="pg-meta" aria-hidden="true">
                    {s.code}
                  </span>
                  <span lang={s.lang}>{s.name}</span>
                </li>
              ))}
            </ul>
          </RevealItem>
          <ul className="pg-facts-list">
            <li className="pg-note">{t("square.fact1")}</li>
            <li className="pg-note">{t("square.fact2")}</li>
          </ul>
        </>,
      )}

      {chapter(
        "building",
        1,
        false,
        <div className="pg-pair">
          <RevealItem as="figure">
            <Photo id="arch-and-beam" tone="hover" parallax sizes="(min-width: 1024px) 30vw, 46vw" />
          </RevealItem>
          <RevealItem as="figure" index={1}>
            <Photo id="yellow-wall-arch" tone="hover" parallax sizes="(min-width: 1024px) 30vw, 46vw" />
          </RevealItem>
        </div>,
      )}

      {chapter(
        "rooms",
        2,
        true,
        <div className="pg-pair">
          <RevealItem as="figure">
            <ArchFrame ratio={0.72}>
              <Photo id="gilded-mirror" tone="hover" reveal={false} sizes="(min-width: 1024px) 30vw, 46vw" />
            </ArchFrame>
            <figcaption>
              <Link href="/men" className="pg-link">
                <span className="pg-link-text">{t("rooms.front")}</span>
                <ArrowIcon className="btn-arrow" />
              </Link>
            </figcaption>
          </RevealItem>
          <RevealItem as="figure" index={1}>
            <ArchFrame ratio={0.72}>
              <Photo id="green-room" tone="hover" reveal={false} sizes="(min-width: 1024px) 30vw, 46vw" />
            </ArchFrame>
            <figcaption>
              <Link href="/women" className="pg-link">
                <span className="pg-link-text">{t("rooms.back")}</span>
                <ArrowIcon className="btn-arrow" />
              </Link>
            </figcaption>
          </RevealItem>
        </div>,
      )}

      {chapter(
        "regulars",
        3,
        true,
        <>
          <RevealItem className="pg-rating" distance={24}>
            <span className="pg-rating-value">{rating}</span>
            <span className="pg-rating-meta">
              <span className="pg-stars" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((n) => (
                  <StarIcon key={n} />
                ))}
              </span>
              <span className="pg-meta">{t("regulars.ratingLabel")}</span>
              <span className="pg-meta">{t("regulars.reviews", { count: salon.rating.count, date: asOf })}</span>
            </span>
          </RevealItem>
          <RevealItem className="w-full">
            <Photo id="people-thumbs-up" tone="hover" parallax sizes="(min-width: 1024px) 60vw, 92vw" />
          </RevealItem>
        </>,
      )}

      <section className="world-cream section-pad" aria-labelledby="about-cta" style={{ paddingTop: 0 }}>
        <div className="container-v">
          <div className="pg-head" style={{ marginBottom: 0, paddingTop: "3rem", borderTop: "1px solid var(--hairline)" }}>
            <div className="pg-head-main">
              <Headline id="about-cta" size="display" first={t("ctaTitle1")} second={t("ctaTitle2")} reveal />
            </div>
            <div className="pg-head-aside">
              <div className="pg-actions">
                <LinkButton href="/book" size="lg">
                  {tc("cta.book")}
                </LinkButton>
                <LinkButton href="/contact" variant="secondary" size="lg">
                  {tc("nav.contact")}
                </LinkButton>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
