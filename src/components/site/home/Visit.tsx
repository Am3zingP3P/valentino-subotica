import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { AnchorButton } from "@/components/ui/Button";
import { ExternalIcon, PhoneIcon } from "@/components/ui/Icons";
import { LiveStatus } from "@/components/motion/LiveStatus";
import { RevealItem } from "@/components/motion/Reveal";
import { HomeHours } from "./HomeHours";
import { HomeMap } from "./HomeMap";
import s from "./home.module.css";

/** 07 · Visit: address, live status + hours (today highlighted), Call + Route, click-to-load map. */
export async function Visit() {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("site.home.visit");
  const tc = await getTranslations("common");
  const ta = await getTranslations("site.a11y");
  const a = salon.address;

  return (
    <section id="visit" className={`world-dark ${s.section}`} aria-labelledby="home-visit-title">
      <div className="container-v">
        <div className={s.visitGrid}>
          <div className={s.visitMain}>
            <SectionTag no="07">{t("tag")}</SectionTag>
            <Headline as="h2" id="home-visit-title" first={t("titleA")} second={t("titleB")} reveal />
            <p className={s.visitIntro}>{t("intro")}</p>

            <dl className={s.facts}>
              <div>
                <dt>{t("address")}</dt>
                <dd>
                  <address>
                    {a.street}
                    <br />
                    {a.postalCode} {a.city[locale]}
                    <span className={s.factsMuted}>{t("squareName")}</span>
                  </address>
                </dd>
              </div>
              <div>
                <dt>{t("phone")}</dt>
                <dd>
                  <a href={`tel:${salon.phone.e164}`} className={s.factsLink}>
                    {salon.phone.display}
                  </a>
                </dd>
              </div>
            </dl>

            <div className={s.visitActions}>
              <AnchorButton href={`tel:${salon.phone.e164}`}>
                <PhoneIcon className="btn-icon" />
                {tc("cta.call")}
              </AnchorButton>
              <AnchorButton
                href={salon.googleDirectionsUrl}
                variant="secondary"
                external
                newTabLabel={ta("opensNewTab")}
              >
                {t("route")}
                <ExternalIcon className="btn-icon" />
              </AnchorButton>
            </div>
          </div>

          <RevealItem className={s.visitHours} distance={32}>
            <div className={s.hoursCard}>
              <div className={s.hoursHead}>
                <h3 className={s.hoursTitle}>{t("hours")}</h3>
                <LiveStatus variant="full" showClock={false} />
              </div>
              <HomeHours caption={t("hours")} />
            </div>
          </RevealItem>
        </div>

        <RevealItem className={s.visitMap} distance={40}>
          <HomeMap squareName={t("squareName")} />
        </RevealItem>
      </div>
    </section>
  );
}
