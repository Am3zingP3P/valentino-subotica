"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import * as Dialog from "@radix-ui/react-dialog";
import type { L10n, WorkingHours } from "@/lib/types";
import type { AdminAppointment } from "@/lib/booking/admin";
import { formatDateLong, formatInstant, formatRsd, l10n, weekdayNames } from "@/lib/booking/format";
import { formatPhone } from "@/lib/booking/phone";
import { rescheduleAction, saveNoteAction, setStatusAction } from "@/app/admin/actions";
import { Msg, useAdminAction } from "./ui";

export interface CalAppointment extends AdminAppointment {
  date: string;
  startMin: number;
  endMin: number;
}

export interface CalData {
  view: "day" | "week" | "month";
  date: string;
  today: string;
  from: string;
  to: string;
  staffFilter: string;
  canExport: boolean;
  canCreate: boolean;
  canViewCustomers: boolean;
  staff: { id: string; name: string; role: L10n; actionable: boolean }[];
  allStaff: { id: string; name: string }[];
  appointments: CalAppointment[];
  timeOff: { id: string; staffId: string; startDate: string; startMin: number; endDate: string; endMin: number; reason: string | null }[];
  hours: WorkingHours[];
  closures: { date: string; closed: boolean; open: string | null; close: string | null }[];
  salonHours: { day: number; open: string; close: string }[];
  denied: boolean;
}

type Loc = "hu" | "sr" | "en";
const PX = 1.3;
const hm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
function weekday(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}
const ACTIVE = new Set(["booked", "confirmed", "arrived", "completed"]);
const TRANSITIONS: Record<string, string[]> = {
  booked: ["confirmed", "arrived", "completed", "no_show", "cancelled"],
  confirmed: ["arrived", "completed", "no_show", "cancelled"],
  arrived: ["completed", "no_show", "cancelled"],
  completed: ["arrived"],
  no_show: ["booked"],
  cancelled: ["booked"],
};

