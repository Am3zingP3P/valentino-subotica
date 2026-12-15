"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { belgradeNow, openState, weekRows, type OpenState } from "./hours";
import { cx } from "@/components/ui/cx";

/** Re-evaluates every minute; renders an empty, same-height line during SSR to avoid hydration mismatch. */
function useNow<T>(compute: () => T): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    const tick = () => setValue(compute());
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}

export function OpenStatus({ className }: { className?: string }) {
  const t = useTranslations("site.status");
  const state = useNow<OpenState>(() => openState());
  let text = " ";
  if (state) {
    if (state.open) text = t("openUntil", { time: state.closesAt });
    else if (state.opensToday) text = t("closedOpensToday", { time: state.opensAt });
    else text = t("closedOpensOn", { day: t(`nextDay.${state.opensDay}`), time: state.opensAt });
  }
  return (
    <p className={cx("status", className)} data-open={state ? String(state.open) : undefined} aria-live="polite">
      {text}
    </p>
  );
}

export function HoursTable({ className, caption }: { className?: string; caption?: string }) {
  const td = useTranslations("common.days");
  const th = useTranslations("common.hours");
  const tc = useTranslations("site.contactInfo");
  const today = useNow(() => belgradeNow().day);
  return (
    <table className={cx("hours", className)}>
      {caption ? <caption className="sr-only">{caption}</caption> : null}
      <tbody>
        {weekRows().map((r) => {
          const isToday = today === r.day;
          return (
            <tr key={r.day} data-today={isToday || undefined}>
              <th scope="row">
                {td(String(r.day))}
                {isToday ? <span className="today-tag">{tc("today")}</span> : null}
              </th>
              <td>{r.open && r.close ? tc("timeRange", { open: r.open, close: r.close }) : th("closed")}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
