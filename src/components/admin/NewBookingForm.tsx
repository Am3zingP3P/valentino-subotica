"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { Department, Service, StaffMember } from "@/lib/types";
import { l10n } from "@/lib/booking/format";
import { canAddService } from "@/lib/booking/selection";
import { createManualBookingAction, freeTimesAction } from "@/app/admin/actions";
import { Field, Msg, useAdminAction } from "./ui";

type Loc = "hu" | "sr" | "en";

export function NewBookingForm({
  services,
  departments,
  staff,
  defaultDate,
  ownStaffId,
}: {
  services: Service[];
  departments: Department[];
  staff: StaffMember[];
  defaultDate: string;
  ownStaffId: string | null;
}) {
  const t = useTranslations("admin");
  const locale = useLocale() as Loc;
  const { pending, message, run, setMessage } = useAdminAction();
  const [dept, setDept] = useState<"men" | "women">(staff[0]?.department === "women" ? "women" : "men");
  const [selected, setSelected] = useState<string[]>([]);
  const [staffId, setStaffId] = useState(ownStaffId ?? "");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("");
  const [free, setFree] = useState<string[] | null>(null);
  const [client, setClient] = useState({ name: "", phone: "", email: "", note: "", locale: "hu" as Loc });
  const [done, setDone] = useState<{ date: string } | null>(null);

  const deptServices = services.filter((s) => s.department === dept && s.active);
  const chosen = selected.map((id) => services.find((s) => s.id === id)!).filter(Boolean);
  const qualified = useMemo(
    () => staff.filter((m) => m.active && (m.department === dept || m.department === "both") && chosen.every((s) => m.serviceIds.includes(s.id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [staff, dept, selected],
  );

  useEffect(() => {
    if (staffId && !qualified.some((m) => m.id === staffId)) setStaffId(ownStaffId && qualified.some((m) => m.id === ownStaffId) ? ownStaffId : "");
  }, [qualified, staffId, ownStaffId]);

  useEffect(() => {
    setFree(null);
    if (!selected.length || !staffId || !date) return;
    let cancelled = false;
    freeTimesAction(selected, staffId, date).then((times) => !cancelled && setFree(times));
    return () => {
      cancelled = true;
    };
  }, [selected, staffId, date]);

  const toggle = (s: Service) => {
    setTime("");
    if (selected.includes(s.id)) setSelected(selected.filter((x) => x !== s.id));
    else if (canAddService(chosen, { ...s, requiresConsultation: false })) setSelected([...selected, s.id]);
    else setSelected([s.id]);
  };

  if (done) {
    return (
      <div className="adm-card">
        <p className="adm-msg adm-msg--ok" role="status">
          {t("newBooking.success")}
        </p>
        <div className="adm-actions" style={{ marginTop: "1rem" }}>
          <Link className="adm-btn" href={`/admin?view=day&date=${done.date}`}>
            {t("newBooking.showDay")}
          </Link>
          <button
            type="button"
            className="adm-btn adm-btn--ghost"
            onClick={() => {
              setDone(null);
              setSelected([]);
              setTime("");
              setClient({ name: "", phone: "", email: "", note: "", locale: "hu" });
              setMessage(null);
            }}
          >
            {t("newBooking.another")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="adm-grid2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!selected.length) {
          setMessage({ ok: false, text: t("newBooking.pickServices") });
          return;
        }
        run(
          () => createManualBookingAction({ serviceIds: selected, staffId, date, time, name: client.name, phone: client.phone, email: client.email, note: client.note, locale: client.locale }),
          undefined,
          () => setDone({ date }),
        );
      }}
    >
      <div className="adm-card adm-form">
        <fieldset className="adm-fieldset">
          <legend>{t("newBooking.department")}</legend>
          <div className="adm-chips">
            {(["men", "women"] as const).map((d) => (
              <button key={d} type="button" className="adm-chip" aria-pressed={dept === d} onClick={() => { setDept(d); setSelected([]); setTime(""); }}>
                {l10n(departments.find((x) => x.id === d)?.name, locale) || d}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="adm-fieldset">
          <legend>{t("newBooking.services")}</legend>
          <div className="adm-chips">
            {deptServices.map((s) => (
              <button key={s.id} type="button" className="adm-chip" aria-pressed={selected.includes(s.id)} onClick={() => toggle(s)}>
                {l10n(s.name, locale)} · {s.durationMin}′
              </button>
            ))}
          </div>
        </fieldset>
        <Field label={t("newBooking.staff")}>
          <select className="adm-select" required value={staffId} onChange={(e) => { setStaffId(e.target.value); setTime(""); }}>
            <option value="" disabled>
              —
            </option>
            {qualified.map((m) => (
              <option key={m.id} value={m.id}>
                {m.displayName.hu}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("newBooking.date")}>
          <input className="adm-input" type="date" required value={date} onChange={(e) => { setDate(e.target.value); setTime(""); }} />
        </Field>
        <div className="adm-field">
          <span className="adm-label">{t("newBooking.suggested")}</span>
          {free === null ? (
            <p className="adm-hint">—</p>
          ) : free.length === 0 ? (
            <p className="adm-hint">{t("newBooking.noSuggested")}</p>
          ) : (
            <div className="adm-chips">
              {free.map((x) => (
                <button key={x} type="button" className="adm-chip" aria-pressed={time === x} onClick={() => setTime(x)}>
                  {x}
                </button>
              ))}
            </div>
          )}
        </div>
        <Field label={t("newBooking.customTime")}>
          <input className="adm-input" type="time" step={300} required value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <div className="adm-card adm-form">
        <h2>{t("newBooking.client")}</h2>
        <Field label={t("newBooking.phone")}>
          <input className="adm-input" type="tel" inputMode="tel" autoComplete="off" required value={client.phone} onChange={(e) => setClient({ ...client, phone: e.target.value })} />
        </Field>
        <Field label={t("newBooking.name")}>
          <input className="adm-input" autoComplete="off" required maxLength={120} value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })} />
        </Field>
        <Field label={`${t("newBooking.email")} (${t("common.optional")})`}>
          <input className="adm-input" type="email" autoComplete="off" value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })} />
        </Field>
        <Field label={t("newBooking.language")}>
          <select className="adm-select" value={client.locale} onChange={(e) => setClient({ ...client, locale: e.target.value as Loc })}>
            <option value="hu">Magyar</option>
            <option value="sr">Srpski</option>
            <option value="en">English</option>
          </select>
        </Field>
        <Field label={`${t("newBooking.note")} (${t("common.optional")})`}>
          <textarea className="adm-textarea" maxLength={500} value={client.note} onChange={(e) => setClient({ ...client, note: e.target.value })} />
        </Field>
        <Msg message={message} />
        <button type="submit" className="adm-btn adm-btn--saffron" disabled={pending}>
          {pending ? t("newBooking.submitting") : t("newBooking.submit")}
        </button>
      </div>
    </form>
  );
}
