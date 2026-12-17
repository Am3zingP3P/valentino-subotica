"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { formatRsd } from "@/lib/booking/format";

export function useLoc(): Locale {
  return useLocale() as Locale;
}

/** "1 200 RSD", "1 200 RSD -tól", "Konzultáció alapján". */
export function usePriceText() {
  const locale = useLoc();
  const tc = useTranslations("common.price");
  return (priceRsd: number | null, priceFrom: boolean) => {
    if (priceRsd == null) return tc("onConsultation");
    const amount = formatRsd(priceRsd, locale);
    return priceFrom ? tc("from", { price: amount }) : amount;
  };
}

export function useDurationText() {
  const t = useTranslations("common.duration");
  return (minutes: number) => t("minutes", { count: minutes });
}

/** "3" → "03" (mono counters). */
export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 1);
  return letters.toUpperCase();
}

type IconProps = { size?: number; className?: string };

export function CheckIcon({ size = 14, className }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowIcon({ dir = "right", size = 18 }: IconProps & { dir?: "left" | "right" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true" style={dir === "left" ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M4 10h11m-4.5-5L15 10l-4.5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AlertIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}>
      <circle cx="10" cy="10" r="8.25" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 5.5v5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="10" cy="14" r="1.1" fill="currentColor" />
    </svg>
  );
}

export function PhoneGlyph({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M6.3 2.8 4.2 3.4c-.8.3-1.3 1.1-1.2 2 .6 5.4 5.2 10 10.6 10.6.9.1 1.7-.4 2-1.2l.6-2.1a1 1 0 0 0-.5-1.2l-2.5-1.2a1 1 0 0 0-1.2.3l-.9 1.1A9 9 0 0 1 7.3 8.4l1.1-.9a1 1 0 0 0 .3-1.2L7.5 3.3a1 1 0 0 0-1.2-.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CalendarGlyph({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="3" y="4.5" width="14" height="12.5" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3 8.5h14M7 2.5v4M13 2.5v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
