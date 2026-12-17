import { getLocale, getTranslations } from "next-intl/server";
import { salon } from "@/content/salon";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { RevealItem } from "@/components/motion/Reveal";
import { CountUp } from "./CountUp";
import { decimal, monthYear } from "./format";
import s from "./home.module.css";

/** 06 · Verified, useful numbers only: Google rating + count (salon.ts snapshot), weekday and Saturday closing times. */
export async function Numbers() {
  const locale = await getLocale();
  const t = await getTranslations("site.home.numbers");
  // Closing times from the verified opening hours (Mon = 1, Sat = 6), e.g. "19:00" → 19 + ":00".
  const closing = (day: number) => {
    const close = salon.openingHours.find((h) => h.day === day)?.close ?? "00:00";
    const [h, m] = close.split(":");
    return { value: Number(h), suffix: `:${m}`, sr: close };
  };
  const weekday = closing(1);
  const saturday = closing(6);

  const stats = [
    { key: "rating", value: salon.rating.value, decimals: 1, suffix: "/5", sr: `${decimal(locale, salon.rating.value)}/5` },
    { key: "reviews", value: salon.rating.count, decimals: 0, suffix: null, sr: String(salon.rating.count) },
    { key: "weekdays", value: weekday.value, decimals: 0, suffix: weekday.suffix, sr: weekday.sr },
    { key: "saturday", value: saturday.value, decimals: 0, suffix: saturday.suffix, sr: saturday.sr },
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
