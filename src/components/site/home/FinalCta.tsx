import { getTranslations } from "next-intl/server";
import { salon } from "@/content/salon";
import { FluidInk } from "@/components/fx/FluidInk";
import { LinkButton, AnchorButton } from "@/components/ui/Button";
import { SectionTag } from "@/components/ui/SectionTag";
import { PhoneIcon } from "@/components/ui/Icons";
import { RevealItem, RevealLines } from "@/components/motion/Reveal";
import s from "./home.module.css";

/** 08 · Final call to action over the ember fluid ink (static glow fallback inside FluidInk). */
export async function FinalCta() {
  const t = await getTranslations("site.home.cta");
  const tc = await getTranslations("common");

  return (
    <section className={`world-dark ${s.cta}`} aria-labelledby="home-cta-title">
      <FluidInk />
      <div className={`container-v ${s.ctaInner}`}>
        <SectionTag no="08">{t("tag")}</SectionTag>
        <RevealLines
          as="h2"
          id="home-cta-title"
          className={s.ctaTitle}
          lines={[t("titleA"), t("titleB")]}
          lineClassName={[undefined, "headline-l2"]}
        />
        <RevealItem delay={250} distance={20}>
          <p className={s.ctaLead}>{t("lead")}</p>
        </RevealItem>
        <RevealItem delay={380} distance={20} className={s.ctaActions}>
          <LinkButton href="/book" size="lg">
            {tc("cta.book")}
          </LinkButton>
          <AnchorButton href={`tel:${salon.phone.e164}`} variant="secondary" size="lg">
            <PhoneIcon className="btn-icon" />
            {salon.phone.display}
            <span className="sr-only"> – {tc("cta.call")}</span>
          </AnchorButton>
        </RevealItem>
      </div>
    </section>
  );
}
