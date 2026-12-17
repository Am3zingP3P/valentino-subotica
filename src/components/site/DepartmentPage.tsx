import "./pages/pages.css";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { getCatalog } from "@/lib/catalog";
import type { DepartmentId } from "@/lib/types";
import { LinkButton, AnchorButton } from "@/components/ui/Button";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { ArchFrame } from "@/components/ui/ArchFrame";
import { Photo } from "@/components/ui/Photo";
import { SampleBadge, formatRsd } from "@/components/ui/Price";
import { ArrowIcon, PhoneIcon } from "@/components/ui/Icons";
import { LiquidReveal } from "@/components/motion/LiquidReveal";
import { LiveStatus } from "@/components/motion/LiveStatus";
import { RevealItem } from "@/components/motion/Reveal";
import { cx } from "@/components/ui/cx";
import type { SalonImageId } from "./salon-images";
import { MenuCategory } from "./pages/MenuRow";
import { ArchLines } from "./pages/Ornaments";
import { StickyBookBar } from "./StickyBookBar";

const ART: Record<DepartmentId, { hero: SalonImageId; position: string; photos: SalonImageId[] }> = {
  // front room: the barber by the studded chair; back room: the arch with the beam into the green room
  men: { hero: "barber-in-the-room", position: "50% 32%", photos: ["people-selfie", "gilded-mirror", "studded-chair", "boombox-shelf"] },
  women: { hero: "arch-and-beam-tall", position: "50% 50%", photos: ["mirror-and-sconce", "green-room", "waiting-chairs", "hood-dryer"] },
};

