"use client";

import { useTranslations } from "next-intl";

/** Visible "Demo mode" label for booking pages (only rendered in demo mode). */
export function DemoNotice({ className }: { className?: string }) {
  const t = useTranslations("booking.demo");
  return (
    <aside className={`bk-demo${className ? ` ${className}` : ""}`} aria-label={t("label")} data-testid="demo-notice">
      <span className="bk-demo-tag">
        <span className="bk-demo-dot" aria-hidden="true" />
        {t("label")}
      </span>
      <span className="bk-demo-text">{t("ribbon")}</span>
    </aside>
  );
}
