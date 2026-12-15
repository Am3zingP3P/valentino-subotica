import { routing, type Locale } from "@/i18n/routing";

/** Public origin for links in e-mails and calendar files. */
export function siteOrigin(headers?: Headers | null): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  const host = headers?.get("x-forwarded-host") ?? headers?.get("host");
  if (host) {
    const proto = headers?.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
    return `${proto}://${host}`;
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

function localized(pathname: keyof typeof routing.pathnames, locale: Locale): string {
  const entry = routing.pathnames[pathname];
  const path = typeof entry === "string" ? entry : entry[locale];
  return `/${locale}${path === "/" ? "" : path}`;
}

/** Localized path of the manage page, e.g. /hu/foglalas/kezeles/<token>. */
export function managePath(locale: Locale, token: string): string {
  return localized("/book/manage/[token]", locale).replace("[token]", encodeURIComponent(token));
}

export function bookPath(locale: Locale): string {
  return localized("/book", locale);
}

export function icsPath(token: string): string {
  return `/api/booking/ics/${encodeURIComponent(token)}`;
}
