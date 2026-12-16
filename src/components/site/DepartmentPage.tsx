import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { getCatalog } from "@/lib/catalog";
import type { DepartmentId } from "@/lib/types";
import { Section, Container } from "@/components/ui/Section";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { LinkButton, AnchorButton } from "@/components/ui/Button";
import { Photo } from "@/components/ui/Photo";
import { SampleBadge } from "@/components/ui/Price";
import { PhoneIcon } from "@/components/ui/Icons";
import { salonImage, type SalonImageId } from "./salon-images";
import { CtaBand, PageHero, ServiceRow, StaffCard } from "./blocks";
import { StickyBookBar } from "./StickyBookBar";

const ART: Record<DepartmentId, { hero: SalonImageId; small: SalonImageId; photos: SalonImageId[]; heroTone: "espresso" | "butter"; teamTone: "espresso" | "green" }> = {
  men: {
    hero: "barber-in-the-room",
    small: "studded-chair",
    photos: ["people-selfie", "boombox-shelf", "gilded-mirror", "sink-and-tiles"],
    heroTone: "espresso",
    teamTone: "espresso",
  },
  women: {
    hero: "arch-and-beam-tall",
    small: "hood-dryer",
    photos: ["green-room", "mirror-and-sconce", "people-thumbs-up", "waiting-chairs"],
    heroTone: "butter",
    teamTone: "green",
  },
};