/** Men (dark) and Women (cream): liquid hero, menu by category, three visit steps, photo row, prefilled booking CTA. */
export async function DepartmentPage({ dept, locale }: { dept: DepartmentId; locale: Locale }) {
  const t = await getTranslations("site");
  const tc = await getTranslations("common");
  const catalog = await getCatalog();
  const art = ART[dept];
  const cream = dept === "women";
  const world = cream ? "world-cream" : "world-dark";
  const categories = catalog.categories.filter((c) => c.department === dept).sort((a, b) => a.sort - b.sort);
  const services = catalog.services.filter((s) => s.department === dept && s.active).sort((a, b) => a.sort - b.sort);
  const other: DepartmentId = dept === "men" ? "women" : "men";
  const otherDept = catalog.departments.find((d) => d.id === other);
  const sample = salon.sampleContent;

  const durations = services.map((s) => s.durationMin);
  const prices = services.map((s) => s.priceRsd).filter((p): p is number => p !== null);
  const minPrice = prices.length ? Math.min(...prices) : null;
  const k = (key: string) => t(`dept.${dept}.${key}`);

  return (
    <div className={cx("pg-dept", world)}>
      {/* ───── 01 hero ───── */}
      <section
        data-header-overlay
        data-header={cream ? "cream" : undefined}
        className={cx(world, !cream && "grain", "pg-hero pg-dhero")}
        aria-labelledby="dept-title"
      >
        <div className="container-v">
          <div className="pg-dhero-grid">
            <div className="pg-dhero-text">
              <SectionTag no="01">{k("tag")}</SectionTag>
              <Headline as="h1" id="dept-title" className="pg-h1" first={k("title1")} second={k("title2")} reveal waitForIntro />
              <RevealItem delay={250} waitForIntro distance={24}>
                <p className="pg-lead">{k("lead")}</p>
              </RevealItem>
              <RevealItem delay={350} waitForIntro distance={24} className="pg-actions">
                <LinkButton href={{ pathname: "/book", query: { dept } }} size="lg">
                  {tc("cta.book")}
                </LinkButton>
                <AnchorButton href={`tel:${salon.phone.e164}`} variant="secondary" size="lg">
                  <PhoneIcon className="btn-icon" />
                  {salon.phone.display}
                </AnchorButton>
              </RevealItem>
              <RevealItem delay={450} waitForIntro distance={24} className="w-full">
                <dl className="pg-facts">
                  <div>
                    <dt>{t("dept.common.factServices")}</dt>
                    <dd>{services.length}</dd>
                  </div>
                  <div>
                    <dt>{t("dept.common.factTime")}</dt>
                    <dd>
                      {durations.length
                        ? t("dept.common.minutesRange", { min: Math.min(...durations), max: Math.max(...durations) })
                        : "–"}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("dept.common.factFrom")}</dt>
                    <dd>
                      {minPrice !== null
                        ? t("price.from", { price: `${formatRsd(locale, minPrice)} ${tc("price.currency")}` })
                        : "–"}
                    </dd>
                  </div>
                </dl>
              </RevealItem>
            </div>
            <figure className="pg-dhero-media">
              <ArchFrame ratio={0.8}>
                <LiquidReveal id={art.hero} priority sizes="(min-width: 1024px) 34vw, min(92vw, 30rem)" position={art.position} />
              </ArchFrame>
              <figcaption>
                <span className="pg-meta">{k("caption")}</span>
                <span className="pg-meta" aria-hidden="true">
                  {dept === "men" ? "01 / 02" : "02 / 02"}
                </span>
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* ───── 02 menu ───── */}
      <section className={cx(world, "section-pad")} aria-labelledby="menu-title">
        <div className="container-v">
          <div className="pg-head">
            <div className="pg-head-main">
              <SectionTag no="02">{t("dept.common.menuTag")}</SectionTag>
              <Headline id="menu-title" size="display" first={k("menuTitle1")} second={k("menuTitle2")} reveal />
            </div>
            <div className="pg-head-aside">
              <p className="pg-note">{t("dept.common.priceNote")}</p>
              {sample ? <p className="pg-note">{tc("preview.samplePrices")}</p> : null}
              <Link href="/services" className="pg-link">
                <span className="pg-link-text">{t("dept.common.allServices")}</span>
                <ArrowIcon className="btn-arrow" />
              </Link>
            </div>
          </div>
          {categories.map((cat, i) => {
            const list = services.filter((s) => s.categoryId === cat.id);
            if (!list.length) return null;
            return <MenuCategory key={cat.id} id={cat.id} category={cat} services={list} index={i + 1} sample={sample} />;
          })}
        </div>
      </section>

      {/* ───── 03 visit steps ───── */}
      <section className={cx(world, "section-pad")} aria-labelledby="steps-title">
        <div className="container-v">
          <div className="pg-head">
            <div className="pg-head-main">
              <SectionTag no="03">{t("dept.common.stepsTag")}</SectionTag>
              <Headline id="steps-title" first={k("stepsTitle1")} second={k("stepsTitle2")} reveal />
            </div>
          </div>
          <ol className="pg-steps">
            {(["1", "2", "3"] as const).map((n, i) => (
              <RevealItem as="li" key={n} index={i} className="pg-step">
                <span className="pg-step-no" aria-hidden="true">
                  {n.padStart(2, "0")}
                </span>
                <h3 className="pg-step-title">{k(`steps.${n}.title`)}</h3>
                <p className="pg-step-body">{k(`steps.${n}.body`)}</p>
              </RevealItem>
            ))}
          </ol>
        </div>
      </section>

      {/* ───── 04 photos ───── */}
      <section className={cx(world, "section-pad")} aria-labelledby="photos-title">
        <div className="container-v">
          <div className="pg-head">
            <div className="pg-head-main">
              <SectionTag no="04">{t("dept.common.photosTag")}</SectionTag>
              <Headline id="photos-title" first={k("photosTitle1")} second={k("photosTitle2")} reveal />
            </div>
            <div className="pg-head-aside">
              <Link href="/gallery" className="pg-link">
                <span className="pg-link-text">{t("dept.common.galleryLink")}</span>
                <ArrowIcon className="btn-arrow" />
              </Link>
            </div>
          </div>
          <div className="pg-photos">
            {art.photos.map((id, i) => (
              <RevealItem as="figure" key={id} index={i}>
                <Photo id={id} tone="hover" sizes="(min-width: 1024px) 22vw, 46vw" />
                <figcaption className="pg-meta" aria-hidden="true">
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <span>/ {String(art.photos.length).padStart(2, "0")}</span>
                </figcaption>
              </RevealItem>
            ))}
          </div>
        </div>
      </section>

      {/* ───── 05 booking ───── */}
      <section className={cx(world, "section-pad")} aria-labelledby="cta-title">
        <div className="container-v">
          <div className={cx("pg-cta", cream ? "world-dark" : "world-dark-2")}>
            <ArchLines className="pg-cta-arch" />
            <div className="pg-cta-main">
              <SectionTag no="05">{t("dept.common.ctaTag")}</SectionTag>
              <Headline id="cta-title" size="display" first={k("ctaTitle1")} second={k("ctaTitle2")} reveal />
              <p className="pg-lead">{t("dept.common.ctaNote")}</p>
              <div className="pg-actions">
                <LinkButton href={{ pathname: "/book", query: { dept } }} size="lg">
                  {tc("cta.book")}
                </LinkButton>
                <AnchorButton href={`tel:${salon.phone.e164}`} variant="secondary" size="lg">
                  <PhoneIcon className="btn-icon" />
                  {tc("cta.call")}
                </AnchorButton>
              </div>
            </div>
            <div className="pg-cta-side">
              <LiveStatus />
              {sample ? <SampleBadge /> : null}
              {otherDept ? (
                <Link href={other === "men" ? "/men" : "/women"} className="pg-other">
                  <span className="pg-meta">{t("dept.common.otherDept")}</span>
                  <span className="pg-other-name">
                    <span>{otherDept.name[locale]}</span>
                    <ArrowIcon />
                  </span>
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <StickyBookBar dept={dept} />
    </div>
  );
}
