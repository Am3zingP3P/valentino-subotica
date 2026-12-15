/**
 * Shared long-form layout for the legal documents: hero, draft notice, table of contents (sticky on desktop,
 * collapsible on mobile), numbered sections, controller/cookie cards, related links and contact.
 * Server component, no client JavaScript.
 */
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { Container, Section } from "@/components/ui";
import { JsonLd, breadcrumbJsonLd } from "@/lib/seo/jsonld";
import { formatAddress } from "@/lib/seo/site";
import { RichText } from "./RichText";
import { COOKIES, LEGAL_LAST_UPDATED, LEGAL_PARAMS, RELATED, SECTIONS, type LegalDoc } from "./content";
import styles from "./legal.module.css";

const INTL_LOCALE: Record<Locale, string> = { hu: "hu-HU", sr: "sr-Latn-RS", en: "en-GB" };

function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { dateStyle: "long", timeZone: "Europe/Belgrade" }).format(
    new Date(`${iso}T12:00:00Z`),
  );
}

function Tbc({ label }: { label: string }) {
  return <span className={styles.tbc}>{label}</span>;
}

function ArchOrnament() {
  return (
    <svg className={styles.ornament} viewBox="0 0 400 520" fill="none" aria-hidden="true" focusable="false">
      <path d="M20 520V200a180 180 0 0 1 360 0v320" stroke="currentColor" strokeWidth="1.25" />
      <path d="M44 520V200a156 156 0 0 1 312 0v320" stroke="currentColor" strokeWidth="1.25" />
      <path d="M104 520V214a96 96 0 0 1 192 0v306" stroke="currentColor" strokeWidth="0.75" opacity="0.6" />
    </svg>
  );
}

