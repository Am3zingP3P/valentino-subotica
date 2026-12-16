import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import "@fontsource-variable/cormorant-garamond/wght.css";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "@fontsource-variable/onest/wght.css";
import "@/styles/fonts-fix.css";
import { hreflang, routing } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { buildLayoutMetadata, siteViewport } from "@/lib/seo/metadata";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const viewport = siteViewport;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildLayoutMetadata(locale);
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "common" });
  // Staff admin strings never render under [locale]; keep them out of the client payload.
  const messages = { ...((await getMessages()) as Record<string, unknown>) };
  delete messages.admin;

  return (
    <html lang={hreflang[locale]}>
      <body>
        <NextIntlClientProvider messages={messages as never}>
          <a href="#main" className="skip-link">
            {t("skipToContent")}
          </a>
          {salon.sampleContent ? (
            <aside className="preview-banner" aria-label={t("preview.label")}>
              <div className="container-v">{t("preview.banner")}</div>
            </aside>
          ) : null}
          <SiteHeader />
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <SiteFooter />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
