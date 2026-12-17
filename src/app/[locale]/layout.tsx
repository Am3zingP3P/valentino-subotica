import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import "@fontsource-variable/onest/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import { hreflang, routing, type Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { buildLayoutMetadata, siteViewport } from "@/lib/seo/metadata";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SmoothScroll } from "@/components/motion/SmoothScroll";
import { Loader } from "@/components/motion/Loader";
import { PageCurtain } from "@/components/motion/PageCurtain";
import { ScrollFx } from "@/components/motion/ScrollFx";
import { INTRO_SCRIPT } from "@/components/motion/intro";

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
  const city = salon.address.city[locale as Locale];

  return (
    // the inline intro script adds `js` + data-intro before paint
    <html lang={hreflang[locale]} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
      </head>
      <body>
        <NextIntlClientProvider messages={messages as never}>
          <SmoothScroll>
            <a href="#main" className="skip-link">
              {t("skipToContent")}
            </a>
            <Loader address={`${salon.address.street} · ${city}`} />
            <SiteHeader preview={salon.sampleContent} />
            <main id="main" tabIndex={-1}>
              {children}
            </main>
            <SiteFooter />
            <PageCurtain />
            <ScrollFx />
          </SmoothScroll>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
