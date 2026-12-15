import { useLocale, useTranslations } from "next-intl";
import type { Service } from "@/lib/types";
import { cx } from "./cx";

/** "1.200" / "1 200" / "1,200" — grouping per locale; currency appended from messages. */
export function formatRsd(locale: string, amount: number) {
  const tag = locale === "sr" ? "sr-Latn-RS" : locale === "hu" ? "hu-HU" : "en-GB";
  return new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }).format(amount);
}

export function Price({ service, className }: { service: Pick<Service, "priceRsd" | "priceFrom">; className?: string }) {
  const locale = useLocale();
  const t = useTranslations("site.price");
  const tc = useTranslations("common.price");
  if (service.priceRsd === null) {
    return <span className={cx("price", className)}>{tc("onConsultation")}</span>;
  }
  const amount = `${formatRsd(locale, service.priceRsd)} ${tc("currency")}`;
  return <span className={cx("price", className)}>{service.priceFrom ? t("from", { price: amount }) : amount}</span>;
}

export function Duration({ minutes, className }: { minutes: number; className?: string }) {
  const t = useTranslations("common.duration");
  return <span className={cx("duration", className)}>{t("minutes", { count: minutes })}</span>;
}

export function SampleBadge({ className }: { className?: string }) {
  const t = useTranslations("common.preview");
  return <span className={cx("badge", className)}>{t("sample")}</span>;
}
