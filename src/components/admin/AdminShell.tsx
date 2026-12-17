"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { logoutAction, setAdminLocaleAction } from "@/app/admin/actions";

export interface NavItem {
  href: string;
  key: string;
}

export function AdminShell({ items, userName, roleLabel, demo = false, children }: { items: NavItem[]; userName: string; roleLabel: string; demo?: boolean; children: ReactNode }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  const locale = useLocale();
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  return (
    <>
      {demo ? <AdminDemoRibbon /> : null}
      <header className="adm-bar">
        <div className="adm-bar-row">
          <Link href="/admin" className="adm-brand">
            <b>Valentino</b>
            <span>{t("brand")}</span>
          </Link>
          <div className="adm-bar-tools">
            <span className="adm-user">
              {t("nav.signedInAs", { name: userName })} · {roleLabel}
            </span>
            <label className="sr-only" htmlFor="adm-lang">
              {t("nav.language")}
            </label>
            <select id="adm-lang" className="adm-select-dark" value={locale} onChange={(e) => setAdminLocaleAction(e.target.value)}>
              <option value="hu">HU</option>
              <option value="sr">SR</option>
              <option value="en">EN</option>
            </select>
            <form action={logoutAction}>
              <button type="submit" className="adm-linkbtn">
                {t("nav.logout")}
              </button>
            </form>
          </div>
        </div>
        <nav className="adm-nav" aria-label={t("nav.main")}>
          {items.map((item) => (
            <Link key={item.href} href={item.href} aria-current={active(item.href) ? "page" : undefined}>
              {t(`nav.${item.key}`)}
            </Link>
          ))}
        </nav>
      </header>
      <main className="adm-main" id="main">
        {children}
      </main>
    </>
  );
}

/** Thin ribbon above the admin bar in demo mode. */
export function AdminDemoRibbon() {
  const t = useTranslations("admin.demo");
  return (
    <aside className="adm-demo" aria-label={t("label")} data-testid="demo-notice">
      <span className="adm-demo-tag">
        <span className="adm-demo-dot" aria-hidden="true" />
        {t("label")}
      </span>
      <span className="adm-demo-text">{t("ribbon")}</span>
    </aside>
  );
}