export async function DepartmentPage({ dept, locale }: { dept: DepartmentId; locale: Locale }) {
  const t = await getTranslations("site");
  const tc = await getTranslations("common");
  const catalog = await getCatalog();
  const art = ART[dept];
  const categories = catalog.categories.filter((c) => c.department === dept).sort((a, b) => a.sort - b.sort);
  const services = catalog.services.filter((s) => s.department === dept && s.active).sort((a, b) => a.sort - b.sort);
  const staff = catalog.staff
    .filter((m) => m.active && (m.department === dept || m.department === "both"))
    .sort((a, b) => a.sort - b.sort);
  const hasConsultation = services.some((s) => s.requiresConsultation);
  const other: DepartmentId = dept === "men" ? "women" : "men";
  const otherDept = catalog.departments.find((d) => d.id === other)!;
  const faq = [
    ["faqPriceQ", "faqPriceA"],
    ["faqTimeQ", "faqTimeA"],
    ...(hasConsultation ? [["faqConsultQ", "faqConsultA"]] : []),
    ["faqStylistQ", "faqStylistA"],
    ["faqCancelQ", "faqCancelA"],
  ] as const;
  const phone = salon.phone.display;

  return (
    <div className={`dept-page dept-page-${dept}`}>
      <PageHero
        tone={art.heroTone}
        label={t(`dept.${dept}.kicker`)}
        title={t(`dept.${dept}.title`)}
        lead={t(`dept.${dept}.lead`)}
        media={
          <div className="dept-hero-media">
            <Photo id={art.hero} shape="arch" ratio={0.78} eager gilt sizes="(min-width: 1024px) 22vw, 60vw" position="50% 35%" />
            <Photo id={art.small} shape="arch" ratio={0.62} gilt className="small" sizes="(min-width: 1024px) 12vw, 32vw" />
          </div>
        }
      >
        <div className="hero-actions rise" style={{ ["--d" as string]: "200ms" }}>
          <LinkButton href={{ pathname: "/book", query: { dept } }} size="lg">
            {tc("cta.book")}
          </LinkButton>
          <AnchorButton href={`tel:${salon.phone.e164}`} variant="secondary" size="lg">
            <PhoneIcon className="btn-icon" />
            {phone}
          </AnchorButton>
        </div>
      </PageHero>

      <Section tone="ivory" aria-labelledby="svc-title">
        <Container className="services-layout">
          <div className="section-head">
            <SectionLabel no={1}>{t("dept.common.servicesLabel")}</SectionLabel>
            <h2 id="svc-title" className="t-d1">
              {t(`dept.${dept}.servicesTitle`)}
            </h2>
            {salon.sampleContent ? <p className="sample-note">{tc("preview.samplePrices")}</p> : null}
            <Link href="/services" className="link-cta">
              <span className="arch-dot" aria-hidden="true" />
              <span className="link-cta-text">{t("dept.common.allServices")}</span>
            </Link>
          </div>
          <div>
            {categories.map((cat) => {
              const list = services.filter((s) => s.categoryId === cat.id);
              if (!list.length) return null;
              return (
                <div key={cat.id} className="cat-block" id={cat.id}>
                  <div className="cat-head">
                    <h3 className="t-d3">{cat.name[locale]}</h3>
                    {salon.sampleContent ? <SampleBadge /> : null}
                  </div>
                  <ul className="svc-list">
                    {list.map((s) => (
                      <ServiceRow key={s.id} service={s} headingLevel={4} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </Container>
      </Section>

      <Section tone={art.teamTone} grain aria-labelledby="team-title">
        <Container>
          <div className="section-head">
            <SectionLabel no={2}>{t("dept.common.teamLabel")}</SectionLabel>
            <h2 id="team-title" className="t-d1">
              {t(`dept.${dept}.teamTitle`)}
            </h2>
            <p className="t-muted">{t("dept.common.teamNote")}</p>
          </div>
          <div className="staff-grid staff-grid--4">
            {staff.map((m) => (
              <StaffCard key={m.id} member={m} services={services} />
            ))}
          </div>
        </Container>
      </Section>

      <Section tone="ivory" aria-labelledby="photos-title">
        <Container>
          <div className="section-head section-head--row">
            <div>
              <SectionLabel no={3}>{t("dept.common.photosLabel")}</SectionLabel>
              <h2 id="photos-title" className="t-d2">
                {t(`dept.${dept}.photosTitle`)}
              </h2>
            </div>
            <div className="section-head-aside">
              <Link href="/gallery" className="link-cta">
                <span className="arch-dot" aria-hidden="true" />
                <span className="link-cta-text">{t("home.gallery.cta")}</span>
              </Link>
            </div>
          </div>
          <div className="photo-row">
            {art.photos.map((id, i) => (
              <Photo
                key={id}
                id={id}
                shape={i % 2 === 0 ? "arch" : "rect"}
                // rect slots follow a landscape photo's own ratio (up to 1.2) so small files are not blown up
                ratio={i % 2 === 0 ? 0.75 : Math.min(1.2, Math.max(0.9, salonImage(id).width / salonImage(id).height))}
                gilt={i % 2 === 0}
                sizes="(min-width: 768px) 24vw, 46vw"
              />
            ))}
          </div>
        </Container>
      </Section>

      <Section tone="butter" aria-labelledby="faq-title">
        <Container className="faq-layout">
          <div className="section-head">
            <SectionLabel no={4}>{t("dept.common.faqLabel")}</SectionLabel>
            <h2 id="faq-title" className="t-d1">
              {t(`dept.${dept}.faqTitle`)}
            </h2>
          </div>
          <div className="faq">
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {t(`dept.common.${q}`)}
                  <span className="faq-icon" aria-hidden="true" />
                </summary>
                <div className="faq-body">
                  <p>{t(`dept.common.${a}`, { phone })}</p>
                </div>
              </details>
            ))}
          </div>
        </Container>
      </Section>

      <Section tone="ivory" pad={false}>
        <Container>
          <div className="other-dept">
            <p className="t-d3">{t("dept.common.otherDept")}</p>
            <LinkButton href={other === "men" ? "/men" : "/women"} variant="secondary">
              {otherDept.name[locale]}
            </LinkButton>
          </div>
        </Container>
      </Section>

      <CtaBand />
      <StickyBookBar dept={dept} />
    </div>
  );
}
