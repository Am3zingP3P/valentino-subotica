import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cx } from "./cx";

type ChipProps =
  | ({ as?: "button"; active?: boolean; className?: string; children: ReactNode } & Omit<
      ComponentPropsWithoutRef<"button">,
      "className" | "children"
    >)
  | ({ as: "span"; active?: boolean; className?: string; children: ReactNode } & Omit<
      ComponentPropsWithoutRef<"span">,
      "className" | "children"
    >);

/** Mono uppercase pill. As a button it is a toggle (aria-pressed = active); as a span a static tag. */
export function Chip(props: ChipProps) {
  if (props.as === "span") {
    const { as: _as, active, className, children, ...rest } = props;
    void _as;
    return (
      <span {...rest} className={cx("chip", className)} data-active={active || undefined}>
        {children}
      </span>
    );
  }
  const { as: _as, active, className, children, type = "button", ...rest } = props;
  void _as;
  return (
    <button {...rest} type={type} className={cx("chip", className)} aria-pressed={active ?? undefined}>
      {children}
    </button>
  );
}
