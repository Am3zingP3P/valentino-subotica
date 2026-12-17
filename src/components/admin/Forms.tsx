"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { L10n, ServiceCategory } from "@/lib/types";
import type { DayHours, ServiceInput, StaffInput } from "@/lib/booking/admin";
import { formatInstant, weekdayNames } from "@/lib/booking/format";
import {
  addTimeOffAction,
  createUserAction,
  deleteClosureAction,
  deleteServiceAction,
  deleteTimeOffAction,
  saveCategoryAction,
  saveClosureAction,
  saveHoursAction,
  saveServiceAction,
  saveStaffAction,
  setPasswordAction,
  updateCustomerAction,
  updateUserAction,
} from "@/app/admin/actions";
import { Field, Msg, useAdminAction } from "./ui";

type Loc = "hu" | "sr" | "en";
const LOCALES: Loc[] = ["hu", "sr", "en"];

function L10nInputs({ label, value, onChange, textarea, required }: { label: string; value: L10n; onChange: (v: L10n) => void; textarea?: boolean; required?: boolean }) {
  const t = useTranslations("admin.services.lang");
  return (
    <fieldset className="adm-fieldset">
      <legend>{label}</legend>
      {LOCALES.map((l) => (
        <label key={l} className="adm-field">
          <span>{t(l)}</span>
          {textarea ? (
            <textarea className="adm-textarea" value={value[l] ?? ""} maxLength={400} onChange={(e) => onChange({ ...value, [l]: e.target.value })} lang={l === "sr" ? "sr-Latn" : l} />
          ) : (
            <input className="adm-input" value={value[l] ?? ""} maxLength={120} required={required} onChange={(e) => onChange({ ...value, [l]: e.target.value })} lang={l === "sr" ? "sr-Latn" : l} />
          )}
        </label>
      ))}
    </fieldset>
  );
}

export function CustomerEditor({ id, notes, consent }: { id: string; notes: string; consent: boolean }) {
  const t = useTranslations("admin");
  const { pending, message, run } = useAdminAction();
  const [v, setV] = useState({ notes, consent });
  return (
    <form
      className="adm-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateCustomerAction(id, { notes: v.notes, marketingConsent: v.consent }), t("common.saved"));
      }}
    >
      <Field label={t("customers.notes")}>
        <textarea className="adm-textarea" maxLength={2000} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      </Field>
      <label className="adm-check">
        <input type="checkbox" checked={v.consent} onChange={(e) => setV({ ...v, consent: e.target.checked })} />
        <span>{t("customers.consent")}</span>
      </label>
      <Msg message={message} />
      <div>
        <button className="adm-btn" type="submit" disabled={pending}>
          {pending ? t("common.saving") : t("common.save")}
        </button>
      </div>
    </form>
  );
}

