import "@/components/site/pages/pages.css";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { getCatalog } from "@/lib/catalog";
import { buildMetadata } from "@/lib/seo/metadata";
import { ServicesTabs, type ServicesPanel } from "@/components/site/ServicesTabs";
import { StickyBookBar } from "@/components/site/StickyBookBar";
import { MenuCategory } from "@/components/site/pages/MenuRow";
import { PageIntro } from "@/components/site/pages/PageIntro";
import { LinkButton } from "@/components/ui/Button";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/services" });
}

/** Services: dark hero band, then the cream menu panel inside a dark frame with a sticky Men/Women switch. */
export default async function ServicesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  setRequestLocale(raw);
  const locale = raw as Locale;
  const t = await getTranslations("site.servicesPage");
  const tc = await getTranslations("common");
  const catalog = await getCatalog();
  const sample = salon.sampleContent;

  const panels: ServicesPanel[] = catalog.departments.map((d) => {
    const cats = catalog.categories.filter((c) => c.department === d.id).sort((a, b) => a.sort - b.sort);
    const list = catalog.services.filter((s) => s.department === d.id && s.active).sort((a, b) => a.sort - b.sort);
    const used = cats.filter((c) => list.some((s) => s.categoryId === c.id));
    return {
      id: d.id,
      label: d.name[locale],
      chips: used.map((c) => ({ id: c.id, label: c.name[locale] })),
      content: (
        <>
          <div className="pg-panel-intro">
            <p className="t-h3">{d.tagline[locale]}</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <p className="pg-meta">{t("count", { count: list.length })}</p>
              <LinkButton href={{ pathname: "/book", query: { dept: d.id } }} variant="secondary" size="sm">
                {tc("cta.book")}
              </LinkButton>
            </div>
          </div>
          {used.map((c, i) => (
            <MenuCategory
              key={c.id}
              id={c.id}
              category={c}
              services={list.filter((s) => s.categoryId === c.id)}
              index={i + 1}
              sample={sample}
            />
          ))}
        </>
      ),
    };
  });

  return (
    <>
      <PageIntro
        tag={t("tag")}
        first={t("title1")}
        second={t("title2")}
        lead={t("lead")}
        aside={
          <>
            <p className="pg-note">{t("note")}</p>
            {sample ? <p className="pg-note">{tc("preview.samplePrices")}</p> : null}
          </>
        }
      />
      <section className="world-dark pg-frame">
        <div className="container-v">
          <div className="world-cream pg-panel" data-settle="">
            <ServicesTabs panels={panels} tabsLabel={t("tabsLabel")} categoriesLabel={t("categoriesLabel")} />
          </div>
        </div>
      </section>
      <StickyBookBar />
    </>
  );
}
