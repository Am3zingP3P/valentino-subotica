import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { Catalog, DepartmentId } from "@/lib/types";
import { salon } from "@/content/salon";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { LinkButton } from "@/components/ui/Button";
import { Duration, Price, SampleBadge } from "@/components/ui/Price";
import { ArrowIcon } from "@/components/ui/Icons";
import { RevealItem, RevealWords } from "@/components/motion/Reveal";
import s from "./home.module.css";

const DEPTS: { id: DepartmentId; href: "/men" | "/women" }[] = [
  { id: "men", href: "/men" },
  { id: "women", href: "/women" },
];

/** 04 · Services preview (cream slab): four bookable rows per department, duration + "from" price, hover fill. */
export async function ServicesPreview({ catalog }: { catalog: Catalog }) {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("site.home.services");
  const tc = await getTranslations("common.preview");

  const rows = (dept: DepartmentId) =>
    catalog.services
      .filter((x) => x.department === dept && x.active && !x.requiresConsultation)
      .sort((a, b) => a.sort - b.sort)
      .slice(0, 4);

  return (
    <section className={`world-cream ${s.slab}`} aria-labelledby="home-svc-title" data-settle="">
      <div className="container-v">
        <div className={s.head}>
          <div className={s.headMain}>
            <SectionTag no="04">{t("tag")}</SectionTag>
            <Headline as="h2" id="home-svc-title" first={t("titleA")} second={t("titleB")} reveal />
          </div>
          <div className={s.headAside}>
            <RevealWords as="p" text={t("intro")} delay={200} />
            {salon.sampleContent ? <p className={s.sampleNote}>{tc("samplePrices")}</p> : null}
          </div>
        </div>

        <div className={s.svcCols}>
          {DEPTS.map((d, col) => {
            const dept = catalog.departments.find((x) => x.id === d.id);
            return (
              <RevealItem key={d.id} index={col} distance={36} className={s.svcCol}>
                <h3 className={s.svcColHead}>
                  <Link href={d.href} className={s.svcColLink}>
                    {dept?.name[locale]}
                    <ArrowIcon width={18} height={18} aria-hidden="true" />
                  </Link>
                </h3>
                <ol className={s.svcList}>
                  {rows(d.id).map((svc, i) => (
                    <li key={svc.id}>
                      <Link
                        href={{ pathname: "/book", query: { dept: svc.department, service: svc.id } }}
                        className={s.svcRow}
                      >
                        <span className={s.svcNo} aria-hidden="true">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className={s.svcName}>
                          {svc.name[locale]}
                          {svc.isSample && salon.sampleContent ? <SampleBadge className={s.svcBadge} /> : null}
                        </span>
                        <Duration minutes={svc.durationMin} className={s.svcDur} />
                        <Price service={svc} className={s.svcPrice} />
                        <span className={s.svcGo} aria-hidden="true">
                          <ArrowIcon width={16} height={16} />
                        </span>
                        <span className="sr-only"> – {t("book")}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </RevealItem>
            );
          })}
        </div>

        <div className={s.slabFoot}>
          <LinkButton href="/services" size="lg">
            {t("all")}
          </LinkButton>
        </div>
      </div>
    </section>
  );
}