export function ServiceEditor({
  initial,
  categories,
  staff,
}: {
  initial: ServiceInput;
  categories: ServiceCategory[];
  staff: { id: string; name: string; department: string }[];
}) {
  const t = useTranslations("admin");
  const locale = useLocale() as Loc;
  const router = useRouter();
  const { pending, message, run } = useAdminAction();
  const [v, setV] = useState<ServiceInput>(initial);
  const [price, setPrice] = useState(initial.priceRsd == null ? "" : String(initial.priceRsd));
  const cats = categories.filter((c) => c.department === v.department);
  const eligible = staff.filter((m) => m.department === v.department || m.department === "both");
  return (
    <form
      className="adm-grid2"
      onSubmit={(e) => {
        e.preventDefault();
        const priceRsd = price.trim() === "" ? null : Number(price);
        run(() => saveServiceAction({ ...v, priceRsd }), t("common.saved"), (val) => {
          if (!initial.id && val) router.replace(`/admin/services/${(val as { id: string }).id}`);
        });
      }}
    >
      <div className="adm-card adm-form">
        <div className="adm-row">
          <Field label={t("services.department")}>
            <select
              className="adm-select"
              value={v.department}
              disabled={!!initial.id}
              onChange={(e) => {
                const department = e.target.value as "men" | "women";
                setV({ ...v, department, categoryId: categories.find((c) => c.department === department)?.id ?? "", staffIds: [] });
              }}
            >
              <option value="men">{t("departments.men")}</option>
              <option value="women">{t("departments.women")}</option>
            </select>
          </Field>
          <Field label={t("services.category")}>
            <select className="adm-select" value={v.categoryId} required onChange={(e) => setV({ ...v, categoryId: e.target.value })}>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name[locale] || c.name.hu}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <L10nInputs label={t("services.name")} value={v.name} onChange={(name) => setV({ ...v, name })} required />
        <L10nInputs label={t("services.description")} value={v.description} onChange={(description) => setV({ ...v, description })} textarea />
      </div>
      <div className="adm-card adm-form">
        <div className="adm-row">
          <Field label={t("services.duration")}>
            <input className="adm-input" type="number" min={5} max={600} step={5} required value={v.durationMin} onChange={(e) => setV({ ...v, durationMin: Number(e.target.value) })} />
          </Field>
          <Field label={t("services.buffer")} hint={t("services.bufferHint")}>
            <input className="adm-input" type="number" min={0} max={120} step={5} required value={v.bufferMin} onChange={(e) => setV({ ...v, bufferMin: Number(e.target.value) })} />
          </Field>
        </div>
        <div className="adm-row">
          <Field label={t("services.price")} hint={t("services.priceHint")}>
            <input className="adm-input" type="number" min={0} step={50} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          <Field label={t("services.sort")}>
            <input className="adm-input" type="number" min={0} max={999} value={v.sort} onChange={(e) => setV({ ...v, sort: Number(e.target.value) })} />
          </Field>
        </div>
        {(
          [
            ["priceFrom", "services.priceFrom"],
            ["combinable", "services.combinable"],
            ["requiresConsultation", "services.consultation"],
            ["active", "services.active"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="adm-check">
            <input type="checkbox" checked={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} />
            <span>{t(label)}</span>
          </label>
        ))}
        <fieldset className="adm-fieldset">
          <legend>{t("services.staff")}</legend>
          {eligible.map((m) => (
            <label key={m.id} className="adm-check">
              <input
                type="checkbox"
                checked={v.staffIds.includes(m.id)}
                onChange={(e) => setV({ ...v, staffIds: e.target.checked ? [...v.staffIds, m.id] : v.staffIds.filter((x) => x !== m.id) })}
              />
              <span>{m.name}</span>
            </label>
          ))}
        </fieldset>
        <Msg message={message} />
        <div className="adm-actions">
          <button className="adm-btn" type="submit" disabled={pending}>
            {pending ? t("common.saving") : t("common.save")}
          </button>
          {initial.id ? (
            <button
              type="button"
              className="adm-btn adm-btn--danger"
              disabled={pending}
              onClick={() => {
                if (window.confirm(t("services.deleteConfirm"))) run(() => deleteServiceAction(initial.id!), undefined, () => router.replace("/admin/services"));
              }}
            >
              {t("common.delete")}
            </button>
          ) : null}
        </div>
      </div>
    </form>
  );
}

export function CategoryForm() {
  const t = useTranslations("admin");
  const { pending, message, run } = useAdminAction();
  const [v, setV] = useState<{ department: "men" | "women"; name: L10n; sort: number }>({ department: "men", name: { hu: "", sr: "", en: "" }, sort: 10 });
  return (
    <form
      className="adm-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveCategoryAction(v), t("common.saved"), () => setV({ ...v, name: { hu: "", sr: "", en: "" } }));
      }}
    >
      <div className="adm-row">
        <Field label={t("services.department")}>
          <select className="adm-select" value={v.department} onChange={(e) => setV({ ...v, department: e.target.value as "men" | "women" })}>
            <option value="men">{t("departments.men")}</option>
            <option value="women">{t("departments.women")}</option>
          </select>
        </Field>
        <Field label={t("services.sort")}>
          <input className="adm-input" type="number" value={v.sort} onChange={(e) => setV({ ...v, sort: Number(e.target.value) })} />
        </Field>
      </div>
      <L10nInputs label={t("services.name")} value={v.name} onChange={(name) => setV({ ...v, name })} required />
      <Msg message={message} />
      <div>
        <button className="adm-btn adm-btn--ghost" type="submit" disabled={pending}>
          {t("services.newCategory")}
        </button>
      </div>
    </form>
  );
}

