"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import type { AppPathname as AnyPathname, Locale } from "@/i18n/routing";
type AppPathname = Exclude<AnyPathname, "/book/manage/[token]">;
import { salon } from "@/content/salon";
import { ArchMark, CloseIcon, PhoneIcon } from "@/components/ui/Icons";
import { LanguageSwitcher } from "./LanguageSwitcher";

const NAV: { href: AppPathname; key: string }[] = [
  { href: "/men", key: "men" },
  { href: "/women", key: "women" },
  { href: "/services", key: "services" },
  { href: "/team", key: "team" },
  { href: "/gallery", key: "gallery" },
  { href: "/contact", key: "contact" },
];

const MENU_EXTRA: { href: AppPathname; key: string }[] = [{ href: "/about", key: "about" }];

export function Wordmark({ label }: { label: string }) {
  return (
    <Link href="/" className="wordmark" aria-label={label}>
      <ArchMark className="wordmark-mark" />
      <span className="wordmark-text" aria-hidden="true">
        Valentino
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const t = useTranslations("common.nav");
  const ts = useTranslations("site");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  // solid background once the page has scrolled
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      el.dataset.scrolled = window.scrollY > 24 ? "true" : "false";
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const close = useCallback(() => {
    dialogRef.current?.close();
  }, []);

  const openMenu = () => {
    const d = dialogRef.current;
    if (!d) return;
    d.showModal();
    document.documentElement.classList.add("menu-open");
    setOpen(true);
  };

  // close on navigation
  useEffect(() => {
    close();
  }, [pathname, close]);

  // close when the viewport grows into the desktop layout
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => mq.matches && close();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [close]);

  const isActive = (href: AppPathname) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));

  return (
    <header ref={headerRef} className="site-header" data-scrolled="false">
      <div className="container-v header-inner">
        <Wordmark label={ts("a11y.homeLink")} />

        <nav aria-label={ts("a11y.mainNav")} className="nav-desktop">
          <ul>
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="link-sweep nav-link"
                  aria-current={isActive(item.href) ? "page" : undefined}
                >
                  {t(item.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="header-actions">
          <LanguageSwitcher className="lang-desktop" />
          <Link href="/book" className="btn btn-primary btn-sm header-book" aria-current={isActive("/book") ? "page" : undefined}>
            {ts("header.book")}
          </Link>
          <button
            type="button"
            className="menu-btn"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={openMenu}
          >
            <span className="menu-btn-lines" aria-hidden="true">
              <span />
              <span />
            </span>
            <span className="sr-only">{ts("a11y.openMenu")}</span>
          </button>
        </div>
      </div>

      <dialog
        id="site-menu"
        ref={dialogRef}
        className="menu-dialog surface-saffron grain"
        aria-label={ts("menuPanel.title")}
        onClose={() => {
          document.documentElement.classList.remove("menu-open");
          setOpen(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className="menu-panel">
          <div className="menu-top">
            <Wordmark label={ts("a11y.homeLink")} />
            <button type="button" className="menu-close" onClick={close}>
              <CloseIcon width={22} height={22} />
              <span className="sr-only">{ts("a11y.closeMenu")}</span>
            </button>
          </div>

          <nav aria-label={ts("a11y.mainNav")} className="menu-nav">
            <ul>
              {[{ href: "/" as AppPathname, key: "home" }, ...NAV, ...MENU_EXTRA].map((item, i) => (
                <li key={item.href} style={{ ["--i" as string]: i }}>
                  <Link
                    href={item.href}
                    className="menu-link"
                    aria-current={pathname === item.href ? "page" : undefined}
                    onClick={close}
                  >
                    {t(item.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="menu-foot">
            <div>
              <p className="menu-foot-title">{ts("menuPanel.language")}</p>
              <LanguageSwitcher className="lang-menu" onNavigate={close} />
            </div>
            <Link href="/book" className="btn btn-primary btn-lg btn-block" onClick={close}>
              {t("book")}
            </Link>
            <div className="menu-visit">
              <p className="menu-foot-title">{ts("menuPanel.visit")}</p>
              <p>
                {salon.address.street}
                <br />
                {salon.address.postalCode} {salon.address.city[locale]}
              </p>
              <a className="link-cta" href={`tel:${salon.phone.e164}`}>
                <PhoneIcon width={18} height={18} />
                <span className="link-cta-text">{salon.phone.display}</span>
              </a>
            </div>
          </div>
        </div>
      </dialog>
    </header>
  );
}
