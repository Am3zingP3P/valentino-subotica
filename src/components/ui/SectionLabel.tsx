import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * Small section label: italic gilt numeral, hairline, sentence-case words.
 * Numbers are used only where sections really are a sequence (home, department pages).
 */
export function SectionLabel({
  no,
  children,
  className,
  as: Tag = "p",
}: {
  no?: number;
  children: ReactNode;
  className?: string;
  as?: "p" | "span" | "div";
}) {
  return (
    <Tag className={cx("label", className)}>
      {no !== undefined ? (
        <span className="label-no" aria-hidden="true">
          {String(no).padStart(2, "0")}
        </span>
      ) : null}
      <span className="label-rule" aria-hidden="true" />
      <span>{children}</span>
    </Tag>
  );
}
