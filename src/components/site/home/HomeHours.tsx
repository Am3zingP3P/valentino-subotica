"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { belgradeNow, weekRows } from "@/components/site/hours";
import s from "./home.module.css";

const subscribe = (cb: () => void) => {
  const id = window.setInterval(cb, 60_000);
  return () => window.clearInterval(id);
};
const getDay = () => belgradeNow().day;
const getServerDay = () => 0;

/** Mon–Sun hours from salon.ts; today (Europe/Belgrade) highlighted after hydration — no layout shift. */
export function HomeHours({ caption }: { caption: string }) {
  const td = useTranslations("common.days");
  const th = useTranslations("common.hours");
  const t = useTranslations("site.home.visit");
  const today = useSyncExternalStore(subscribe, getDay, getServerDay);

  return (
    <table className={s.hours}>
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {weekRows().map((r) => {
          const isToday = today === r.day;
          return (
            <tr key={r.day} data-today={isToday || undefined}>
              <th scope="row">
                <span className={s.hoursDay}>{td(String(r.day))}</span>
                <span className={s.hoursToday} data-on={isToday || undefined} aria-hidden={!isToday || undefined}>
                  {t("today")}
                </span>
              </th>
              <td>{r.open && r.close ? t("timeRange", { open: r.open, close: r.close }) : th("closed")}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