export function StaffEditor({ initial, services }: { initial: StaffInput; services: { id: string; name: string; department: string }[] }) {
  const t = useTranslations("admin");
  const router = useRouter();
  const { pending, message, run } = useAdminAction();
  const [v, setV] = useState<StaffInput>(initial);
  const eligible = services.filter((s) => v.department === "both" || s.department === v.department);
  return (
    <form
      className="adm-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveStaffAction(v), t("common.saved"), (val) => {
          if (!initial.id && val) router.replace(`/admin/staff/${(val as { id: string }).id}`);
        });
      }}
    >
      <div className="adm-row">
        <Field label={t("staff.name")}>
          <input className="adm-input" required maxLength={80} value={v.displayName} onChange={(e) => setV({ ...v, displayName: e.target.value })} />
        </Field>
        <Field label={t("staff.department")}>
          <select className="adm-select" value={v.department} onChange={(e) => setV({ ...v, department: e.target.value as StaffInput["department"] })}>
            <option value="men">{t("departments.men")}</option>
            <option value="women">{t("departments.women")}</option>
            <option value="both">{t("staff.both")}</option>
          </select>
        </Field>
        <Field label={t("services.sort")}>
          <input className="adm-input" type="number" value={v.sort} onChange={(e) => setV({ ...v, sort: Number(e.target.value) })} />
        </Field>
      </div>
      <L10nInputs label={t("staff.role")} value={v.role} onChange={(role) => setV({ ...v, role })} />
      <L10nInputs label={t("staff.bio")} value={v.bio} onChange={(bio) => setV({ ...v, bio })} textarea />
      <label className="adm-check">
        <input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />
        <span>{t("staff.active")}</span>
      </label>
      <label className="adm-check">
        <input type="checkbox" checked={v.bookableOnline} onChange={(e) => setV({ ...v, bookableOnline: e.target.checked })} />
        <span>{t("staff.bookable")}</span>
      </label>
      <fieldset className="adm-fieldset">
        <legend>{t("staff.services")}</legend>
        {eligible.map((s) => (
          <label key={s.id} className="adm-check">
            <input
              type="checkbox"
              checked={v.serviceIds.includes(s.id)}
              onChange={(e) => setV({ ...v, serviceIds: e.target.checked ? [...v.serviceIds, s.id] : v.serviceIds.filter((x) => x !== s.id) })}
            />
            <span>{s.name}</span>
          </label>
        ))}
      </fieldset>
      <Msg message={message} />
      <div>
        <button className="adm-btn" type="submit" disabled={pending}>
          {pending ? t("common.saving") : t("common.save")}
        </button>
      </div>
    </form>
  );
}

export function HoursEditor({ staffId, initial }: { staffId: string; initial: DayHours[] }) {
  const t = useTranslations("admin");
  const locale = useLocale() as Loc;
  const names = weekdayNames(locale, "long");
  const { pending, message, run } = useAdminAction();
  const [days, setDays] = useState<DayHours[]>(initial);
  const set = (i: number, patch: Partial<DayHours>) => setDays(days.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  return (
    <form
      className="adm-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveHoursAction(staffId, days), t("common.saved"));
      }}
    >
      {days.map((d, i) => (
        <fieldset key={d.day} className="adm-fieldset">
          <legend>{names[d.day - 1]}</legend>
          <label className="adm-check">
            <input type="checkbox" checked={d.enabled} onChange={(e) => set(i, { enabled: e.target.checked })} />
            <span>{d.enabled ? `${d.start}–${d.end}` : t("staff.dayOff")}</span>
          </label>
          {d.enabled ? (
            <>
              <div className="adm-row">
                <Field label={t("closures.open")}>
                  <input className="adm-input" type="time" step={300} value={d.start} onChange={(e) => set(i, { start: e.target.value })} />
                </Field>
                <Field label={t("closures.close")}>
                  <input className="adm-input" type="time" step={300} value={d.end} onChange={(e) => set(i, { end: e.target.value })} />
                </Field>
              </div>
              {d.breaks.map((b, bi) => (
                <div key={bi} className="adm-row" style={{ alignItems: "end" }}>
                  <Field label={`${t("calendar.break")} – ${t("staff.from")}`}>
                    <input className="adm-input" type="time" step={300} value={b.start} onChange={(e) => set(i, { breaks: d.breaks.map((x, k) => (k === bi ? { ...x, start: e.target.value } : x)) })} />
                  </Field>
                  <Field label={t("staff.to")}>
                    <input className="adm-input" type="time" step={300} value={b.end} onChange={(e) => set(i, { breaks: d.breaks.map((x, k) => (k === bi ? { ...x, end: e.target.value } : x)) })} />
                  </Field>
                  <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => set(i, { breaks: d.breaks.filter((_, k) => k !== bi) })}>
                    {t("staff.removeBreak")}
                  </button>
                </div>
              ))}
              <div>
                <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => set(i, { breaks: [...d.breaks, { start: "13:00", end: "13:30" }] })}>
                  + {t("staff.addBreak")}
                </button>
              </div>
            </>
          ) : null}
        </fieldset>
      ))}
      <Msg message={message} />
      <div>
        <button className="adm-btn" type="submit" disabled={pending}>
          {t("staff.saveHours")}
        </button>
      </div>
    </form>
  );
}

