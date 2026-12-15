"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { hreflang, routing, type Locale } from "@/i18n/routing";
import { cx } from "@/components/ui/cx";

const noopSubscribe = () => () => {};

/**
 * HU · SR · EN, always in that order. Keeps the current page (incl. dynamic params like a booking token)
 * and the query string (e.g. ?dept=men on /book).
 */
export function LanguageSwitcher({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  const t = useTranslations("common");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const params = useParams();
  // Read the query string without useSearchParams (which would force a Suspense boundary in the layout).
  const search = useSyncExternalStore(
    noopSubscribe,
    () => window.location.search,
    () => "",
  );
  const query = useMemo(() => {
    const sp = new URLSearchParams(search);
    const q: Record<string, string | string[]> = {};
    for (const key of new Set(sp.keys())) {
      const all = sp.getAll(key);
      q[key] = all.length > 1 ? all : all[0];
    }
    return Object.keys(q).length ? q : undefined;
    // pathname: re-read after client navigations
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, pathname]);

  const routeParams = { ...((params ?? {}) as Record<string, string>) };
  delete routeParams.locale;

  return (
    <nav aria-label={t("languageSwitcherLabel")} className={cx("lang", className)}>
      <ul>
        {routing.locales.map((l, i) => (
          <li key={l}>
            {i > 0 ? (
              <span className="lang-sep" aria-hidden="true">
                ·
              </span>
            ) : null}
            <Link
              // The current pathname always matches its own params, so this combination is valid.
              href={{ pathname, params: routeParams, query } as never}
              locale={l}
              hrefLang={hreflang[l]}
              lang={hreflang[l]}
              aria-current={l === locale ? "true" : undefined}
              className="lang-link"
              onClick={onNavigate}
              scroll={false}
            >
              {t(`languageShort.${l}`)}
              <span className="sr-only"> {t(`languageName.${l}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
