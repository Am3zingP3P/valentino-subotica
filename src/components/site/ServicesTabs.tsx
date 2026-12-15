"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import type { Department, DepartmentId, Service, ServiceCategory } from "@/lib/types";
import { SampleBadge } from "@/components/ui/Price";
import { ServiceRow } from "./ServiceRow";

/**
 * Full menu: a segmented control per department (Radix Tabs: arrow keys, roving focus) and category
 * anchors inside each panel. #men / #women / #<categoryId> in the URL select the right tab.
 */
export function ServicesTabs({
  departments,
  categories,
  services,
  sample,
}: {
  departments: Department[];
  categories: ServiceCategory[];
  services: Service[];
  sample: boolean;
}) {
  const locale = useLocale() as Locale;
  const t = useTranslations("site.servicesPage");
  const [tab, setTab] = useState<DepartmentId>("men");
  const listRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  // the active "pill" slides between triggers (CSS transition on left/width; no animation library)
  useLayoutEffect(() => {
    const measure = () => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-dept="${tab}"]`);
      if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [tab]);

  useEffect(() => {
    const pick = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (hash === "men" || hash === "women") return setTab(hash);
      const cat = categories.find((c) => c.id === hash);
      if (cat) {
        setTab(cat.department);
        requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
      }
    };
    pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, [categories]);

  return (
    <Tabs.Root value={tab} onValueChange={(v) => setTab(v as DepartmentId)}>
        <Tabs.List ref={listRef} className="tabs-list" aria-label={t("tabsLabel")} data-active={tab}>
          <span
            className="tab-pill"
            aria-hidden="true"
            style={pill ? { transform: `translateX(${pill.left}px)`, width: pill.width } : { opacity: 0 }}
          />
          {departments.map((d) => (
            <Tabs.Trigger key={d.id} value={d.id} className="tab-trigger" data-dept={d.id}>
              {d.name[locale]}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {departments.map((d) => {
          const cats = categories.filter((c) => c.department === d.id).sort((a, b) => a.sort - b.sort);
          const list = services.filter((s) => s.department === d.id);
          return (
            <Tabs.Content key={d.id} value={d.id} className="tab-panel" forceMount hidden={tab !== d.id}>
              {tab === d.id ? (
                  <div className="tab-panel-inner">
                    <nav aria-label={t("categoriesLabel")} className="cat-nav">
                      {cats.map((c) => (
                        <a key={c.id} href={`#${c.id}`} className="chip">
                          {c.name[locale]}
                        </a>
                      ))}
                    </nav>
                    <p className="t-small t-muted mt-6">{t("count", { count: list.length })}</p>
                    <div className="mt-8">
                      {cats.map((c) => {
                        const items = list.filter((s) => s.categoryId === c.id).sort((a, b) => a.sort - b.sort);
                        if (!items.length) return null;
                        return (
                          <section key={c.id} id={c.id} className="cat-block" aria-labelledby={`h-${c.id}`}>
                            <div className="cat-head">
                              <h2 id={`h-${c.id}`} className="t-d2">
                                {c.name[locale]}
                              </h2>
                              {sample ? <SampleBadge /> : null}
                            </div>
                            <ul className="svc-list">
                              {items.map((s) => (
                                <ServiceRow key={s.id} service={s} headingLevel={3} />
                              ))}
                            </ul>
                          </section>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
            </Tabs.Content>
          );
        })}
    </Tabs.Root>
  );
}
