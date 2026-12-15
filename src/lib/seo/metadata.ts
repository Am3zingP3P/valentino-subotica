/**
 * Per-page metadata for every localized page. Owned by the CONTENT/SEO agent.
 *
 *   export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
 *     const { locale } = await params;
 *     return buildMetadata({ locale, page: "/men" });
 *   }
 *
 * Default titles/descriptions live in messages/<locale>/seo.json (`pages.<key>`), so callers never write copy.
 * Pass `title` / `description` only to override them (e.g. a staff profile page).
 */
import type { Metadata, Viewport } from "next";
import { getTranslations } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing, type AppPathname, type Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import {
  absoluteUrl,
  formatAddress,
  getSiteUrl,
  isIndexable,
  languageAlternates,
  localizedUrl,
  type PathParams,
} from "./site";

export { getSiteUrl, absoluteUrl, localizedUrl, localizedPath, languageAlternates, isIndexable } from "./site";

/** Internal pathname key (routing.ts) → message key in seo.json `pages.*`. */
export const SEO_PAGE_KEYS = {
  "/": "home",
  "/men": "men",
  "/women": "women",
  "/services": "services",
  "/team": "team",
  "/gallery": "gallery",
  "/about": "about",
  "/contact": "contact",
  "/book": "book",
  "/book/manage/[token]": "bookManage",
  "/privacy": "privacy",
  "/cookies": "cookies",
  "/terms": "terms",
} as const satisfies Record<AppPathname, string>;

export type SeoPageKey = (typeof SEO_PAGE_KEYS)[AppPathname];

/** Open Graph locale tags. */
export const OG_LOCALE: Record<Locale, string> = { hu: "hu_HU", sr: "sr_RS", en: "en_US" };

/** Pages that must never be indexed and must not expose alternates (private token links). */
const PRIVATE_PAGES: ReadonlySet<AppPathname> = new Set<AppPathname>(["/book/manage/[token]"]);

/** Bump when the OG image design changes so social networks refetch it. */
const OG_VERSION = "1";

export function ogImageUrl(locale: Locale): string {
  return absoluteUrl(`/${locale}/opengraph-image?v=${OG_VERSION}`);
}

export interface BuildMetadataOptions {
  /** Route param from `[locale]` — validated; unknown values fall back to the default locale. */
  locale: Locale | string;
  /** Internal pathname key from src/i18n/routing.ts, e.g. "/", "/men", "/book". */
  page: AppPathname;
  /** Params for dynamic pathnames, e.g. { token } for "/book/manage/[token]". */
  params?: PathParams;
  /** Overrides the page title from seo.json. The "· Valentino Szabadka/Subotica" suffix is still added. */
  title?: string;
  /** Overrides the meta description from seo.json. */
  description?: string;
  /** Force noindex for this page even when the site is indexable. */
  noindex?: boolean;
  /** Custom share image (absolute or root-relative). Defaults to the localized /[locale]/opengraph-image. */
  image?: { url: string; width?: number; height?: number; alt?: string };
}

const robotsNoIndex: Metadata["robots"] = {
  index: false,
  follow: false,
  googleBot: { index: false, follow: false },
};

const robotsIndex: Metadata["robots"] = {
  index: true,
  follow: true,
  googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
};

export async function buildMetadata(options: BuildMetadataOptions): Promise<Metadata> {
  const locale: Locale = hasLocale(routing.locales, options.locale) ? options.locale : routing.defaultLocale;
  const { page, params } = options;
  const key = SEO_PAGE_KEYS[page];
  const t = await getTranslations({ locale, namespace: "seo" });
  const values = { address: formatAddress(locale), phone: salon.phone.display };

  const pageTitle = options.title ?? t(`pages.${key}.title`, values);
  // The home title already carries the brand; every other page gets "… · Valentino Szabadka/Subotica".
  const fullTitle = key === "home" && !options.title ? pageTitle : t("titleTemplate", { title: pageTitle });
  const description = options.description ?? t(`pages.${key}.description`, values);

  const isPrivate = PRIVATE_PAGES.has(page);
  const indexable = isIndexable() && !options.noindex && !isPrivate;
  const canonical = isPrivate ? undefined : localizedUrl(locale, page, params);

  const image = options.image
    ? {
        url: absoluteUrl(options.image.url),
        width: options.image.width,
        height: options.image.height,
        alt: options.image.alt ?? t("ogImage.alt"),
      }
    : { url: ogImageUrl(locale), width: 1200, height: 630, alt: t("ogImage.alt"), type: "image/png" };

  return {
    metadataBase: new URL(getSiteUrl()),
    title: { absolute: fullTitle },
    description,
    applicationName: salon.name,
    alternates: canonical ? { canonical, languages: languageAlternates(page, params) } : undefined,
    openGraph: {
      type: "website",
      siteName: salon.name,
      locale: OG_LOCALE[locale],
      alternateLocale: routing.locales.filter((l) => l !== locale).map((l) => OG_LOCALE[l]),
      url: canonical,
      title: fullTitle,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [{ url: image.url, alt: image.alt }],
    },
    robots: indexable ? robotsIndex : robotsNoIndex,
    // Booking-management links carry a private token: never leak it via the Referer header.
    ...(isPrivate ? { referrer: "no-referrer" as const } : {}),
  };
}

/**
 * Optional defaults for src/app/[locale]/layout.tsx (SITE agent):
 *   export async function generateMetadata({ params }) { const { locale } = await params; return buildLayoutMetadata(locale); }
 * Gives pages that do not call buildMetadata a sensible title, metadataBase and noindex while sample content is live.
 */
export async function buildLayoutMetadata(localeParam: Locale | string): Promise<Metadata> {
  const locale: Locale = hasLocale(routing.locales, localeParam) ? localeParam : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "seo" });
  return {
    metadataBase: new URL(getSiteUrl()),
    title: { default: t("pages.home.title"), template: t("titleTemplate", { title: "%s" }) },
    description: t("pages.home.description"),
    applicationName: salon.name,
    robots: isIndexable() ? robotsIndex : robotsNoIndex,
    formatDetection: { telephone: false, address: false, email: false },
  };
}

/** Optional viewport export for the [locale] layout: `export const viewport = siteViewport;` */
export const siteViewport: Viewport = {
  themeColor: "#2A211C",
  colorScheme: "light",
};
