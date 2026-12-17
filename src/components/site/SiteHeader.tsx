"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import type { AppPathname as AnyPathname, Locale } from "@/i18n/routing";
import { salon } from "@/content/salon";
import { ArrowIcon, PhoneIcon } from "@/components/ui/Icons";
import { LiveStatus } from "@/components/motion/LiveStatus";
import { startSmoothScroll, stopSmoothScroll } from "@/components/motion/SmoothScroll";
import { LanguageSwitcher } from "./LanguageSwitcher";

type AppPathname = Exclude<AnyPathname, "/book/manage/[token]">;

// Team stays out of navigation until the salon confirms names, roles and consent.
const NAV: { href: AppPathname; key: string }[] = [
  { href: "/men", key: "men" },
  { href: "/women", key: "women" },
  { href: "/services", key: "services" },
  { href: "/gallery", key: "gallery" },
  { href: "/about", key: "about" },
  { href: "/contact", key: "contact" },
];

/** Small header logo: VALENTINO in Onest 600 with an ember dot. */
export function Wordmark({ label }: { label: string }) {
  return (
    <Link href="/" className="logo" aria-label={label}>
      <span aria-hidden="true">Valentino</span>
      <span className="logo-dot" aria-hidden="true" />
    </Link>
  );
}

/** `preview`: show the honest "sample content" strip above the bar (salon.sampleContent). */
export function SiteHeader({ preview = false }: { preview?: boolean }) {
  const t = useTranslations("common.nav");
  const tc = useTranslations("common.chrome");
  const ts = useTranslations("site");
  const tp = useTranslations("common.preview");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  // ink-2 + blur once the page has scrolled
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
    if (!d || d.open) return;
    d.showModal(); // native modal: focus trap, Escape, inert page
    document.documentElement.classList.add("menu-open");
    stopSmoothScroll();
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

  // nav active indicator: one ember dot that slides to the hovered / focused link and back to the current page
  const navRef = useRef<HTMLUListElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const ul = navRef.current;
    const dot = dotRef.current;
    if (!ul || !dot) return;
    ul.dataset.indicator = "true";
    const moveTo = (link: Element | null) => {
      if (!link) {
        dot.style.setProperty("--s", "0");
        return;
      }
      const a = link.getBoundingClientRect();
      const u = (ul.parentElement ?? ul).getBoundingClientRect();
      dot.style.setProperty("--x", `${a.left - u.left + a.width / 2 - 2}px`);
      dot.style.setProperty("--s", "1");
    };
    const home = () => moveTo(ul.querySelector('.nav-link[aria-current="page"]'));
    // first placement without a slide
    dot.style.transition = "none";
    home();
    requestAnimationFrame(() => (dot.style.transition = ""));
    document.fonts?.ready.then(home).catch(() => {});
    const onOver = (e: Event) => {
      const link = (e.target as Element).closest?.(".nav-link");
      if (link) moveTo(link);
    };
    ul.addEventListener("pointerover", onOver);
    ul.addEventListener("focusin", onOver);
    ul.addEventListener("pointerleave", home);
    ul.addEventListener("focusout", home);
    window.addEventListener("resize", home);
    return () => {
      ul.removeEventListener("pointerover", onOver);
      ul.removeEventListener("focusin", onOver);
      ul.removeEventListener("pointerleave", home);
      ul.removeEventListener("focusout", home);
      window.removeEventListener("resize", home);
    };
  }, [pathname]);

  const isActive = (href: AppPathname) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));

  return (
    <header ref={headerRef} className="site-header" data-scrolled="false" data-preview={preview || undefined}>
      {preview ? (
        <aside className="preview-strip" aria-label={tp("label")}>
          <div className="container-v preview-strip-inner">
            <span className="tag-dot" aria-hidden="true" />
            <span className="preview-strip-text">{tp("banner")}</span>
          </div>
        </aside>
      ) : null}
      <div className="container-v header-inner">
        <Wordmark label={ts("a11y.homeLink")} />

        <nav aria-label={ts("a11y.mainNav")} className="nav-desktop">
          <ul ref={navRef}>
            {NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="nav-link" aria-current={isActive(item.href) ? "page" : undefined}>
                  {t(item.key)}
                </Link>
              </li>
            ))}
          </ul>
          <span ref={dotRef} className="nav-indicator" aria-hidden="true" />
        </nav>

        <div className="header-actions">
          <LanguageSwitcher className="lang-desktop" />
          <Link
            href="/book"
            className="btn btn-primary btn-sm header-book"
            aria-current={isActive("/book") ? "page" : undefined}
          >
            {ts("header.book")}
            <ArrowIcon className="btn-arrow" />
          </Link>
          <button
            type="button"
            className="menu-btn"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={openMenu}
          >
            <span className="menu-btn-label mono">{tc("menu")}</span>
            <span className="menu-btn-lines" aria-hidden="true">
              <span />
              <span />
            </span>
            <span className="sr-only">{tc("openMenu")}</span>
          </button>
        </div>
      </div>

      <dialog
        id="site-menu"
        ref={dialogRef}
        className="menu-dialog world-dark"
        aria-label={ts("menuPanel.title")}
        onClose={() => {
          document.documentElement.classList.remove("menu-open");
          startSmoothScroll();
          setOpen(false);
        }}
      >
        <div className="menu-panel">
          <div className="menu-top container-v">
            <Wordmark label={ts("a11y.homeLink")} />
            <button type="button" className="menu-close" onClick={close}>
              <span className="mono" aria-hidden="true">
                {t("close")}
              </span>
              <span className="menu-close-x" aria-hidden="true" />
              <span className="sr-only">{tc("closeMenu")}</span>
            </button>
          </div>

          <div className="container-v menu-body">
            <nav aria-label={ts("a11y.mainNav")} className="menu-nav">
              <ol>
                {[{ href: "/" as AppPathname, key: "home" }, ...NAV].map((item, i) => (
                  <li key={item.href} style={{ ["--i" as string]: i } as CSSProperties}>
                    <Link
                      href={item.href}
                      className="menu-link"
                      aria-current={pathname === item.href ? "page" : undefined}
                      onClick={close}
                    >
                      <span className="menu-link-no mono" aria-hidden="true">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="menu-link-text">{t(item.key)}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="menu-foot">
              <Link href="/book" className="btn btn-primary btn-lg btn-block" onClick={close}>
                {t("book")}
                <ArrowIcon className="btn-arrow" />
              </Link>
              <div className="menu-foot-grid">
                <div>
                  <p className="menu-foot-title mono">{tc("language")}</p>
                  <LanguageSwitcher className="lang-menu" onNavigate={close} />
                </div>
                <div>
                  <p className="menu-foot-title mono">{tc("visit")}</p>
                  <p className="menu-visit">
                    {salon.address.street}, {salon.address.city[locale]}
                  </p>
                  <a className="link-cta menu-phone" href={`tel:${salon.phone.e164}`}>
                    <PhoneIcon width={16} height={16} />
                    <span className="link-cta-text">{salon.phone.display}</span>
                  </a>
                </div>
              </div>
              <LiveStatus className="menu-status" />
            </div>
          </div>
        </div>
      </dialog>
    </header>
  );
}
