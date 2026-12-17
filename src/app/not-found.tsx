import "./globals.css";
import "@fontsource-variable/onest/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "@/components/site/pages/pages.css";
import { Wordmark } from "@/components/motion/Wordmark";

const LANGS = [
  { code: "hu", short: "HU", name: "Magyar", line: "Ez az oldal nincs itt." },
  { code: "sr-Latn", short: "SR", name: "Srpski", line: "Ove stranice nema." },
  { code: "en", short: "EN", name: "English", line: "This page isn't here." },
];

// Paths without a locale prefix are redirected by the proxy; this is the last-resort 404 (no locale, no chrome).
export default function RootNotFound() {
  return (
    <html lang="hu">
      <body className="world-dark">
        <main className="grain pg-notice" style={{ paddingTop: "4rem" }}>
          <Wordmark fit className="pg-ghost" />
          <div className="container-v">
            <div className="pg-notice-inner">
              <p className="tag">
                <span className="tag-no" aria-hidden="true">
                  404
                </span>
                <span>Valentino · Szabadka · Subotica</span>
              </p>
              <h1 className="headline pg-h1">
                {LANGS.map((l, i) => (
                  <span key={l.code} lang={l.code} className={i === 0 ? "headline-line" : "headline-line headline-l2"}>
                    {l.line}
                  </span>
                ))}
              </h1>
              <ul className="pg-langs">
                {LANGS.map((l) => (
                  <li key={l.code}>
                    <a href={`/${l.short.toLowerCase()}`} lang={l.code} hrefLang={l.code}>
                      <span className="pg-lang-code" aria-hidden="true">
                        {l.short}
                      </span>
                      {l.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
