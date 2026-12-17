import { getLocale, getTranslations } from "next-intl/server";
import { salon } from "@/content/salon";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { RevealItem } from "@/components/motion/Reveal";
import { CountUp } from "./CountUp";
import { decimal, monthYear } from "./format";
import s from "./home.module.css";

/** 06 · Verified numbers only: Google rating + count (salon.ts snapshot), open days, rooms. */
export async function Numbers() {
  const locale = await getLocale();
  const t = await getTranslations("site.home.numbers");
  const days = salon.openingHours.length; // 6 (Mon–Sat)

  const stats = [
    { key: "rating", value: salon.rating.value, decimals: 1, suffix: "/5", sr: `${decimal(locale, salon.rating.value)}/5` },
    { key: "reviews", value: salon.rating.count, decimals: 0, suffix: null, sr: String(salon.rating.count) },
    { key: "days", value: days, decimals: 0, suffix: "/7", sr: `${days}/7` },
    { key: "rooms", value: 2, decimals: 0, suffix: null, sr: "2" },
  ] as const;

  return (
    <section className={`world-dark-2 ${s.section} ${s.numbers}`} aria-labelledby="home-num-title">
      <div className="container-v">
        <div className={s.head}>
          <div className={s.headMain}>
            <SectionTag no="06">{t("tag")}</SectionTag>
            <Headline as="h2" id="home-num-title" first={t("titleA")} second={t("titleB")} reveal />
          </div>
        </div>
        <dl className={s.statGrid}>
          {stats.map((st, i) => (
            <RevealItem key={st.key} index={i} distance={28} className={s.stat}>
              <dt className={s.statLabel}>{t(st.key)}</dt>
              <dd className={s.statValue}>
                <CountUp value={st.value} decimals={st.decimals} locale={locale} />
                {st.suffix ? (
                  <span className={s.statSuffix} aria-hidden="true">
                    {st.suffix}
                  </span>
                ) : null}
                <span className="sr-only">{st.sr}</span>
              </dd>
            </RevealItem>
          ))}
        </dl>
        <p className={s.statSource}>{t("source", { date: monthYear(locale, salon.rating.asOf) })}</p>
      </div>
    </section>
  );
}
