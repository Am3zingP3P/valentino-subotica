"use client";

import type { FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { normalizePhone } from "@/lib/booking/phone";
import type { BookingField, FieldErrorCode } from "@/lib/booking/public-types";
import { AlertIcon } from "./bits";

export interface DetailsState {
  name: string;
  phone: string;
  email: string;
  note: string;
  marketing: boolean;
  website: string; // honeypot
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Client-side mirror of the server rules (the server validates again). */
export function validateDetails(v: DetailsState): Partial<Record<BookingField, FieldErrorCode>> {
  const e: Partial<Record<BookingField, FieldErrorCode>> = {};
  const name = v.name.trim();
  if (!name) e.name = "required";
  else if (name.length < 2) e.name = "too_short";
  else if (name.length > 120) e.name = "too_long";
  const phone = normalizePhone(v.phone);
  if (!phone.ok) e.phone = phone.reason === "empty" ? "required" : "invalid_phone";
  if (v.email.trim() && (!EMAIL_RE.test(v.email.trim()) || v.email.length > 254)) e.email = "invalid_email";
  if (v.note.length > 500) e.note = "too_long";
  return e;
}

interface Props {
  value: DetailsState;
  onChange: (v: DetailsState) => void;
  errors: Partial<Record<BookingField, FieldErrorCode>>;
  setErrors: (e: Partial<Record<BookingField, FieldErrorCode>>) => void;
  onSubmit: () => void;
}

export function DetailsForm({ value, onChange, errors, setErrors, onSubmit }: Props) {
  const t = useTranslations("booking");
  const set = (k: keyof DetailsState, v: string | boolean) => {
    onChange({ ...value, [k]: v });
    if (errors[k as BookingField]) {
      const next = { ...errors };
      delete next[k as BookingField];
      setErrors(next);
    }
  };
  const blurCheck = (k: "name" | "phone" | "email") => {
    if (!value[k].trim()) return; // don't nag on empty optional/untouched fields
    const e = validateDetails(value)[k];
    if (e) setErrors({ ...errors, [k]: e });
  };
  const errorCount = Object.keys(errors).filter((k) => ["name", "phone", "email", "note"].includes(k)).length;

  const field = (k: "name" | "phone" | "email", type: string, autoComplete: string, extra: Record<string, string> = {}, optional = false) => {
    const err = errors[k];
    const hint = k === "phone" ? t("details.phoneHint") : k === "email" ? t("details.emailHint") : null;
    return (
      <div className="bk-field">
        <label className="bk-label" htmlFor={`bk-${k}`}>
          {t(`details.${k}`)} {optional ? <small>({t("details.optional")})</small> : null}
        </label>
        <input
          id={`bk-${k}`}
          name={k}
          className="bk-input"
          type={type}
          autoComplete={autoComplete}
          value={value[k]}
          onChange={(e) => set(k, e.target.value)}
          onBlur={() => blurCheck(k)}
          aria-invalid={err ? true : undefined}
          aria-describedby={[hint ? `bk-${k}-hint` : "", err ? `bk-${k}-err` : ""].filter(Boolean).join(" ") || undefined}
          required={!optional}
          {...extra}
        />
        {hint ? (
          <p className="bk-field-hint" id={`bk-${k}-hint`}>
            {hint}
          </p>
        ) : null}
        {err ? (
          <p className="bk-field-error" id={`bk-${k}-err`}>
            <AlertIcon size={16} /> {t(`errors.${err}`)}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <form
      className="bk-form"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {errorCount > 0 ? (
        <div className="bk-alert bk-alert--error" role="alert">
          <p style={{ display: "flex", gap: "0.5rem" }}>
            <AlertIcon /> {t("errors.summary")}
          </p>
        </div>
      ) : null}
      {field("name", "text", "name", { maxLength: "120", autoCapitalize: "words", spellCheck: "false" })}
      {field("phone", "tel", "tel", { inputMode: "tel", maxLength: "40" })}
      {field("email", "email", "email", { inputMode: "email", maxLength: "254", spellCheck: "false", autoCapitalize: "off" }, true)}

      <div className="bk-field">
        <label className="bk-label" htmlFor="bk-note">
          {t("details.note")} <small>({t("details.optional")})</small>
        </label>
        <textarea
          id="bk-note"
          name="note"
          className="bk-textarea"
          maxLength={500}
          value={value.note}
          onChange={(e) => set("note", e.target.value)}
          aria-describedby="bk-note-hint"
          aria-invalid={errors.note ? true : undefined}
        />
        <p className="bk-field-hint" id="bk-note-hint">
          {t("details.noteHint")} <span aria-hidden="true">· {t("details.noteCount", { count: value.note.length })}</span>
        </p>
      </div>

      <label className="bk-checkbox">
        <input type="checkbox" name="marketing" checked={value.marketing} onChange={(e) => set("marketing", e.target.checked)} aria-describedby="bk-mkt-hint" />
        <span>{t("details.marketing")}</span>
        <span className="bk-field-hint" id="bk-mkt-hint">
          {t("details.marketingHint")}
        </span>
      </label>

      <div className="bk-hp" aria-hidden="true">
        <label htmlFor="bk-website">{t("details.honeypot")}</label>
        <input id="bk-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={value.website} onChange={(e) => set("website", e.target.value)} />
      </div>

      <p className="bk-legal">
        {t.rich("details.legal", {
          terms: (chunks) => <Link href="/terms">{chunks}</Link>,
          privacy: (chunks) => <Link href="/privacy">{chunks}</Link>,
        })}
      </p>
      {/* Enter in a field submits → "Continue" */}
      <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
    </form>
  );
}
