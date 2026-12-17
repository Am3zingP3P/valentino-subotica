import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { getCatalog } from "@/lib/catalog";
import { isDemoMode } from "@/lib/db";
import { buildMetadata } from "@/lib/seo/metadata";
import { BookingFlow, type PublicCatalog } from "@/components/booking/BookingFlow";

// Live data (services/staff can change in the admin); availability itself is fetched client-side.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({ locale, page: "/book" });
}

export default async function BookPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const catalog = await getCatalog();
  // Only public catalog fields reach the browser.
  const publicCatalog: PublicCatalog = {
    departments: catalog.departments,
    categories: catalog.categories,
    services: catalog.services,
    staff: catalog.staff.map((m) => ({ ...m, bio: { hu: "", sr: "", en: "" } })),
  };
  const sample = salon.sampleContent || catalog.services.some((s) => s.isSample);
  return (
    <Suspense fallback={<div className="bk" data-header="cream" aria-busy="true" />}>
      <BookingFlow catalog={publicCatalog} sample={sample} phone={salon.phone} demo={isDemoMode()} />
    </Suspense>
  );
}
