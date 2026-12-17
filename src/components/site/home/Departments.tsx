import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { Catalog } from "@/lib/types";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { ArchFrame } from "@/components/ui/ArchFrame";
import { Photo } from "@/components/ui/Photo";
import { ArrowIcon } from "@/components/ui/Icons";
import { RevealItem, RevealWords } from "@/components/motion/Reveal";
import s from "./home.module.css";

const CARDS = [
  { id: "men", href: "/men", img: "barber-in-the-room", pos: "50% 28%", world: "world-dark-2", variant: "ink" },
  { id: "women", href: "/women", img: "arch-and-beam-tall", pos: "50% 50%", world: "world-cream", variant: "cream" },
] as const;

/** 03 · Two departments: ink card (men, front room) and cream card (women, back room). */
export async function Departments({ catalog }: { catalog: Catalog }) {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("site.home.departments");

  return (
    <section className={`world-dark ${s.section}`} aria-labelledby="home-dept-title">
      <div className="container-v">
        <div className={s.head}>
          <div className={s.headMain}>
            <SectionTag no="03">{t("tag")}</SectionTag>
            <Headline as="h2" id="home-dept-title" first={t("titleA")} second={t("titleB")} reveal />
          </div>
          <RevealWords as="p" className={s.headAside} text={t("intro")} delay={200} />
        </div>

        <ul className={s.deptGrid}>
          {CARDS.map((c, i) => {
            const dept = catalog.departments.find((d) => d.id === c.id);
            return (
              <RevealItem as="li" key={c.id} index={i} distance={44} className={s.deptItem}>
                <Link href={c.href} className={`${c.world} ${s.dept}`} data-variant={c.variant}>
                  <div className={s.deptText}>
                    <p className={s.deptMeta}>
                      <span className={s.deptNo}>{String(i + 1).padStart(2, "0")}</span>
                      <span>{t(`${c.id}.room`)}</span>
                    </p>
                    <div>
                      <h3 className={s.deptName}>{t(`${c.id}.name`)}</h3>
                      {dept ? <p className={s.deptLine}>{dept.tagline[locale]}</p> : null}
                      <span className={s.deptCta}>
                        <span>{t(`${c.id}.cta`)}</span>
                        <span className={s.deptArrow} aria-hidden="true">
                          <ArrowIcon width={18} height={18} />
                        </span>
                      </span>
                    </div>
                  </div>
                  <div className={s.deptPhoto}>
                    <ArchFrame ratio={0.78} className={s.deptArch}>
                      <Photo
                        id={c.img}
                        tone="hover"
                        decorative
                        reveal={false}
                        position={c.pos}
                        sizes="(min-width: 1024px) 22vw, (min-width: 640px) 40vw, 70vw"
                        className={s.deptImg}
                      />
                    </ArchFrame>
                  </div>
                </Link>
              </RevealItem>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