export function CalendarView({ data }: { data: CalData }) {
  const t = useTranslations("admin");
  const locale = useLocale() as Loc;
  const [openId, setOpenId] = useState<string | null>(null);
  const open = data.appointments.find((a) => a.id === openId) ?? null;

  const q = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ view: data.view, date: data.date, ...(data.staffFilter ? { staff: data.staffFilter } : {}), ...patch });
    if (!p.get("staff")) p.delete("staff");
    return `/admin?${p}`;
  };
  const step = data.view === "day" ? 1 : data.view === "week" ? 7 : 0;
  const prev = step ? addDays(data.date, -step) : monthShift(data.date, -1);
  const next = step ? addDays(data.date, step) : monthShift(data.date, 1);
  const activeCount = data.appointments.filter((a) => ACTIVE.has(a.status)).length;
  const router = useRouter();

  const title =
    data.view === "day"
      ? formatDateLong(data.date, locale)
      : data.view === "week"
        ? `${formatInstant(`${data.from}T12:00:00Z`, locale, { day: "numeric", month: "short" })} – ${formatInstant(`${data.to}T12:00:00Z`, locale, { day: "numeric", month: "short", year: "numeric" })}`
        : new Intl.DateTimeFormat(locale === "sr" ? "sr-Latn-RS" : locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${data.date.slice(0, 7)}-15T12:00:00Z`));

  return (
    <div>
      {data.denied ? <p className="adm-msg adm-msg--err" style={{ marginBottom: "1rem" }}>{t("calendar.denied")}</p> : null}
      <div className="adm-head">
        <h1 className="adm-title">{title}</h1>
        <span className="adm-pill">{t("calendar.count", { count: activeCount })}</span>
        <span className="adm-spacer" />
        {data.canCreate ? (
          <Link className="adm-btn adm-btn--saffron" href={`/admin/new?date=${data.date}`}>
            + {t("nav.newBooking")}
          </Link>
        ) : null}
      </div>
      <div className="adm-head">
        <div className="adm-actions">
          <Link className="adm-btn adm-btn--ghost adm-btn--sm" href={q({ date: prev })} aria-label={t("calendar.prev")}>
            ←
          </Link>
          <Link className="adm-btn adm-btn--ghost adm-btn--sm" href={q({ date: data.today })}>
            {t("calendar.today")}
          </Link>
          <Link className="adm-btn adm-btn--ghost adm-btn--sm" href={q({ date: next })} aria-label={t("calendar.next")}>
            →
          </Link>
          <label className="sr-only" htmlFor="cal-date">
            {t("calendar.pickDate")}
          </label>
          <input id="cal-date" className="adm-input" style={{ width: "auto", minHeight: 36 }} type="date" value={data.date} onChange={(e) => e.target.value && router.push(q({ date: e.target.value }))} />
        </div>
        <nav className="adm-seg" aria-label={t("calendar.views")}>
          {(["day", "week", "month"] as const).map((v) => (
            <Link key={v} href={q({ view: v })} aria-current={data.view === v ? "page" : undefined}>
              {t(`calendar.${v}`)}
            </Link>
          ))}
        </nav>
        {data.allStaff.length > 1 ? (
          <>
            <label className="sr-only" htmlFor="cal-staff">
              {t("calendar.staffFilter")}
            </label>
            <select id="cal-staff" className="adm-select" style={{ width: "auto" }} value={data.staffFilter} onChange={(e) => router.push(q({ staff: e.target.value }))}>
              <option value="">{t("calendar.allStaff")}</option>
              {data.allStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <span className="adm-spacer" />
        {data.canExport ? (
          <a className="adm-btn adm-btn--ghost adm-btn--sm" href={`/api/admin/export?from=${data.from}&to=${data.to}`}>
            {t("calendar.export")}
          </a>
        ) : null}
      </div>

      {data.staff.length === 0 ? (
        <p className="adm-msg adm-msg--err">{t("calendar.noStaff")}</p>
      ) : data.view === "day" ? (
        <DayView data={data} onOpen={setOpenId} />
      ) : data.view === "week" ? (
        <WeekView data={data} onOpen={setOpenId} q={q} />
      ) : (
        <MonthView data={data} q={q} />
      )}

      <AppointmentDrawer appt={open} data={data} onClose={() => setOpenId(null)} />
    </div>
  );
}

function monthShift(date: string, n: number) {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + n;
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
}

function salonWindow(data: CalData, date: string) {
  const special = data.closures.find((c) => c.date === date);
  if (special) return special.closed || !special.open || !special.close ? null : { open: toMin(special.open), close: toMin(special.close) };
  const h = data.salonHours.find((x) => x.day === weekday(date));
  return h ? { open: toMin(h.open), close: toMin(h.close) } : null;
}

function DayView({ data, onOpen }: { data: CalData; onOpen: (id: string) => void }) {
  const t = useTranslations("admin");
  const locale = useLocale() as Loc;
  const appts = data.appointments.filter((a) => a.date === data.date);
  const win = salonWindow(data, data.date);
  const wd = weekday(data.date);
  const startMin = Math.min(7 * 60, ...appts.map((a) => Math.floor(a.startMin / 60) * 60));
  const endMin = Math.max(20 * 60, ...appts.map((a) => Math.ceil(a.endMin / 60) * 60));
  const height = (endMin - startMin) * PX;
  const y = (min: number) => (Math.max(startMin, Math.min(endMin, min)) - startMin) * PX;
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (data.date !== data.today) return;
    const tick = () => {
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Belgrade", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
      setNow(toMin(parts));
    };
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [data.date, data.today]);
  const special = data.closures.find((c) => c.date === data.date);

  return (
    <>
      {special ? <p className="adm-msg adm-msg--info" style={{ marginBottom: "0.75rem" }}>{special.closed ? t("calendar.closed") : t("calendar.special", { hours: `${special.open}–${special.close}` })}</p> : null}
      {data.staff.length > 1 ? <p className="adm-hint" style={{ marginBottom: "0.5rem" }}>{t("calendar.scrollHint")}</p> : null}
      <div className="adm-day" role="region" aria-label={formatDateLong(data.date, locale)} tabIndex={0}>
        <div className="adm-day-grid" style={{ ["--cols" as string]: data.staff.length }}>
          <div className="adm-day-corner" />
          {data.staff.map((s) => (
            <div key={s.id} className="adm-day-head">
              {s.name}
              <small>{t("calendar.count", { count: appts.filter((a) => a.staffId === s.id && ACTIVE.has(a.status)).length })} · {l10n(s.role, locale)}</small>
            </div>
          ))}
          <div className="adm-times" style={{ height, position: "sticky" }} aria-hidden="true">
            {Array.from({ length: (endMin - startMin) / 60 + 1 }, (_, i) => (
              <span key={i} style={{ top: Math.max(8, i * 60 * PX) }}>
                {hm(startMin + i * 60)}
              </span>
            ))}
          </div>
          {data.staff.map((s) => {
            const wh = data.hours.find((h) => h.staffId === s.id && h.day === wd);
            const ws = wh && win ? Math.max(toMin(wh.start), win.open) : null;
            const we = wh && win ? Math.min(toMin(wh.end), win.close) : null;
            const blocks: { from: number; to: number; label: string }[] = [];
            if (ws == null || we == null || we <= ws) blocks.push({ from: startMin, to: endMin, label: win ? t("calendar.notWorking") : t("calendar.closed") });
            else {
              if (ws > startMin) blocks.push({ from: startMin, to: ws, label: "" });
              if (we < endMin) blocks.push({ from: we, to: endMin, label: "" });
              for (const b of wh?.breaks ?? []) blocks.push({ from: toMin(b.start), to: toMin(b.end), label: t("calendar.break") });
            }
            for (const o of data.timeOff.filter((x) => x.staffId === s.id && x.startDate <= data.date && x.endDate >= data.date)) {
              blocks.push({ from: o.startDate < data.date ? startMin : o.startMin, to: o.endDate > data.date ? endMin : o.endMin, label: `${t("calendar.timeOff")}${o.reason ? `: ${o.reason}` : ""}` });
            }
            return (
              <div key={s.id} className="adm-col" style={{ height, ["--px" as string]: `${PX}px` }}>
                {blocks.map((b, i) => (
                  <div key={i} className="adm-off" style={{ top: y(b.from), height: Math.max(0, y(b.to) - y(b.from)) }}>
                    {b.label}
                  </div>
                ))}
                {now != null && now >= startMin && now <= endMin ? <div className="adm-now" style={{ top: y(now) }} aria-hidden="true" /> : null}
                {appts
                  .filter((a) => a.staffId === s.id)
                  .map((a) => (
                    <button key={a.id} type="button" className="adm-appt" data-status={a.status} style={{ top: y(a.startMin), height: Math.max(26, y(a.endMin) - y(a.startMin) - 2) }} onClick={() => onOpen(a.id)}>
                      <span className="adm-appt-top">
                        <span className="t">
                          {hm(a.startMin)}–{hm(a.endMin)}
                        </span>
                        <b>{a.customerName}</b>
                      </span>
                      <span className="adm-appt-svc">{a.services.map((x) => l10n(x.name, locale)).join(" + ")}</span>
                      <span className="sr-only">{t(`status.${a.status}`)}</span>
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

function WeekView({ data, onOpen, q }: { data: CalData; onOpen: (id: string) => void; q: (p: Record<string, string>) => string }) {
  const t = useTranslations("admin");
  const locale = useLocale() as Loc;
  const days = Array.from({ length: 7 }, (_, i) => addDays(data.from, i));
  const staffName = new Map(data.allStaff.map((s) => [s.id, s.name]));
  return (
    <div className="adm-week">
      {days.map((d) => {
        const items = data.appointments.filter((a) => a.date === d);
        const win = salonWindow(data, d);
        return (
          <section key={d} className="adm-week-day" data-today={d === data.today}>
            <h3>
              <Link href={q({ view: "day", date: d })}>{formatInstant(`${d}T12:00:00Z`, locale, { weekday: "short", day: "numeric", month: "short" })}</Link>
            </h3>
            {!win ? <p className="adm-hint">{t("calendar.closed")}</p> : items.length === 0 ? <p className="adm-hint">{t("calendar.empty")}</p> : null}
            {items.map((a) => (
              <button key={a.id} type="button" className="adm-week-item" data-status={a.status} onClick={() => onOpen(a.id)}>
                <b className="adm-mono">{hm(a.startMin)}</b> {a.customerName}
                <br />
                <span className="adm-muted">
                  {staffName.get(a.staffId)} · {t(`status.${a.status}`)}
                </span>
              </button>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function MonthView({ data, q }: { data: CalData; q: (p: Record<string, string>) => string }) {
  const t = useTranslations("admin");
  const locale = useLocale() as Loc;
  const names = weekdayNames(locale, "short");
  const lead = weekday(data.from) - 1;
  const n = Number(data.to.slice(8));
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: n }, (_, i) => addDays(data.from, i))];
  while (cells.length % 7) cells.push(null);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of data.appointments) if (ACTIVE.has(a.status)) m.set(a.date, (m.get(a.date) ?? 0) + 1);
    return m;
  }, [data.appointments]);
  return (
    <table className="adm-month">
      <thead>
        <tr>
          {names.map((x) => (
            <th key={x} scope="col">
              {x}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <tr key={w}>
            {cells.slice(w * 7, w * 7 + 7).map((d, i) =>
              d ? (
                <td key={d} data-today={d === data.today} data-closed={!salonWindow(data, d)}>
                  <Link href={q({ view: "day", date: d })}>
                    <span className="n">{Number(d.slice(8))}</span>
                    <span className="c">{!salonWindow(data, d) ? t("calendar.closed") : counts.get(d) ? t("calendar.count", { count: counts.get(d)! }) : ""}</span>
                  </Link>
                </td>
              ) : (
                <td key={`e${i}`} style={{ background: "transparent", border: 0 }} />
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AppointmentDrawer({ appt, data, onClose }: { appt: CalAppointment | null; data: CalData; onClose: () => void }) {
  const t = useTranslations("admin");
  const locale = useLocale() as Loc;
  const { pending, message, setMessage, run } = useAdminAction();
  const [note, setNote] = useState("");
  const [move, setMove] = useState({ date: "", time: "", staffId: "" });
  useEffect(() => {
    if (!appt) return;
    setNote(appt.internalNote ?? "");
    setMove({ date: appt.date, time: hm(appt.startMin), staffId: appt.staffId });
    setMessage(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appt?.id]);
  const staffName = new Map(data.allStaff.map((s) => [s.id, s.name]));
  const actionable = appt ? data.staff.find((s) => s.id === appt.staffId)?.actionable ?? false : false;
  const moveTargets = data.staff.filter((s) => s.actionable);

  return (
    <Dialog.Root open={!!appt} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="adm-overlay" />
        <Dialog.Content className="adm-drawer" aria-describedby={undefined}>
          {appt ? (
            <>
              <div className="adm-actions" style={{ justifyContent: "space-between" }}>
                <Dialog.Title>{appt.customerName}</Dialog.Title>
                <Dialog.Close className="adm-btn adm-btn--ghost adm-btn--sm">{t("common.close")}</Dialog.Close>
              </div>
              <p style={{ margin: 0 }}>
                <span className="adm-pill" data-status={appt.status}>
                  {t(`status.${appt.status}`)}
                </span>
              </p>
              <dl className="adm-dl">
                <dt>{t("drawer.when")}</dt>
                <dd>
                  {formatDateLong(appt.date, locale)}, {hm(appt.startMin)}–{hm(appt.endMin)}
                </dd>
                <dt>{t("drawer.staff")}</dt>
                <dd>
                  {staffName.get(appt.staffId) ?? appt.staffId}
                  {appt.anyStaff ? <span className="adm-muted"> ({t("drawer.anyStaff")})</span> : null}
                </dd>
                <dt>{t("drawer.services")}</dt>
                <dd>{appt.services.map((s) => l10n(s.name, locale)).join(" + ")}</dd>
                <dt>{t("drawer.price")}</dt>
                <dd>{appt.totalPriceRsd == null ? t("common.onConsultation") : appt.priceFrom ? t("common.from", { price: formatRsd(appt.totalPriceRsd, locale) }) : formatRsd(appt.totalPriceRsd, locale)}</dd>
                <dt>{t("drawer.phone")}</dt>
                <dd>
                  <a href={`tel:${appt.customerPhone}`}>{formatPhone(appt.customerPhone)}</a>
                </dd>
                {appt.customerEmail ? (
                  <>
                    <dt>{t("drawer.email")}</dt>
                    <dd>
                      <a href={`mailto:${appt.customerEmail}`}>{appt.customerEmail}</a>
                    </dd>
                  </>
                ) : null}
                <dt>{t("drawer.source")}</dt>
                <dd>
                  {appt.source === "online" ? t("drawer.sourceOnline") : t("drawer.sourceAdmin")} · {formatInstant(appt.createdAt, locale)}
                </dd>
                {appt.customerNote ? (
                  <>
                    <dt>{t("drawer.customerNote")}</dt>
                    <dd style={{ whiteSpace: "pre-wrap" }}>{appt.customerNote}</dd>
                  </>
                ) : null}
              </dl>
              <div className="adm-actions">
                <a className="adm-btn adm-btn--ghost adm-btn--sm" href={`tel:${appt.customerPhone}`}>
                  {t("drawer.call")}
                </a>
                {data.canViewCustomers ? (
                  <Link className="adm-btn adm-btn--ghost adm-btn--sm" href={`/admin/customers/${appt.customerId}`}>
                    {t("drawer.openCustomer")}
                  </Link>
                ) : null}
              </div>
              <Msg message={message} />
              {actionable ? (
                <>
                  <fieldset className="adm-fieldset">
                    <legend>{t("drawer.status")}</legend>
                    <div className="adm-actions">
                      {TRANSITIONS[appt.status].map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`adm-btn adm-btn--sm ${s === "cancelled" || s === "no_show" ? "adm-btn--danger" : "adm-btn--ghost"}`}
                          disabled={pending}
                          onClick={() => {
                            if (s === "cancelled" && !window.confirm(t("common.confirm"))) return;
                            run(() => setStatusAction(appt.id, s), t("drawer.updated"));
                          }}
                        >
                          {t(`statusAction.${s}`)}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  {ACTIVE.has(appt.status) ? (
                    <fieldset className="adm-fieldset">
                      <legend>{t("drawer.reschedule")}</legend>
                      <div className="adm-row">
                        <label className="adm-field">
                          <span>{t("drawer.date")}</span>
                          <input className="adm-input" type="date" value={move.date} onChange={(e) => setMove({ ...move, date: e.target.value })} />
                        </label>
                        <label className="adm-field">
                          <span>{t("drawer.time")}</span>
                          <input className="adm-input" type="time" step={300} value={move.time} onChange={(e) => setMove({ ...move, time: e.target.value })} />
                        </label>
                      </div>
                      {moveTargets.length > 1 ? (
                        <label className="adm-field">
                          <span>{t("drawer.staff")}</span>
                          <select className="adm-select" value={move.staffId} onChange={(e) => setMove({ ...move, staffId: e.target.value })}>
                            {moveTargets.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : null}
                      <p className="adm-hint">{t("drawer.rescheduleHint")}</p>
                      <div>
                        <button type="button" className="adm-btn adm-btn--sm" disabled={pending || !move.date || !move.time} onClick={() => run(() => rescheduleAction(appt.id, move), t("drawer.moved"))}>
                          {t("drawer.move")}
                        </button>
                      </div>
                    </fieldset>
                  ) : null}
                  <label className="adm-field">
                    <span>{t("drawer.internalNote")}</span>
                    <textarea className="adm-textarea" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
                  </label>
                  <div>
                    <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" disabled={pending} onClick={() => run(() => saveNoteAction(appt.id, note), t("drawer.noteSaved"))}>
                      {t("drawer.saveNote")}
                    </button>
                  </div>
                </>
              ) : null}
            </>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
