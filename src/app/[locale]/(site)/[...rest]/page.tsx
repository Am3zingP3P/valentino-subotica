import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

/** Any unknown path under /{locale}/… renders the localized not-found page inside the site chrome. */
export default async function CatchAll({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  notFound();
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "site.meta.notFound" });
  return { title: t("title"), description: t("description"), robots: { index: false, follow: false } };
}
