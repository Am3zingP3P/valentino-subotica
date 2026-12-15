import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { SITEMAP_PAGES, languageAlternates, localizedUrl } from "@/lib/seo/site";

/**
 * Every public page in every locale, each with its hu / sr-Latn / en / x-default alternates.
 * Excluded on purpose: /admin (staff only, not under [locale]) and /book/manage/[token] (private links).
 * No lastModified: a build timestamp on every URL would be noise; add real dates when content has them.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return SITEMAP_PAGES.flatMap((page) =>
    routing.locales.map((locale) => ({
      url: localizedUrl(locale, page),
      alternates: { languages: languageAlternates(page) },
    })),
  );
}
