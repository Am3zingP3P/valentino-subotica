import { getLocale, getTranslations } from "next-intl/server";
import { LinkButton, AnchorButton } from "@/components/ui/Button";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { GlassCard } from "@/components/ui/GlassCard";
import { ExternalIcon, PhoneIcon, StarIcon } from "@/components/ui/Icons";
import { LiquidReveal } from "@/components/motion/LiquidReveal";
import { LiveStatus } from "@/components/motion/LiveStatus";
import { RevealItem, RevealWords } from "@/components/motion/Reveal";
import { Wordmark } from "@/components/motion/Wordmark";
import { salon } from "@/content/salon";
import { decimal, monthYear } from "./format";
import s from "./home.module.css";

/** 01 · Full-bleed liquid hero: mono photo + colour brush, headline, actions, live status glass card, wordmark. */
export async function Hero() {
  const locale = await getLocale();
  const t = await getTranslations("site.home.hero");
  const tc = await getTranslations("common");
  const ta = await getTranslations("site.a11y");
  const rating = decimal(locale, salon.rating.value);

  return (
    <section data-header-overlay className={`world-dark ${s.hero}`} aria-labelledby="home-hero-title">
      <div className={s.heroMedia}>
        <LiquidReveal
          id="people-thumbs-up"
          sizes="100vw"
          priority
          position="56% 38%"
          autoStroke="touch"
          className="absolute inset-0"
        />
        <div className={s.heroScrim} aria-hidden="true" />
        <div className={s.grain} aria-hidden="true" />
      </div>

      <div className={s.heroInner}>
        <div className={s.heroTop}>
          <RevealItem waitForIntro distance={16}>
            <SectionTag no="01" className={s.onPhoto}>
              {t("tag")}
            </SectionTag>
          </RevealItem>
          <a href="#arch" className={s.scrollCue}>
            <span>{t("scroll")}</span>
            <span className={s.scrollLine} aria-hidden="true" />
          </a>
        </div>

        <div className={s.heroBottom}>
          <div className={s.heroCopy}>
            <Headline
              as="h1"
              size="display"
              id="home-hero-title"
              className={s.heroTitle}
              first={t("titleA")}
              second={t("titleB")}
              reveal
              waitForIntro
              delay={150}
            />
            <RevealWords as="p" className={s.heroLead} text={t("lead")} waitForIntro delay={420} />
            <RevealItem waitForIntro delay={620} distance={20} className={s.heroActions}>
              <LinkButton href="/book" size="lg">
                {tc("cta.book")}
              </LinkButton>
              <AnchorButton href={`tel:${salon.phone.e164}`} variant="secondary" size="lg">
                <PhoneIcon className="btn-icon" />
                <span className={s.callNumber}>{salon.phone.display}</span>
                <span className={s.callWord}>{tc("cta.call")}</span>
                <span className={`sr-only ${s.callSr}`}> – {tc("cta.call")}</span>
              </AnchorButton>
            </RevealItem>
          </div>

          <RevealItem waitForIntro delay={780} distance={24} className={s.heroCardWrap}>
            <GlassCard className={s.heroCard}>
              <p className={s.cardLabel}>{t("statusTitle")}</p>
              <LiveStatus className={s.cardStatus} />
              <a className={s.rating} href={salon.googleMapsUrl} target="_blank" rel="noopener noreferrer">
                <span className={s.ratingValue}>{rating}</span>
                <span className={s.ratingMeta}>
                  <span className={s.stars} aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <StarIcon key={i} width={12} height={12} />
                    ))}
                  </span>
                  <span className={s.ratingCount}>{t("ratingCount", { count: salon.rating.count })}</span>
                  <span className={s.ratingAsOf}>{t("ratingAsOf", { date: monthYear(locale, salon.rating.asOf) })}</span>
                </span>
                <ExternalIcon className={s.ratingExt} width={16} height={16} aria-hidden="true" />
                <span className="sr-only">
                  {" "}
                  – {t("ratingLink")} {ta("opensNewTab")}
                </span>
              </a>
            </GlassCard>
          </RevealItem>
        </div>
      </div>

      <div className={s.heroWordmark}>
        <Wordmark fit reveal />
      </div>
    </section>
  );
}