export function TimeOffManager({ staffId, items, today }: { staffId: string; items: { id: string; startsAt: string; endsAt: string; reason: string | null }[]; today: string }) {
  const t = useTranslations("admin");
  const locale = useLocale() as Loc;
  const { pending, message, run } = useAdminAction();
  const [v, setV] = useState({ startDate: today, startTime: "08:00", endDate: today, endTime: "19:00", reason: "" });
  return (
    <div className="adm-form">
      {items.length === 0 ? <p className="adm-hint">{t("staff.noTimeOff")}</p> : null}
      {items.map((o) => (
        <div key={o.id} className="adm-actions" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--color-line-light, #ddd4c7)", paddingBottom: "0.5rem" }}>
          <span>
            {formatInstant(o.startsAt, locale)} – {formatInstant(o.endsAt, locale)}
            {o.reason ? <span className="adm-muted"> · {o.reason}</span> : null}
          </span>
          <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" disabled={pending} onClick={() => run(() => deleteTimeOffAction(o.id), t("common.saved"))}>
            {t("common.delete")}
          </button>
        </div>
      ))}
      <form
        className="adm-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => addTimeOffAction({ staffId, ...v }), t("common.saved"));
        }}
      >
        <div className="adm-row">
          <Field label={t("staff.from")}>
            <input className="adm-input" type="date" required value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value, endDate: v.endDate < e.target.value ? e.target.value : v.endDate })} />
          </Field>
          <Field label={"\u00a0"}>
            <input className="adm-input" type="time" step={300} required value={v.startTime} onChange={(e) => setV({ ...v, startTime: e.target.value })} aria-label={t("staff.from")} />
          </Field>
          <Field label={t("staff.to")}>
            <input className="adm-input" type="date" required value={v.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} />
          </Field>
          <Field label={"\u00a0"}>
            <input className="adm-input" type="time" step={300} required value={v.endTime} onChange={(e) => setV({ ...v, endTime: e.target.value })} aria-label={t("staff.to")} />
          </Field>
        </div>
        <Field label={t("staff.reason")}>
          <input className="adm-input" maxLength={200} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} />
        </Field>
        <Msg message={message} />
        <div>
          <button className="adm-btn" type="submit" disabled={pending}>
            {t("staff.addTimeOff")}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ClosureForm() {
  const t = useTranslations("admin");
  const { pending, message, run } = useAdminAction();
  const [v, setV] = useState({ date: "", closed: true, open: "08:00", close: "14:00", note: "" });
  return (
    <form
      className="adm-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveClosureAction(v), t("common.saved"));
      }}
    >
      <div className="adm-row">
        <Field label={t("closures.date")}>
          <input className="adm-input" type="date" required value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
        </Field>
        <Field label={t("closures.type")}>
          <select className="adm-select" value={v.closed ? "closed" : "special"} onChange={(e) => setV({ ...v, closed: e.target.value === "closed" })}>
            <option value="closed">{t("closures.closed")}</option>
            <option value="special">{t("closures.special")}</option>
          </select>
        </Field>
      </div>
      {!v.closed ? (
        <div className="adm-row">
          <Field label={t("closures.open")}>
            <input className="adm-input" type="time" step={300} value={v.open} onChange={(e) => setV({ ...v, open: e.target.value })} />
          </Field>
          <Field label={t("closures.close")}>
            <input className="adm-input" type="time" step={300} value={v.close} onChange={(e) => setV({ ...v, close: e.target.value })} />
          </Field>
        </div>
      ) : null}
      <Field label={`${t("closures.note")} (${t("common.optional")})`}>
        <input className="adm-input" maxLength={200} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
      </Field>
      <Msg message={message} />
      <div>
        <button className="adm-btn" type="submit" disabled={pending}>
          {t("closures.add")}
        </button>
      </div>
    </form>
  );
}

