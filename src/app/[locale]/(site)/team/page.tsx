import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing, type Locale } from "@/i18n/routing";
import { getCatalog } from "@/lib/catalog";
import { buildMetadata } from "@/lib/seo/metadata";
import { Section, Container } from "@/components/ui/Section";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Photo } from "@/components/ui/Photo";
import { CtaBand, PageHero, StaffCard } from "@/components/site/blocks";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/team" });
}

export default async function TeamPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  setRequestLocale(raw);
  const locale = raw as Locale;
  const t = await getTranslations("site");
  const catalog = await getCatalog();
  const services = catalog.services.filter((s) => s.active);

  return (
    <>
      <PageHero tone="espresso" title={t("teamPage.title")} lead={t("teamPage.lead")} />

      <Section tone="ivory" aria-label={t("teamPage.title")}>
        <Container>
          {catalog.departments.map((d, i) => {
            const members = catalog.staff
              .filter((m) => m.active && (m.department === d.id || m.department === "both"))
              .sort((a, b) => a.sort - b.sort);
            if (!members.length) return null;
            return (
              <section key={d.id} aria-labelledby={`team-${d.id}`} className={i > 0 ? "team-dept mt-24" : "team-dept"}>
                <div className="section-head">
                  <SectionLabel>{d.tagline[locale]}</SectionLabel>
                  <h2 id={`team-${d.id}`} className="t-d1">
                    {d.name[locale]}
                  </h2>
                </div>
                <div className="staff-grid staff-grid--4">
                  {members.map((m) => (
                    <StaffCard key={m.id} member={m} services={services} />
                  ))}
                </div>
              </section>
            );
          })}
        </Container>
      </Section>

      <Section tone="butter">
        <Container>
          <figure className="grid gap-5">
            <Photo id="people-under-arch-wide" gilt sizes="(min-width: 1360px) 1360px, 92vw" position="50% 35%" />
            <figcaption className="t-small t-muted">{t("teamPage.groupPhotoCaption")}</figcaption>
          </figure>
        </Container>
      </Section>

      <CtaBand />
    </>
  );
}
