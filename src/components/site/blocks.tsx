import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import type { Service, StaffMember } from "@/lib/types";
import { SampleBadge } from "@/components/ui/Price";
import { AnchorButton, LinkButton } from "@/components/ui/Button";
import { Section, Container } from "@/components/ui/Section";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { ArchMark, PhoneIcon, PinIcon } from "@/components/ui/Icons";
import { cx } from "@/components/ui/cx";
import { HoursTable, OpenStatus } from "./OpenHours";
export { ServiceRow } from "./ServiceRow";
import { MapBlock } from "./MapBlock";

/** Honest sample profile: no invented person, no photo; a vaulted portrait slot instead. */
export function StaffCard({ member, services }: { member: StaffMember; services: Service[] }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("site.dept.common");
  const tt = useTranslations("site.teamPage");
  const name = member.displayName[locale];
  const mine = services.filter((s) => member.serviceIds.includes(s.id));
  const dept = member.department === "both" ? undefined : member.department;
  return (
    <article className="staff-card">
      <div className="staff-portrait" aria-hidden="true">
        <span className="staff-monogram">{name.replace(/[^\p{L}\d]/gu, "").slice(0, 1)}</span>
        <ArchMark className="staff-mark" />
      </div>
      <p className="t-micro t-muted staff-portrait-note">{t("portraitSoon")}</p>
      <div className="staff-body">
        <div className="staff-head">
          <h3 className="t-d4">{name}</h3>
          {member.isSample ? <SampleBadge /> : null}
        </div>
        <p className="t-small t-muted">{member.role[locale]}</p>
        <p className="t-small mt-3">{member.bio[locale]}</p>
        {mine.length ? (
          <>
            <h4 className="staff-services-title">{tt("services")}</h4>
            <ul className="staff-services">
              {mine.map((s) => (
                <li key={s.id}>{s.name[locale]}</li>
              ))}
            </ul>
          </>
        ) : null}
        <LinkButton
          href={{ pathname: "/book", query: dept ? { staff: member.id, dept } : { staff: member.id } }}
          variant="secondary"
          size="sm"
          className="mt-5"
        >
          {t("bookWith", { name })}
        </LinkButton>
      </div>
    </article>
  );
}

/** Address + live open status + hours + directions/call + drawn map (interactive map on request). */
export function LocationBlock({ no, headingId, asPage = false }: { no?: number; headingId: string; asPage?: boolean }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("site");
  const tc = useTranslations("common.cta");
  return (
    <div className="location grid-12">
      <div className="location-text">
        {!asPage ? <SectionLabel no={no}>{t("home.location.label")}</SectionLabel> : null}
        <h2 id={headingId} className="t-d1 location-street">
          {salon.address.street}
        </h2>
        <p className="t-lead location-city">
          {salon.address.postalCode} {salon.address.city[locale]}, {t("contactInfo.squareName")}
        </p>
        <OpenStatus className="mt-6" />
        <div className="location-actions">
          <AnchorButton href={salon.googleDirectionsUrl} external newTabLabel={t("a11y.opensNewTab")}>
            <PinIcon className="btn-icon" />
            {tc("directions")}
          </AnchorButton>
          <AnchorButton href={`tel:${salon.phone.e164}`} variant="secondary">
            <PhoneIcon className="btn-icon" />
            {salon.phone.display}
          </AnchorButton>
        </div>
        <h3 className="location-hours-title">{t("contactInfo.hoursTitle")}</h3>
        <HoursTable caption={t("contactInfo.hoursTitle")} />
      </div>
      <div className="location-map">
        <MapBlock />
      </div>
    </div>
  );
}

/** Final call to action: the arch opening, saffron, with Book + phone. */
export function CtaBand() {
  const t = useTranslations("site.home.cta");
  const tc = useTranslations("common.cta");
  return (
    <Section tone="ivory" aria-labelledby="cta-title" className="cta-band">
      <Container>
        <div className="cta-arch surface-saffron grain">
          <div className="cta-inner">
            <ArchMark className="cta-mark" />
            <h2 id="cta-title" className="t-d1">
              {t("title")}
            </h2>
            <p className="t-lead cta-body">{t("body", { phone: salon.phone.display })}</p>
            <div className="cta-actions">
              <LinkButton href="/book" size="lg">
                {tc("book")}
              </LinkButton>
              <AnchorButton href={`tel:${salon.phone.e164}`} variant="secondary" size="lg">
                <PhoneIcon className="btn-icon" />
                {tc("call")}
              </AnchorButton>
            </div>
          </div>
        </div>
      </Container>
    </Section>
  );
}

/** Simple inner-page hero: label, H1, lead; optional media on the right. */
export function PageHero({
  tone,
  label,
  title,
  lead,
  children,
  media,
}: {
  tone: "ivory" | "butter" | "saffron" | "green" | "espresso";
  label?: string;
  title: string;
  lead?: string;
  children?: React.ReactNode;
  media?: React.ReactNode;
}) {
  return (
    <Section tone={tone} top grain={tone === "saffron" || tone === "green" || tone === "espresso"} className="page-hero">
      <Container className={cx("page-hero-grid", media && "has-media")}>
        <div className="page-hero-text">
          {label ? <SectionLabel>{label}</SectionLabel> : null}
          <h1 className="t-d1 page-hero-title rise">{title}</h1>
          {lead ? <p className="t-lead page-hero-lead rise" style={{ ["--d" as string]: "120ms" }}>{lead}</p> : null}
          {children}
        </div>
        {media ? <div className="page-hero-media">{media}</div> : null}
      </Container>
    </Section>
  );
}
