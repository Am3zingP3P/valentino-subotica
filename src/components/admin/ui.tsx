"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { AdminResult } from "@/lib/booking/admin";

/** Translate an action error code (shared across admin forms). */
export function useErrorText() {
  const t = useTranslations("admin");
  return (code: string | undefined | null) => {
    if (!code) return "";
    const special: Record<string, string> = {
      loginInvalid: "login.invalid",
      notConfigured: "login.notConfigured",
      setupNotConfigured: "setup.notConfigured",
      invalidToken: "setup.invalidToken",
      alreadyDone: "setup.alreadyDone",
    };
    if (special[code]) return t(special[code]);
    if (code.startsWith("selection_")) return t("errors.selection");
    return t.has(`errors.${code}`) ? t(`errors.${code}`) : t("errors.generic");
  };
}

/** Run a server action from a client component and keep a status message. */
export function useAdminAction() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const errorText = useErrorText();
  function run<T>(fn: () => Promise<AdminResult<T>>, okText?: string, onOk?: (value: T | undefined) => void) {
    setMessage(null);
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) {
          if (okText) setMessage({ ok: true, text: okText });
          onOk?.(r.value);
        } else setMessage({ ok: false, text: errorText(r.error) });
      } catch {
        setMessage({ ok: false, text: errorText("generic") });
      }
    });
  }
  return { pending, message, setMessage, run };
}

export function Msg({ message }: { message: { ok: boolean; text: string } | null }) {
  return (
    <div aria-live="polite">
      {message ? (
        <p className={`adm-msg ${message.ok ? "adm-msg--ok" : "adm-msg--err"}`} role={message.ok ? "status" : "alert"}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
      {hint ? <small className="adm-hint">{hint}</small> : null}
    </label>
  );
}
