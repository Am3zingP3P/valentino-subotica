import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { cx } from "./cx";

/** Glass card (hero only): ink at 55 %, backdrop blur 12px, 1px line-dark border, radius 1.25rem. */
export function GlassCard({
  as: Tag = "div",
  className,
  children,
  ...rest
}: { as?: ElementType; className?: string; children: ReactNode } & Omit<ComponentPropsWithoutRef<"div">, "className" | "children">) {
  return (
    <Tag {...rest} className={cx("glass", className)}>
      {children}
    </Tag>
  );
}
