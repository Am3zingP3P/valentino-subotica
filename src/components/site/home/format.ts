/** Locale helpers for the home page. Serbian is always Latin script (sr-Latn), never the Cyrillic default. */
export function intlTag(locale: string) {
  return locale === "sr" ? "sr-Latn-RS" : locale === "hu" ? "hu-HU" : "en-GB";
}

/** "2026. december" · "decembar 2026." · "December 2026" */
export function monthYear(locale: string, isoDate: string) {
  return new Intl.DateTimeFormat(intlTag(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${isoDate}T12:00:00Z`),
  );
}

/** "4,9" · "4,9" · "4.9" */
export function decimal(locale: string, value: number, digits = 1) {
  return new Intl.NumberFormat(intlTag(locale), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
