/** Booking e-mails in HU / SR / EN. Copy lives in messages/<locale>/booking.json → "email". */
import { createTranslator } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { BOOKING_RULES } from "@/lib/booking/config";
import { formatDateLong, formatRsd, l10n } from "@/lib/booking/format";
import type { PublicBooking } from "@/lib/booking/public-types";
import hu from "../../../messages/hu/booking.json";
import sr from "../../../messages/sr/booking.json";
import en from "../../../messages/en/booking.json";

export type BookingEmailKind = "confirmation" | "reschedule" | "cancellation" | "reminder";

const MESSAGES = { hu, sr, en } as const;

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function renderBookingEmail(
  kind: BookingEmailKind,
  booking: PublicBooking,
  links: { manageUrl: string; bookUrl: string },
): RenderedEmail {
  const locale: Locale = booking.locale in MESSAGES ? booking.locale : "hu";
  const t = createTranslator({ locale, messages: MESSAGES[locale] as unknown as Record<string, unknown>, namespace: "email" as never }) as unknown as (
    key: string,
    values?: Record<string, string | number>,
  ) => string;
  const date = formatDateLong(booking.date, locale);
  const services = booking.services.map((s) => l10n(s.name, locale)).join(", ");
  const staff = booking.anyStaff ? `${l10n(booking.staff.name, locale)}` : l10n(booking.staff.name, locale);
  const total =
    booking.totalPriceRsd == null ? t("labels.priceOnSite") : booking.priceFrom ? t("labels.priceFrom", { price: formatRsd(booking.totalPriceRsd, locale) }) : formatRsd(booking.totalPriceRsd, locale);
  const address = `${salon.address.street}, ${salon.address.postalCode} ${salon.address.city[locale]}`;
  const vars = { name: booking.customerName, date, time: booking.time, services };

  const subject = t(`${kind}.subject`, vars);
  const heading = t(`${kind}.heading`, vars);
  const intro = t(`${kind}.intro`, vars);
  const cancelled = kind === "cancellation";

  const rows: [string, string][] = [
    [t("labels.when"), `${date}, ${booking.time}–${booking.endTime}`],
    [t("labels.services"), services],
    [t("labels.staff"), staff],
    [t("labels.total"), total],
    [t("labels.address"), address],
  ];

  const text = [
    heading,
    "",
    intro,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    ...(cancelled ? [`${t("bookAgain")}: ${links.bookUrl}`] : [`${t("manage")}: ${links.manageUrl}`, t("manageHint", { hours: BOOKING_RULES.cancelWindowHours })]),
    `${t("directions")}: ${salon.googleDirectionsUrl}`,
    t("callUs", { phone: salon.phone.display }),
    "",
    "– Valentino, " + address,
    t("footer"),
  ].join("\n");

  const button = (href: string, label: string, primary = true) =>
    `<a href="${esc(href)}" style="display:inline-block;padding:12px 20px;margin:4px 8px 4px 0;border-radius:999px;font-weight:600;text-decoration:none;${
      primary ? "background:#2a211c;color:#faf5ea;" : "background:#f6e7bf;color:#2a211c;border:1px solid #b89456;"
    }">${esc(label)}</a>`;

  const html = `<!doctype html>
<html lang="${locale === "sr" ? "sr-Latn" : locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#faf5ea;color:#1c1b1a;font-family:Onest,Segoe UI,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#faf5ea;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e8dcc0;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#e0a526;padding:28px 28px 22px;">
          <div style="font-family:'Cormorant Garamond',Georgia,serif;font-size:30px;line-height:1;color:#2a211c;letter-spacing:.02em;">Valentino</div>
          <div style="margin-top:6px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#2a211c;">${esc(salon.address.city[locale])}</div>
        </td></tr>
        <tr><td style="padding:28px;">
          <h1 style="margin:0 0 12px;font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;font-size:28px;line-height:1.15;color:#2a211c;">${esc(heading)}</h1>
          <p style="margin:0 0 20px;font-size:16px;line-height:1.5;">${esc(intro)}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #b89456;border-bottom:1px solid #b89456;">
            ${rows
              .map(
                ([k, v]) =>
                  `<tr><td style="padding:10px 12px 10px 0;font-size:13px;color:#5b4636;vertical-align:top;white-space:nowrap;">${esc(k)}</td><td style="padding:10px 0;font-size:15px;${
                    cancelled && k === t("labels.when") ? "text-decoration:line-through;" : ""
                  }">${esc(v)}</td></tr>`,
              )
              .join("")}
          </table>
          <p style="margin:22px 0 6px;">
            ${cancelled ? button(links.bookUrl, t("bookAgain")) : button(links.manageUrl, t("manage"))}
            ${button(salon.googleDirectionsUrl, t("directions"), false)}
          </p>
          ${cancelled ? "" : `<p style="margin:8px 0 0;font-size:13px;color:#5b4636;">${esc(t("manageHint", { hours: BOOKING_RULES.cancelWindowHours }))}</p>`}
          <p style="margin:18px 0 0;font-size:14px;">${esc(t("callUs", { phone: salon.phone.display }))}</p>
        </td></tr>
        <tr><td style="padding:16px 28px 24px;font-size:12px;color:#5b4636;border-top:1px solid #f0e6cf;">
          Valentino · ${esc(address)}<br>${esc(t("footer"))}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}
