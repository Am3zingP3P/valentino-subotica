import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * Section tag: mono number in a 1px box plus an uppercase mono label — e.g. [02] KÉT TEREM.
 * Without `no`, a small ember dot stands in for the number.
 */
export function SectionTag({
  no,
  children,
  className,
  as: Tag = "p",
}: {
  no?: number | string;
  children: ReactNode;
  className?: string;
  as?: "p" | "span" | "div";
}) {
  return (
    <Tag className={cx("tag", className)}>
      {no !== undefined ? (
        <span className="tag-no" aria-hidden="true">
          {typeof no === "number" ? String(no).padStart(2, "0") : no}
        </span>
      ) : (
        <span className="tag-dot" aria-hidden="true" />
      )}
      <span className="tag-label">{children}</span>
    </Tag>
  );
}
