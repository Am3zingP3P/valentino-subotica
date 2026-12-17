import "@/components/site/pages/pages.css";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { LinkButton } from "@/components/ui/Button";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { Wordmark } from "@/components/motion/Wordmark";

/** Localized 404 inside the site chrome (notFound() and unknown paths via (site)/[...rest]). Dark, wordmark, all languages. */
export default async function NotFound() {
  const t = await getTranslations("site.notFound");
  const tc = await getTranslations("common");
  return (
    <section data-header-overlay className="world-dark grain pg-hero pg-notice" aria-labelledby="nf-title">
      <Wordmark fit className="pg-ghost" />
      <div className="container-v">
        <div className="pg-notice-inner">
          <SectionTag no={t("label")}>Valentino</SectionTag>
          <Headline as="h1" id="nf-title" className="pg-h1" first={t("title1")} second={t("title2")} reveal />
          <p className="pg-lead">{t("body")}</p>
          <div className="pg-actions">
            <LinkButton href="/" size="lg">
              {t("home")}
            </LinkButton>
            <LinkButton href="/book" variant="secondary" size="lg">
              {tc("cta.book")}
            </LinkButton>
          </div>
          <nav aria-label={t("languages")} className="grid gap-3">
            <p className="pg-meta">{t("languages")}</p>
            <ul className="pg-langs">
              {routing.locales.map((l) => (
                <li key={l}>
                  <Link href="/" locale={l} lang={l === "sr" ? "sr-Latn" : l} hrefLang={l === "sr" ? "sr-Latn" : l}>
                    <span className="pg-lang-code" aria-hidden="true">
                      {tc(`languageShort.${l}`)}
                    </span>
                    {tc(`languageName.${l}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </section>
  );
}
