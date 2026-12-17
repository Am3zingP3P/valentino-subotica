"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { enterDemoAction, loginAction, setupOwnerAction } from "@/app/admin/actions";
import { useErrorText } from "./ui";

export function LoginForm({ showSetup }: { showSetup: boolean }) {
  const t = useTranslations("admin.login");
  const errorText = useErrorText();
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="adm-form">
      {state?.error ? (
        <p className="adm-msg adm-msg--err" role="alert">
          {errorText(state.error)}
        </p>
      ) : null}
      <label className="adm-field">
        <span>{t("email")}</span>
        <input key={state?.email ?? ""} className="adm-input" type="email" name="email" autoComplete="username" required inputMode="email" autoCapitalize="off" defaultValue={state?.email ?? ""} />
      </label>
      <label className="adm-field">
        <span>{t("password")}</span>
        <input className="adm-input" type="password" name="password" autoComplete="current-password" required autoFocus={!!state?.error} />
      </label>
      <button className="adm-btn" type="submit" disabled={pending}>
        {pending ? t("submitting") : t("submit")}
      </button>
      {showSetup ? (
        <p className="adm-hint" style={{ textAlign: "center" }}>
          <Link href="/admin/setup">{t("setup")}</Link>
        </p>
      ) : null}
    </form>
  );
}

export function SetupForm() {
  const t = useTranslations("admin.setup");
  const errorText = useErrorText();
  const [state, action, pending] = useActionState(setupOwnerAction, undefined);
  if (state?.done) {
    return (
      <div className="adm-form">
        <p className="adm-msg adm-msg--ok" role="status">
          {t("done")}
        </p>
        <Link className="adm-btn" href="/admin/login">
          {t("toLogin")}
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="adm-form">
      {state?.error ? (
        <p className="adm-msg adm-msg--err" role="alert">
          {errorText(state.error)}
        </p>
      ) : null}
      <label className="adm-field">
        <span>{t("token")}</span>
        <input className="adm-input" type="password" name="token" autoComplete="off" required />
      </label>
      <label className="adm-field">
        <span>{t("name")}</span>
        <input className="adm-input" name="name" autoComplete="name" required maxLength={120} />
      </label>
      <label className="adm-field">
        <span>{t("email")}</span>
        <input className="adm-input" type="email" name="email" autoComplete="username" required inputMode="email" autoCapitalize="off" />
      </label>
      <label className="adm-field">
        <span>{t("password")}</span>
        <input className="adm-input" type="password" name="password" autoComplete="new-password" required minLength={10} aria-describedby="pw-hint" />
        <small className="adm-hint" id="pw-hint">
          {t("passwordHint")}
        </small>
      </label>
      <button className="adm-btn" type="submit" disabled={pending}>
        {pending ? t("submitting") : t("submit")}
      </button>
    </form>
  );
}

/** Demo mode only: one-click entry + the visible demo credentials. */
export function DemoAccessPanel({ email, password }: { email: string; password: string }) {
  const t = useTranslations("admin.demo");
  const tl = useTranslations("admin.login");
  const errorText = useErrorText();
  const [state, action, pending] = useActionState(enterDemoAction, undefined);
  return (
    <section className="adm-demo-panel" aria-labelledby="adm-demo-title">
      <p className="adm-demo-panel-tag">
        <span className="adm-demo-dot" aria-hidden="true" /> {t("label")}
      </p>
      <h2 id="adm-demo-title">{t("panelTitle")}</h2>
      <p className="adm-sub">{t("panelBody")}</p>
      {state?.error ? (
        <p className="adm-msg adm-msg--err" role="alert">
          {errorText(state.error)}
        </p>
      ) : null}
      <form action={action}>
        <button className="adm-btn adm-btn--ember" type="submit" disabled={pending} data-testid="enter-demo">
          {pending ? t("entering") : t("enter")} <span aria-hidden="true">→</span>
        </button>
      </form>
      <dl className="adm-demo-creds" aria-label={t("credentials")}>
        <div>
          <dt>{tl("email")}</dt>
          <dd>
            <code>{email}</code>
          </dd>
        </div>
        <div>
          <dt>{tl("password")}</dt>
          <dd>
            <code>{password}</code>
          </dd>
        </div>
      </dl>
    </section>
  );
}
