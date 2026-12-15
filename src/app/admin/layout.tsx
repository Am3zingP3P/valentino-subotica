import type { ReactNode } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import "@fontsource-variable/cormorant-garamond/wght.css";
import "@fontsource-variable/onest/wght.css";
import { loadMessages } from "@/i18n/request";
import { getAdminLocale } from "@/lib/auth/locale";
import "@/components/admin/admin.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getAdminLocale();
  const t = await getTranslations({ locale, namespace: "admin" });
  return {
    title: t("meta.title"),
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
    referrer: "no-referrer",
  };
}

/** Staff admin: its own root layout and <html>, not linked from the public site, never indexed. */
export default async function AdminRootLayout({ children }: { children: ReactNode }) {
  const locale = await getAdminLocale();
  const messages = await loadMessages(locale);
  return (
    <html lang={locale === "sr" ? "sr-Latn" : locale}>
      <body className="adm">
        <NextIntlClientProvider locale={locale} timeZone="Europe/Belgrade" messages={{ admin: messages.admin, common: messages.common }}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
