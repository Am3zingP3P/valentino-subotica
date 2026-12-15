import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";

/**
 * Messages are split per namespace and per locale to let several people edit in parallel:
 *   messages/<locale>/<namespace>.json  →  t("<namespace>.key")
 * Add a namespace by adding the JSON file in all three locales AND listing it here.
 */
export const namespaces = ["common", "site", "booking", "admin", "legal", "seo"] as const;

export async function loadMessages(locale: string) {
  const entries = await Promise.all(
    namespaces.map(async (ns) => {
      try {
        const mod = await import(`../../messages/${locale}/${ns}.json`);
        return [ns, mod.default] as const;
      } catch {
        return [ns, {}] as const;
      }
    }),
  );
  return Object.fromEntries(entries);
}

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return {
    locale,
    timeZone: "Europe/Belgrade",
    messages: await loadMessages(locale),
  };
});
