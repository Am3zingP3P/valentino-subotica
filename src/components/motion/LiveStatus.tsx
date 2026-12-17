"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { salon } from "@/content/salon";
import { openState } from "@/components/site/hours";
import type { Locale } from "@/i18n/routing";
import { cx } from "@/components/ui/cx";

// One shared 30 s clock for every LiveStatus on the page.
let now = 0;
const listeners = new Set<() => void>();
let timer = 0;
function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) {
    now = Date.now();
    timer = window.setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, 30_000);
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size) {
      clearInterval(timer);
      timer = 0;
    }
  };
}
const getSnapshot = () => {
  if (!now) now = Date.now();
  // minute resolution keeps the snapshot stable between ticks
  return Math.floor(now / 60_000);
};
const getServerSnapshot = () => 0;

/**
 * Live open/closed status computed from `salon.openingHours` in Europe/Belgrade, plus the local time.
 * Hydration-safe: the server renders an invisible placeholder of the same shape; the client fills it in.
 */
export function LiveStatus({
  variant = "full",
  showClock = true,
  className,
}: {
  variant?: "full" | "compact";
  showClock?: boolean;
  className?: string;
}) {
  const t = useTranslations("common.status");
  const td = useTranslations("common.days");
  const locale = useLocale() as Locale;
  const minute = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (!minute) {
    return (
      <p className={cx("live-status live-placeholder", className)} aria-hidden="true">
        <span className="live-dot" />
        <span>{t("openUntil", { time: "00:00" })}</span>
      </p>
    );
  }

  const date = new Date(minute * 60_000);
  const st = openState(salon.openingHours, date);
  const label = st.open
    ? t("openUntil", { time: st.closesAt })
    : st.opensToday
      ? t("closedOpensToday", { time: st.opensAt })
      : t("closedOpensDay", { day: td(String(st.opensDay)), time: st.opensAt });
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: salon.timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);

  return (
    <p className={cx("live-status", className)} data-open={st.open} data-variant={variant}>
      <span className="live-dot" aria-hidden="true" />
      <span>{variant === "compact" ? (st.open ? t("open") : t("closed")) : label}</span>
      {showClock ? (
        <>
          <span className="live-sep" aria-hidden="true" />
          <span className="live-clock">
            <time>{clock}</time> {t("localTime", { city: salon.address.city[locale] })}
          </span>
        </>
      ) : null}
    </p>
  );
}