export async function LegalPage({ doc, locale }: { doc: LegalDoc; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "legal" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const address = formatAddress(locale);
  const values = { ...LEGAL_PARAMS, phone: salon.phone.display, address };
  const sections = SECTIONS[doc];
  const title = t(`${doc}.title`);
  const tocItems = sections.map((id) => ({ id, heading: t(`${doc}.sections.${id}.heading`) }));
  const docTitle = (d: LegalDoc) => t(`${d}.title`);
  const tbc = t("ui.tbc");

  const tocList = (
    <ol className={styles.tocList}>
      {tocItems.map((s) => (
        <li key={s.id}>
          <a href={`#${s.id}`}>{s.heading}</a>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd(locale, [
          { name: tc("nav.home"), page: "/" },
          { name: title, page: `/${doc}` },
        ])}
      />

      <Section tone="butter" top pad={false} grain className={styles.hero} aria-labelledby="legal-title">
        <ArchOrnament />
        <Container>
          <div className={styles.heroInner}>
            <nav aria-label={t("ui.breadcrumbLabel")}>
              <ol className={styles.crumbs}>
                <li>
                  <Link href="/">{tc("nav.home")}</Link>
                </li>
                <li aria-current="page">{title}</li>
              </ol>
            </nav>
            <p className="label">
              <span className="label-rule" aria-hidden="true" />
              <span>{t("ui.eyebrow")}</span>
            </p>
            <h1 id="legal-title" className={styles.title}>
              {title}
            </h1>
            <p className={styles.lede}>{t(`${doc}.lede`)}</p>
            <div className={styles.meta}>
              <span>{t("ui.lastUpdated", { date: formatDate(LEGAL_LAST_UPDATED, locale) })}</span>
              <span className={styles.draftBadge}>{t("ui.draftBadge")}</span>
            </div>
          </div>
        </Container>
      </Section>

      <Section tone="ivory" pad={false} className={styles.body}>
        <Container>
          <div className={styles.layout}>
            <nav className={styles.tocDesktop} aria-label={t("ui.toc")}>
              <p className={styles.tocTitle}>{t("ui.toc")}</p>
              {tocList}
            </nav>

            <article className={styles.article} id="legal-article">
              <div className={styles.notice} role="note">
                <strong>{t("ui.draftTitle")}</strong>
                <p>{t("ui.draftBody")}</p>
              </div>

              {doc === "terms" && salon.sampleContent ? (
                <div className={`${styles.notice} ${styles.noticePreview}`} role="note">
                  <strong>{t("ui.previewLabel")}</strong>
                  <p>{t("terms.sampleNotice", values)}</p>
                </div>
              ) : null}

              <details className={styles.tocMobile} style={{ margin: "2rem 0 2.5rem" }}>
                <summary>{t("ui.tocMobile")}</summary>
                {tocList}
              </details>

              {sections.map((id, index) => (
                <section key={id} id={id} className={styles.section} aria-labelledby={`${id}-h`}>
                  <span className={styles.sectionNo} aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h2 id={`${id}-h`} className={styles.h2}>
                    {t(`${doc}.sections.${id}.heading`)}
                  </h2>
                  <RichText className={styles.prose} text={t(`${doc}.sections.${id}.body`, values)} />

                  {doc === "privacy" && id === "controller" ? (
                    <div className={styles.card}>
                      <h3 className={styles.cardTitle}>{t("controller.title")}</h3>
                      <dl className={styles.dl}>
                        <dt>{t("controller.tradeName")}</dt>
                        <dd>{salon.name}</dd>
                        <dt>{t("controller.legalName")}</dt>
                        <dd>{salon.legalName ?? <Tbc label={tbc} />}</dd>
                        <dt>{t("controller.taxId")}</dt>
                        <dd>
                          <Tbc label={tbc} />
                        </dd>
                        <dt>{t("controller.registrationNumber")}</dt>
                        <dd>
                          <Tbc label={tbc} />
                        </dd>
                        <dt>{t("controller.address")}</dt>
                        <dd>{address}</dd>
                        <dt>{t("controller.phone")}</dt>
                        <dd>
                          <a href={`tel:${salon.phone.e164}`}>{salon.phone.display}</a>
                        </dd>
                        <dt>{t("controller.email")}</dt>
                        <dd>{salon.email ? <a href={`mailto:${salon.email}`}>{salon.email}</a> : <Tbc label={tbc} />}</dd>
                      </dl>
                      <p className={styles.cardNote}>{t("controller.note")}</p>
                    </div>
                  ) : null}

                  {doc === "cookies" && id === "list"
                    ? COOKIES.map((c) => (
                        <div key={c.id} className={styles.card}>
                          <h3 className={styles.cardTitle}>
                            {c.name ? <code>{c.name}</code> : <Tbc label={tbc} />}
                          </h3>
                          <dl className={styles.dl}>
                            <dt>{t("cookies.table.purpose")}</dt>
                            <dd>{t(`cookies.table.rows.${c.id}.purpose`)}</dd>
                            <dt>{t("cookies.table.type")}</dt>
                            <dd>{t(`cookies.table.rows.${c.id}.type`)}</dd>
                            <dt>{t("cookies.table.duration")}</dt>
                            <dd>{t(`cookies.table.rows.${c.id}.duration`)}</dd>
                            <dt>{t("cookies.table.setWhen")}</dt>
                            <dd>{t(`cookies.table.rows.${c.id}.setWhen`)}</dd>
                          </dl>
                        </div>
                      ))
                    : null}
                </section>
              ))}

              <div className={styles.endGrid}>
                <div>
                  <h2 className={styles.endTitle}>{t("ui.related")}</h2>
                  <ul className={styles.endList}>
                    {RELATED[doc].map((d) => (
                      <li key={d}>
                        <Link href={`/${d}`} className="link">
                          {docTitle(d)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h2 className={styles.endTitle}>{t("ui.contactTitle")}</h2>
                  <p className="t-small t-muted" style={{ margin: 0 }}>
                    {t("ui.contactBody")}
                  </p>
                  <p className={styles.contactLines}>
                    <span>
                      {t("ui.phoneLabel")}:{" "}
                      <a className="link" href={`tel:${salon.phone.e164}`}>
                        {salon.phone.display}
                      </a>
                    </span>
                    <span>
                      {t("ui.addressLabel")}:{" "}
                      <a className="link" href={salon.googleMapsUrl} rel="noopener">
                        {address}
                      </a>
                    </span>
                  </p>
                </div>
              </div>

              <a href="#legal-title" className={`${styles.toTop} link`}>
                {t("ui.backToTop")}
              </a>
            </article>
          </div>
        </Container>
      </Section>
    </>
  );
}
