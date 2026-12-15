/**
 * Schema.org JSON-LD built ONLY from verified facts in src/content/salon.ts. Owned by the CONTENT/SEO agent.
 *
 *   import { JsonLd, hairSalonJsonLd, breadcrumbJsonLd } from "@/lib/seo/jsonld";
 *   <JsonLd data={hairSalonJsonLd(locale)} />
 *   <JsonLd data={breadcrumbJsonLd(locale, [{ name: t("nav.home"), page: "/" }, { name: t("nav.men"), page: "/men" }])} />
 *
 * Deliberately NOT included:
 * - aggregateRating / review: self-serving review markup on a LocalBusiness is not eligible for review rich
 *   results, and the 4.9 ★ rating belongs to Google (it is shown visibly with a link instead).
 * - priceRange: unknown until the salon confirms prices (the catalog is sample data).
 * - image: only when a real, publishable photo path is passed in.
 */
import { createElement } from "react";
import { hreflang, routing, type AppPathname, type Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { absoluteUrl, getSiteUrl, localizedUrl, type PathParams } from "./site";
import huSeo from "../../../messages/hu/seo.json";
import srSeo from "../../../messages/sr/seo.json";
import enSeo from "../../../messages/en/seo.json";

type JsonLdObject = Record<string, unknown>;

const SEO_MESSAGES: Record<Locale, typeof huSeo> = { hu: huSeo, sr: srSeo, en: enSeo };
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** Stable @id for the salon entity, so other nodes (breadcrumbs, pages) can reference it. */
export function salonId(): string {
  return `${getSiteUrl()}/#salon`;
}

/** Groups days with identical hours: Mon–Fri 08:00–19:00, Sat 08:00–14:00. Closed days are omitted (= closed). */
export function openingHoursSpecification(hours: ReadonlyArray<{ day: number; open: string; close: string }> = salon.openingHours) {
  const groups = new Map<string, string[]>();
  for (const h of [...hours].sort((a, b) => a.day - b.day)) {
    const key = `${h.open}-${h.close}`;
    const list = groups.get(key) ?? [];
    list.push(DAY_NAMES[h.day - 1]);
    groups.set(key, list);
  }
  return [...groups.entries()].map(([key, days]) => {
    const [opens, closes] = key.split("-");
    return { "@type": "OpeningHoursSpecification", dayOfWeek: days.length === 1 ? days[0] : days, opens, closes };
  });
}

export interface HairSalonJsonLdOptions {
  /** Real, publishable photo(s) of the salon (absolute or root-relative). Omitted when not provided. */
  image?: string | string[];
  /** Overrides the localized description (defaults to seo.json pages.home.description). */
  description?: string;
  /** Adds a ReserveAction pointing at the localized booking page (default true). */
  bookingAction?: boolean;
}

export function hairSalonJsonLd(locale: Locale, options: HairSalonJsonLdOptions = {}): JsonLdObject {
  const lang = routing.locales.includes(locale) ? locale : routing.defaultLocale;
  const sameAs = Object.values(salon.social).filter((v): v is string => Boolean(v));
  const images = options.image ? (Array.isArray(options.image) ? options.image : [options.image]).map(absoluteUrl) : [];

  const data: JsonLdObject = {
    "@context": "https://schema.org",
    "@type": "HairSalon",
    "@id": salonId(),
    name: salon.name,
    url: localizedUrl(lang, "/"),
    description: options.description ?? SEO_MESSAGES[lang].pages.home.description,
    telephone: salon.phone.e164,
    address: {
      "@type": "PostalAddress",
      streetAddress: salon.address.street,
      postalCode: salon.address.postalCode,
      // Official postal form (NAP consistency with the Google listing), in every language.
      addressLocality: salon.address.city.sr,
      addressCountry: salon.address.countryCode,
    },
    geo: { "@type": "GeoCoordinates", latitude: salon.geo.lat, longitude: salon.geo.lng },
    hasMap: salon.googleMapsUrl,
    openingHoursSpecification: openingHoursSpecification(),
  };

  if (salon.legalName) data.legalName = salon.legalName;
  if (salon.email) data.email = salon.email;
  if (images.length) data.image = images.length === 1 ? images[0] : images;
  if (sameAs.length) data.sameAs = sameAs;
  if (options.bookingAction !== false) {
    data.potentialAction = {
      "@type": "ReserveAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: localizedUrl(lang, "/book"),
        inLanguage: hreflang[lang],
        actionPlatform: ["https://schema.org/DesktopWebPlatform", "https://schema.org/MobileWebPlatform"],
      },
      result: { "@type": "Reservation", name: SEO_MESSAGES[lang].pages.book.title },
    };
  }
  return data;
}

export interface BreadcrumbItem {
  name: string;
  page: AppPathname;
  params?: PathParams;
}

export function breadcrumbJsonLd(locale: Locale, items: BreadcrumbItem[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: localizedUrl(locale, item.page, item.params),
    })),
  };
}

const LINE_SEPARATOR = new RegExp("\\u2028", "g");
const PARAGRAPH_SEPARATOR = new RegExp("\\u2029", "g");

/** JSON for a <script type="application/ld+json">, safe against breaking out of the script element. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(LINE_SEPARATOR, "\\u2028")
    .replace(PARAGRAPH_SEPARATOR, "\\u2029");
}

/** Server component: renders one JSON-LD block. Accepts a single object or an array (rendered as @graph-free list). */
export function JsonLd({ data }: { data: JsonLdObject | JsonLdObject[] }) {
  return createElement("script", {
    type: "application/ld+json",
    dangerouslySetInnerHTML: { __html: serializeJsonLd(data) },
  });
}
