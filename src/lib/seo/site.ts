/**
 * Site-wide URL + indexability helpers shared by metadata, JSON-LD, sitemap and robots.
 * Owned by the CONTENT/SEO agent. No request-time APIs here, so everything stays statically renderable.
 */
import { getPathname } from "@/i18n/navigation";
import { hreflang, routing, type AppPathname, type Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";

/**
 * Absolute origin of the site, without a trailing slash.
 * Order: NEXT_PUBLIC_SITE_URL (set this to the real domain) → VERCEL_PROJECT_PRODUCTION_URL (production
 * domain, also on preview builds) → VERCEL_URL (this deployment) → http://localhost:<PORT|3000>.
 */
export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    `http://localhost:${process.env.PORT || 3000}`;
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProtocol.replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${getSiteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

type Href = Parameters<typeof getPathname>[0]["href"];
export type PathParams = Record<string, string>;

/** Localized, locale-prefixed path for an internal pathname key, e.g. ("hu", "/privacy") → "/hu/adatvedelem". */
export function localizedPath(locale: Locale, page: AppPathname, params?: PathParams): string {
  const href = (params ? { pathname: page, params } : page) as Href;
  return getPathname({ locale, href });
}

export function localizedUrl(locale: Locale, page: AppPathname, params?: PathParams): string {
  return absoluteUrl(localizedPath(locale, page, params));
}

/**
 * hreflang map for a page: hu, sr-Latn, en and x-default (→ the Hungarian default-locale URL).
 * Keys are BCP 47 tags from routing.ts (`hreflang`), values are absolute URLs.
 */
export function languageAlternates(page: AppPathname, params?: PathParams): Record<string, string> {
  const map: Record<string, string> = {};
  for (const locale of routing.locales) map[hreflang[locale]] = localizedUrl(locale, page, params);
  map["x-default"] = localizedUrl(routing.defaultLocale, page, params);
  return map;
}

/**
 * Whether search engines may index the site.
 * false while salon.sampleContent is true (sample services/prices/team), on Vercel preview deployments,
 * or when SEO_NOINDEX=1 is set. Flip salon.sampleContent to false once the owners approve real content.
 */
export function isIndexable(): boolean {
  if (salon.sampleContent) return false;
  if (process.env.VERCEL_ENV === "preview") return false;
  if (process.env.SEO_NOINDEX === "1") return false;
  return true;
}

/** Pages that appear in the sitemap (public, indexable once real content is approved). */
export const SITEMAP_PAGES: AppPathname[] = [
  "/",
  "/men",
  "/women",
  "/services",
  "/team",
  "/gallery",
  "/about",
  "/contact",
  "/book",
  "/privacy",
  "/cookies",
  "/terms",
];

/** Postal address line in the visitor's language, e.g. "Trg Jakaba i Komora 2, 24000 Szabadka". */
export function formatAddress(locale: Locale): string {
  return `${salon.address.street}, ${salon.address.postalCode} ${salon.address.city[locale]}`;
}