export function DeleteClosureButton({ id }: { id: string }) {
  const t = useTranslations("admin");
  const { pending, run } = useAdminAction();
  return (
    <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" disabled={pending} onClick={() => window.confirm(t("common.confirm")) && run(() => deleteClosureAction(id))}>
      {t("common.delete")}
    </button>
  );
}

type RoleT = "owner" | "reception" | "stylist";

export function UserCreateForm({ staff }: { staff: { id: string; name: string }[] }) {
  const t = useTranslations("admin");
  const { pending, message, run } = useAdminAction();
  const empty = { email: "", name: "", password: "", role: "reception" as RoleT, staffId: "" };
  const [v, setV] = useState(empty);
  return (
    <form
      className="adm-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createUserAction({ ...v, staffId: v.staffId || null }), t("common.saved"), () => setV(empty));
      }}
    >
      <div className="adm-row">
        <Field label={t("users.name")}>
          <input className="adm-input" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoComplete="off" />
        </Field>
        <Field label={t("users.email")}>
          <input className="adm-input" type="email" required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="off" />
        </Field>
      </div>
      <div className="adm-row">
        <Field label={t("users.role")}>
          <select className="adm-select" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as RoleT })}>
            {(["owner", "reception", "stylist"] as const).map((r) => (
              <option key={r} value={r}>
                {t(`roles.${r}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("users.staff")}>
          <select className="adm-select" value={v.staffId} onChange={(e) => setV({ ...v, staffId: e.target.value })}>
            <option value="">{t("users.noStaff")}</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={t("users.password")} hint={t("setup.passwordHint")}>
        <input className="adm-input" type="password" required minLength={10} value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} autoComplete="new-password" />
      </Field>
      <Msg message={message} />
      <div>
        <button className="adm-btn" type="submit" disabled={pending}>
          {t("users.create")}
        </button>
      </div>
    </form>
  );
}

export function UserRowEditor({ user, staff }: { user: { id: string; role: RoleT; staffId: string | null; active: boolean }; staff: { id: string; name: string }[] }) {
  const t = useTranslations("admin");
  const { pending, message, run } = useAdminAction();
  const [v, setV] = useState(user);
  const [pw, setPw] = useState("");
  return (
    <div className="adm-form">
      <div className="adm-row">
        <label className="adm-field">
          <span>{t("users.role")}</span>
          <select className="adm-select" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as RoleT })}>
            {(["owner", "reception", "stylist"] as const).map((r) => (
              <option key={r} value={r}>
                {t(`roles.${r}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="adm-field">
          <span>{t("users.staff")}</span>
          <select className="adm-select" value={v.staffId ?? ""} onChange={(e) => setV({ ...v, staffId: e.target.value || null })}>
            <option value="">{t("users.noStaff")}</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="adm-check">
        <input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />
        <span>{t("users.active")}</span>
      </label>
      <div className="adm-actions">
        <button type="button" className="adm-btn adm-btn--sm" disabled={pending} onClick={() => run(() => updateUserAction(user.id, v), t("common.saved"))}>
          {t("common.save")}
        </button>
        <input className="adm-input" style={{ maxWidth: "14rem", minHeight: 36 }} type="password" placeholder={t("users.resetPassword")} aria-label={t("users.resetPassword")} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" disabled={pending || pw.length < 10} onClick={() => run(() => setPasswordAction(user.id, pw), t("common.saved"), () => setPw(""))}>
          {t("users.resetPassword")}
        </button>
      </div>
      <Msg message={message} />
    </div>
  );
}

export function PasswordForm() {
  const t = useTranslations("admin");
  const { pending, message, run } = useAdminAction();
  const [pw, setPw] = useState("");
  return (
    <form
      className="adm-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => setPasswordAction(null, pw), t("account.saved"), () => setPw(""));
      }}
    >
      <Field label={t("account.newPassword")} hint={t("setup.passwordHint")}>
        <input className="adm-input" type="password" autoComplete="new-password" required minLength={10} value={pw} onChange={(e) => setPw(e.target.value)} />
      </Field>
      <Msg message={message} />
      <div>
        <button className="adm-btn" type="submit" disabled={pending}>
          {t("common.save")}
        </button>
      </div>
    </form>
  );
}
