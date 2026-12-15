/** Locale-aware formatting shared by the booking UI, the admin and e-mails (client-safe). */
import type { Locale } from "@/i18n/routing";
import type { L10n } from "@/lib/types";

export const INTL_LOCALE: Record<Locale, string> = { hu: "hu-HU", sr: "sr-Latn-RS", en: "en-GB" };
export const TIME_ZONE = "Europe/Belgrade";

function utcNoon(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

/** "kedd, 2027. január 12." / "utorak, 12. januar 2027." / "Tuesday 12 January 2027" */
export function formatDateLong(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(utcNoon(date));
}

export function formatDateShort(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(utcNoon(date));
}

export function formatMonth(year: number, month: number, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 15)));
}

export function weekdayNames(locale: Locale, style: "short" | "narrow" | "long" = "short"): string[] {
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i, 12))),
  );
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale], { maximumFractionDigits: 0 }).format(value);
}

/** "1 200 RSD" */
export function formatRsd(value: number, locale: Locale): string {
  return `${formatNumber(value, locale)} RSD`;
}

export function l10n(value: L10n | Record<string, string> | null | undefined, locale: Locale): string {
  if (!value) return "";
  return (value as Record<string, string>)[locale] || (value as Record<string, string>).hu || Object.values(value)[0] || "";
}

/** Local date/time of an ISO instant in Europe/Belgrade. */
export function formatInstant(iso: string, locale: Locale, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { ...opts, timeZone: TIME_ZONE }).format(new Date(iso));
}
