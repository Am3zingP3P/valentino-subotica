import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import type { Service } from "@/lib/types";
import { Duration, Price } from "@/components/ui/Price";
import { PhoneIcon } from "@/components/ui/Icons";
import { cx } from "@/components/ui/cx";

/** One line of the menu: name, description, duration, price, and Book (or "consultation first"). */
export function ServiceRow({
  service,
  book = true,
  headingLevel = 3,
}: {
  service: Service;
  book?: boolean;
  headingLevel?: 3 | 4;
}) {
  const locale = useLocale() as Locale;
  const t = useTranslations("site.dept.common");
  const H = `h${headingLevel}` as "h3" | "h4";
  const name = service.name[locale];
  return (
    <li className={cx("svc-row", book && "svc-row--book")} id={`svc-${service.id}`}>
      <H className="svc-name">{name}</H>
      <div className="svc-meta">
        <Price service={service} />
        <Duration minutes={service.durationMin} />
      </div>
      <p className="svc-desc">{service.description[locale]}</p>
      {book ? (
        <div className="svc-actions">
          {service.requiresConsultation ? (
            <>
              <span className="badge">{t("consultation")}</span>
              <a className="link-cta t-small" href={`tel:${salon.phone.e164}`}>
                <PhoneIcon width={16} height={16} />
                <span className="link-cta-text">{t("callToArrange")}</span>
              </a>
            </>
          ) : (
            <Link
              href={{ pathname: "/book", query: { dept: service.department, service: service.id } }}
              className="btn btn-secondary btn-sm"
              aria-label={t("bookAria", { service: name })}
            >
              {t("book")}
            </Link>
          )}
        </div>
      ) : null}
    </li>
  );
}

