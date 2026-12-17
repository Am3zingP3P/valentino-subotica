"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import type { DepartmentId } from "@/lib/types";

export interface ServicesPanel {
  id: DepartmentId;
  label: string;
  chips: { id: string; label: string }[];
  content: ReactNode;
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Sticky Men/Women switch (Radix Tabs: tablist/tab/tabpanel roles, arrow keys, roving focus) with the active
 * department's category chips. Both panels are server-rendered (inactive one `hidden`), so the full menu is in
 * the HTML. `#men`, `#women` or `#<categoryId>` in the URL selects the right tab.
 */
export function ServicesTabs({
  panels,
  tabsLabel,
  categoriesLabel,
}: {
  panels: ServicesPanel[];
  tabsLabel: string;
  categoriesLabel: string;
}) {
  const [tab, setTab] = useState<DepartmentId>(panels[0]?.id ?? "men");
  const listRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useIsoLayoutEffect(() => {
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
      if (!hash) return;
      const byDept = panels.find((p) => p.id === hash);
      if (byDept) return setTab(byDept.id);
      const owner = panels.find((p) => p.chips.some((c) => c.id === hash));
      if (owner) {
        setTab(owner.id);
        requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
      }
    };
    pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, [panels]);

  const change = (v: string) => {
    setTab(v as DepartmentId);
    history.replaceState(history.state, "", `#${v}`);
    const top = listRef.current?.closest<HTMLElement>(".pg-panel");
    if (top && top.getBoundingClientRect().top < 0) {
      window.scrollTo({ top: window.scrollY + top.getBoundingClientRect().top - 72 });
    }
  };

  const active = panels.find((p) => p.id === tab) ?? panels[0];

  return (
    <Tabs.Root value={tab} onValueChange={change}>
      <div className="pg-switchbar">
        <Tabs.List ref={listRef} className="pg-switch" aria-label={tabsLabel}>
          <span
            className="pg-switch-pill"
            aria-hidden="true"
            style={pill ? { transform: `translateX(${pill.left}px)`, width: pill.width } : { opacity: 0 }}
          />
          {panels.map((p) => (
            <Tabs.Trigger key={p.id} value={p.id} className="pg-switch-tab" data-dept={p.id}>
              {p.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <nav aria-label={categoriesLabel}>
          <ul className="pg-chips">
            {active.chips.map((c) => (
              <li key={c.id}>
                <a href={`#${c.id}`} className="chip">
                  {c.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {panels.map((p) => (
        <Tabs.Content key={p.id} value={p.id} forceMount hidden={tab !== p.id} className="pg-panel-body">
          {p.content}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
