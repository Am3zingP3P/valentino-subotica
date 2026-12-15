"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import type { AvailabilityError, AvailabilityResponse } from "@/lib/booking/public-types";
import { formatDateLong, formatMonth, weekdayNames } from "@/lib/booking/format";
import { ArrowIcon, useLoc } from "./bits";

export type AvailabilitySource = { kind: "selection"; serviceIds: string[]; staffId: string } | { kind: "token"; token: string };

interface Props {
  source: AvailabilitySource;
  date: string | null;
  time: string | null;
  onSelect: (date: string | null, time: string | null) => void;
  /** Called with availability meta (e.g. connected=false). */
  onMeta?: (meta: { connected: boolean }) => void;
}

type MonthState = { status: "loading" } | { status: "error" } | { status: "ok"; data: AvailabilityResponse };

const pad = (n: number) => String(n).padStart(2, "0");
const ym = (date: string) => ({ y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)) });
const monthKey = (y: number, m: number) => `${y}-${pad(m)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const addMonth = (y: number, m: number, d: number) => {
  const t = y * 12 + (m - 1) + d;
  return { y: Math.floor(t / 12), m: (t % 12) + 1 };
};

function todayInBelgrade(): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return parts; // YYYY-MM-DD
}

export function DateTimePicker({ source, date, time, onSelect, onMeta }: Props) {
  const t = useTranslations("booking.datetime");
  const locale = useLoc();
  const today = useMemo(todayInBelgrade, []);
  const initial = ym(date ?? today);
  const [view, setView] = useState(initial);
  const [months, setMonths] = useState<Record<string, MonthState>>({});
  const [reload, setReload] = useState(0);
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const gridRef = useRef<HTMLTableElement>(null);

  const sourceKey = source.kind === "token" ? `t:${source.token}` : `s:${source.serviceIds.join(",")}|${source.staffId}`;
  const key = `${sourceKey}#${monthKey(view.y, view.m)}`;
  const state = months[key];

  // Reset the cache when the selection changes.
  useEffect(() => {
    setMonths({});
  }, [sourceKey]);

  useEffect(() => {
    if (months[key] && reload === 0) return;
    const controller = new AbortController();
    const from = `${monthKey(view.y, view.m)}-01`;
    const to = `${monthKey(view.y, view.m)}-${pad(daysIn(view.y, view.m))}`;
    const params = new URLSearchParams({ from, to });
    if (source.kind === "token") params.set("token", source.token);
    else {
      params.set("services", source.serviceIds.join(","));
      params.set("staff", source.staffId);
    }
    setMonths((prev) => ({ ...prev, [key]: { status: "loading" } }));
    fetch(`/api/booking/availability?${params}`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        const body = (await res.json()) as AvailabilityResponse | AvailabilityError;
        if (!body.ok) throw new Error(body.error);
        setMonths((prev) => ({ ...prev, [key]: { status: "ok", data: body } }));
        onMeta?.({ connected: body.connected });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.warn("[booking] availability failed", error);
        setMonths((prev) => ({ ...prev, [key]: { status: "error" } }));
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reload]);

  const data = state?.status === "ok" ? state.data : null;
  const timesByDate = useMemo(() => new Map((data?.days ?? []).map((d) => [d.date, d.times])), [data]);
  const firstDate = data?.firstDate ?? today;
  const lastDate = data?.lastDate;
  const canPrev = monthKey(view.y, view.m) > firstDate.slice(0, 7);
  const canNext = !lastDate || monthKey(view.y, view.m) < lastDate.slice(0, 7);

  // If the selected date is in this month but no longer available, drop it.
  useEffect(() => {
    if (!data || !date || !date.startsWith(monthKey(view.y, view.m))) return;
    const times = timesByDate.get(date);
    if (!times) onSelect(null, null);
    else if (time && !times.includes(time)) onSelect(date, null);
  }, [data, date, time, timesByDate, view, onSelect]);

  // Calendar cells (weeks start on Monday).
  const cells = useMemo(() => {
    const first = new Date(Date.UTC(view.y, view.m - 1, 1)).getUTCDay();
    const lead = (first + 6) % 7;
    const n = daysIn(view.y, view.m);
    const out: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= n; d++) out.push(`${monthKey(view.y, view.m)}-${pad(d)}`);
    while (out.length % 7) out.push(null);
    return out;
  }, [view]);
  const weeks = useMemo(() => Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7)), [cells]);
  const availableDays = cells.filter((c): c is string => !!c && timesByDate.has(c));
  const tabbable = (date && date.startsWith(monthKey(view.y, view.m)) ? date : null) ?? focusDate ?? availableDays[0] ?? cells.find(Boolean) ?? null;

  const focusCell = useCallback((d: string) => {
    setFocusDate(d);
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${d}"]`)?.focus());
  }, []);

  const onGridKey = (e: KeyboardEvent<HTMLTableElement>) => {
    const target = e.target as HTMLElement;
    const current = target.dataset?.date;
    if (!current) return;
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (delta === undefined && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const day = Number(current.slice(8));
    const n = daysIn(view.y, view.m);
    let next = e.key === "Home" ? day - ((cells.indexOf(current) % 7)) : e.key === "End" ? day + (6 - (cells.indexOf(current) % 7)) : day + (delta ?? 0);
    if (next < 1) {
      if (!canPrev) return;
      const pm = addMonth(view.y, view.m, -1);
      setView(pm);
      next = daysIn(pm.y, pm.m) + next;
      focusCell(`${monthKey(pm.y, pm.m)}-${pad(next)}`);
      return;
    }
    if (next > n) {
      if (!canNext) return;
      const nm = addMonth(view.y, view.m, 1);
      setView(nm);
      focusCell(`${monthKey(nm.y, nm.m)}-${pad(next - n)}`);
      return;
    }
    focusCell(`${monthKey(view.y, view.m)}-${pad(next)}`);
  };

  const times = date ? timesByDate.get(date) ?? [] : [];
  const groups = [
    { key: "morning", items: times.filter((x) => x < "12:00") },
    { key: "afternoon", items: times.filter((x) => x >= "12:00" && x < "17:00") },
    { key: "evening", items: times.filter((x) => x >= "17:00") },
  ].filter((g) => g.items.length);
  const weekdays = weekdayNames(locale, "short");
  const weekdaysLong = weekdayNames(locale, "long");
  const loading = !state || state.status === "loading";

  return (
    <div className="bk-dt">
      <div className="bk-cal">
        <div className="bk-cal-head">
          <button type="button" className="bk-icon-btn" onClick={() => setView(addMonth(view.y, view.m, -1))} disabled={!canPrev} aria-label={t("prevMonth")}>
            <ArrowIcon dir="left" />
          </button>
          <h3 className="bk-cal-month" id="bk-cal-month" aria-live="polite">
            {formatMonth(view.y, view.m, locale)}
          </h3>
          <button type="button" className="bk-icon-btn" onClick={() => setView(addMonth(view.y, view.m, 1))} disabled={!canNext} aria-label={t("nextMonth")}>
            <ArrowIcon />
          </button>
        </div>
        <table ref={gridRef} aria-labelledby="bk-cal-month" onKeyDown={onGridKey} aria-busy={loading}>
          <thead>
            <tr>
              {weekdays.map((d, i) => (
                <th key={d} scope="col" abbr={weekdaysLong[i]}>
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, wi) => (
              <tr key={wi}>
                {week.map((d, di) =>
                  d ? (
                    <td key={d}>
                      <button
                        type="button"
                        className="bk-day"
                        data-date={d}
                        data-available={timesByDate.has(d)}
                        data-today={d === today}
                        aria-disabled={!timesByDate.has(d)}
                        aria-pressed={d === date}
                        aria-current={d === today ? "date" : undefined}
                        tabIndex={d === tabbable ? 0 : -1}
                        aria-label={(timesByDate.has(d) ? t("dayAvailable", { date: formatDateLong(d, locale) }) : t("dayUnavailable", { date: formatDateLong(d, locale) })) + (d === today ? ` (${t("today")})` : "")}
                        onClick={() => {
                          setFocusDate(d);
                          if (timesByDate.has(d)) onSelect(d, d === date ? time : null);
                        }}
                      >
                        {Number(d.slice(8))}
                      </button>
                    </td>
                  ) : (
                    <td key={`e${wi}-${di}`} aria-hidden="true" />
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="bk-legend" aria-hidden="true">
          <span>
            <i /> {t("legendFree")}
          </span>
          <span>
            <i className="none" /> {t("legendNone")}
          </span>
        </p>
      </div>

      <div aria-live="polite" aria-atomic="false">
        {state?.status === "error" ? (
          <div className="bk-alert bk-alert--error" role="alert">
            <p>{t("error")}</p>
            <div className="bk-alert-actions">
              <button type="button" className="bk-chip" onClick={() => setReload((r) => r + 1)}>
                {t("retry")}
              </button>
            </div>
          </div>
        ) : loading ? (
          <div>
            <p className="bk-muted">{t("loading")}</p>
            <div className="bk-slot-grid" aria-hidden="true">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="bk-skeleton" />
              ))}
            </div>
          </div>
        ) : !date ? (
          <p className="bk-muted">{availableDays.length ? t("pickDay") : t("noSlotsMonth")}</p>
        ) : (
          <div>
            <h3 className="bk-slots-title">{t("slotsFor", { date: formatDateLong(date, locale) })}</h3>
            <p className="bk-muted" style={{ margin: 0 }}>
              {t("slotsCount", { count: times.length })}
            </p>
            {groups.map((g) => (
              <div className="bk-slot-group" key={g.key} role="group" aria-labelledby={`bk-g-${g.key}`}>
                <h4 id={`bk-g-${g.key}`}>{t(g.key)}</h4>
                <ul className="bk-slot-grid">
                  {g.items.map((x) => (
                    <li key={x}>
                      <button type="button" className="bk-slot" aria-pressed={x === time} onClick={() => onSelect(date, x)}>
                        {x}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
