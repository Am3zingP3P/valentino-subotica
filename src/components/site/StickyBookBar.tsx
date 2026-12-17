"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { salon } from "@/content/salon";
import type { DepartmentId } from "@/lib/types";
import { ArrowIcon, PhoneIcon } from "@/components/ui/Icons";

/**
 * Mobile-only booking bar for department/service pages. Hides while scrolling down, returns on scroll up.
 * The footer gets extra bottom padding while the bar exists (sections.css), so it never covers content.
 */
export function StickyBookBar({ dept }: { dept?: DepartmentId }) {
  const t = useTranslations("site.stickyBar");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last = window.scrollY;
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      const delta = y - last;
      if (Math.abs(delta) > 6) {
        el.dataset.hidden = delta > 0 && y > 240 ? "true" : "false";
        last = y;
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={ref} className="sticky-book world-dark-2" data-hidden="false" role="region" aria-label={t("label")}>
      <a className="btn btn-secondary sticky-call" href={`tel:${salon.phone.e164}`}>
        <PhoneIcon className="btn-icon" />
        {t("call")}
      </a>
      <Link href={dept ? { pathname: "/book", query: { dept } } : "/book"} className="btn btn-primary sticky-cta">
        {t("book")}
        <ArrowIcon className="btn-arrow" />
      </Link>
    </div>
  );
}
