"use client";

import { useState, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { salon } from "@/content/salon";
import { formatDateLong, l10n } from "@/lib/booking/format";
import type { PublicBooking } from "@/lib/booking/public-types";
import { icsPath, managePath } from "@/lib/booking/urls";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { CalendarGlyph, CheckIcon, PhoneGlyph, useDurationText, useLoc, usePriceText } from "./bits";

export function BookingDetailsList({ booking }: { booking: PublicBooking }) {
  const t = useTranslations("booking.review");
  const ts = useTranslations("booking");
  const locale = useLoc();
  const price = usePriceText();
  const duration = useDurationText();
  return (
    <dl className="bk-review">
      <div className="bk-review-row">
        <dt>{t("when")}</dt>
        <dd>
          <strong>
            {formatDateLong(booking.date, locale)}, {booking.time}–{booking.endTime}
          </strong>
        </dd>
        <span />
      </div>
      <div className="bk-review-row">
        <dt>{t("services")}</dt>
        <dd>{booking.services.map((s) => l10n(s.name, locale)).join(", ")}</dd>
        <span />
      </div>
      <div className="bk-review-row">
        <dt>{t("staff")}</dt>
        <dd>
          {l10n(booking.staff.name, locale)}
          {booking.anyStaff ? <span className="bk-muted"> ({ts("staff.any")})</span> : null}
        </dd>
        <span />
      </div>
      <div className="bk-review-row">
        <dt>{t("duration")}</dt>
        <dd>{duration(booking.durationMin)}</dd>
        <span />
      </div>
      <div className="bk-review-row">
        <dt>{t("total")}</dt>
        <dd>{price(booking.totalPriceRsd, booking.priceFrom)}</dd>
        <span />
      </div>
    </dl>
  );
}

export function VisitBlock() {
  const t = useTranslations("booking.success");
  const locale = useLoc();
  return (
    <div className="bk-visit">
      <p style={{ margin: 0, fontWeight: 600 }}>{t("address")}</p>
      <p style={{ margin: 0 }}>
        {salon.name}, {salon.address.street}, {salon.address.postalCode} {salon.address.city[locale]}
      </p>
      <div className="bk-actions" style={{ margin: "0.5rem 0 0" }}>
        <a className="btn btn-secondary btn-sm" href={salon.googleDirectionsUrl} target="_blank" rel="noopener noreferrer">
          {t("directions")}
        </a>
        <a className="bk-tel" href={`tel:${salon.phone.e164}`}>
          <PhoneGlyph /> {salon.phone.display}
        </a>
      </div>
    </div>
  );
}

export function SuccessView({
  booking,
  token,
  email,
  headingRef,
  onAnother,
}: {
  booking: PublicBooking;
  token: string;
  email: string | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onAnother: () => void;
}) {
  const t = useTranslations("booking.success");
  const locale = useLoc();
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}${managePath(locale, token)}` : managePath(locale, token);

  return (
    <div className="bk-done" data-testid="booking-success">
      <span className="bk-done-mark" aria-hidden="true">
        <CheckIcon size={26} />
      </span>
      <SectionLabel>{t("eyebrow")}</SectionLabel>
      <h1 className="bk-title" ref={headingRef} tabIndex={-1} data-step="outcome">
        {/* Full name: the first word is the surname in Hungarian ("Kovács Anna"), so it cannot be used as a greeting. */}
        {t("title", { name: booking.customerName })}
      </h1>
      <p className="bk-intro">
        {t("body")} {email ? t("emailSent", { email }) : null}
      </p>
      <div style={{ marginTop: "1.5rem" }}>
        <BookingDetailsList booking={booking} />
      </div>
      <div className="bk-actions">
        <a className="btn btn-primary" href={icsPath(token)} download>
          <CalendarGlyph /> {t("addToCalendar")}
        </a>
        <Link className="btn btn-secondary" href={{ pathname: "/book/manage/[token]", params: { token } }}>
          {t("manage")}
        </Link>
      </div>
      <p className="bk-field-hint" style={{ marginBottom: "0.5rem" }}>
        {t("manageHint")}
      </p>
      <div className="bk-linkbox">
        <code>{url}</code>
        <button
          type="button"
          className="bk-chip"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2500);
            } catch {
              /* clipboard unavailable: the link stays visible for manual copy */
            }
          }}
        >
          {copied ? t("copied") : t("copy")}
        </button>
        <span className="sr-only" aria-live="polite">
          {copied ? t("copied") : ""}
        </span>
      </div>
      <VisitBlock />
      <p style={{ marginTop: "1.5rem" }}>
        <button type="button" className="bk-back" onClick={onAnother}>
          {t("bookAnother")}
        </button>
      </p>
    </div>
  );
}

export function NotConnectedView({
  phone,
  lines,
  headingRef,
}: {
  phone: { display: string; e164: string };
  lines: string[];
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const t = useTranslations("booking.notConnected");
  return (
    <div className="bk-done" data-testid="booking-not-connected">
      <span className="bk-done-mark" aria-hidden="true">
        <PhoneGlyph size={24} />
      </span>
      <h1 className="bk-title" ref={headingRef} tabIndex={-1} data-step="outcome">
        {t("title")}
      </h1>
      <p className="bk-intro">{t("body")}</p>
      <div className="bk-actions">
        <a className="btn btn-primary btn-lg" href={`tel:${phone.e164}`}>
          <PhoneGlyph /> {t("call", { phone: phone.display })}
        </a>
      </div>
      {lines.length ? (
        <div className="bk-alert bk-alert--info">
          <p style={{ fontWeight: 600 }}>{t("choice")}</p>
          {lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
