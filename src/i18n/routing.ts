import { defineRouting } from "next-intl/routing";

/**
 * Locale order is mandatory: HU → SR → EN (language selector must follow this order).
 * Serbian is Serbian Latin (sr-Latn) for hreflang.
 */
export const locales = ["hu", "sr", "en"] as const;
export type Locale = (typeof locales)[number];

export const hreflang: Record<Locale, string> = { hu: "hu", sr: "sr-Latn", en: "en" };

export const routing = defineRouting({
  locales,
  defaultLocale: "hu",
  localePrefix: "always",
  localeCookie: { name: "VALENTINO_LOCALE", maxAge: 60 * 60 * 24 * 365 },
  // hreflang is emitted by buildMetadata (sr-Latn + x-default=hu); avoid a conflicting Link header.
  alternateLinks: false,
  pathnames: {
    "/": "/",
    "/men": { hu: "/ferfi-fodraszat", sr: "/muski-frizer", en: "/mens-barbering" },
    "/women": { hu: "/noi-fodraszat", sr: "/zenski-salon", en: "/womens-salon" },
    "/services": { hu: "/szolgaltatasok", sr: "/usluge", en: "/services" },
    "/team": { hu: "/csapat", sr: "/tim", en: "/team" },
    "/gallery": { hu: "/galeria", sr: "/galerija", en: "/gallery" },
    "/about": { hu: "/rolunk", sr: "/o-nama", en: "/about" },
    "/contact": { hu: "/kapcsolat", sr: "/kontakt", en: "/contact" },
    "/book": { hu: "/foglalas", sr: "/zakazivanje", en: "/book" },
    "/book/manage/[token]": {
      hu: "/foglalas/kezeles/[token]",
      sr: "/zakazivanje/upravljanje/[token]",
      en: "/book/manage/[token]",
    },
    "/privacy": { hu: "/adatvedelem", sr: "/privatnost", en: "/privacy" },
    "/cookies": { hu: "/sutik", sr: "/kolacici", en: "/cookies" },
    "/terms": { hu: "/foglalasi-feltetelek", sr: "/uslovi-zakazivanja", en: "/booking-terms" },
  },
});

export type AppPathname = keyof typeof routing.pathnames;
