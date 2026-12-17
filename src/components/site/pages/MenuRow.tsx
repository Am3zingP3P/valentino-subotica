import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import type { Service, ServiceCategory } from "@/lib/types";
import { Duration, Price, SampleBadge } from "@/components/ui/Price";
import { ArrowIcon, PhoneIcon } from "@/components/ui/Icons";

/**
 * One menu line: number, name, one line, duration, "from" price and a Book arrow that deep-links into booking
 * with the service preselected (`/book?dept=…&service=…`, the format BookingFlow reads). The arrow is stretched
 * over the row, so the whole row is the target. Consultation-only services show a note and a call link instead.
 */
export function MenuRow({ service, index, headingLevel = 3 }: { service: Service; index: number; headingLevel?: 3 | 4 }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("site.dept.common");
  const H = `h${headingLevel}` as "h3" | "h4";
  const name = service.name[locale];
  return (
    <li className="pg-row" id={`svc-${service.id}`}>
      <span className="pg-row-no" aria-hidden="true">
        {String(index).padStart(2, "0")}
      </span>
      <div className="pg-row-main">
        <H className="pg-row-name">{name}</H>
        <p className="pg-row-desc">{service.description[locale]}</p>
      </div>
      <div className="pg-row-meta">
        <Duration minutes={service.durationMin} />
        <Price service={service} />
      </div>
      {service.requiresConsultation ? (
        <div className="pg-row-consult">
          <span className="badge">{t("consultation")}</span>
          <a className="pg-link" href={`tel:${salon.phone.e164}`}>
            <PhoneIcon width={16} height={16} />
            <span className="pg-link-text">{t("callToArrange")}</span>
          </a>
        </div>
      ) : (
        <div className="pg-row-end">
          <Link
            href={{ pathname: "/book", query: { dept: service.department, service: service.id } }}
            className="pg-row-link pg-row-arrow"
            aria-label={t("bookAria", { service: name })}
          >
            <ArrowIcon />
          </Link>
        </div>
      )}
    </li>
  );
}

/** A category block: sticky head (number, name, count, sample badge) + rows. */
export function MenuCategory({
  category,
  services,
  index,
  sample,
  headingLevel = 2,
  id,
}: {
  category: ServiceCategory;
  services: Service[];
  index: number;
  sample: boolean;
  headingLevel?: 2 | 3;
  id?: string;
}) {
  const locale = useLocale() as Locale;
  const t = useTranslations("site.dept.common");
  const H = `h${headingLevel}` as "h2" | "h3";
  return (
    <section className="pg-cat" id={id} aria-labelledby={`cat-${category.id}`}>
      <div className="pg-cat-head">
        <span className="pg-cat-no" aria-hidden="true">
          {String(index).padStart(2, "0")}
        </span>
        <H id={`cat-${category.id}`} className="pg-cat-name">
          {category.name[locale]}
        </H>
        <p className="pg-meta">{t("count", { count: services.length })}</p>
        {sample ? <SampleBadge /> : null}
      </div>
      <ul className="pg-rows pg-cat-rows">
        {services.map((s, i) => (
          <MenuRow key={s.id} service={s} index={i + 1} headingLevel={headingLevel === 2 ? 3 : 4} />
        ))}
      </ul>
    </section>
  );
}
