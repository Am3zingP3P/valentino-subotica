import type { CSSProperties, ReactNode } from "react";
import { cx } from "./cx";

/**
 * Arch frame: semicircular top (CSS mask via container-relative radius) with a thin ember rim drawn
 * 6px outside the opening. Children fill the opening (e.g. <Photo> or next/image fill).
 */
export function ArchFrame({
  ratio = 0.78,
  rim = true,
  className,
  style,
  children,
}: {
  /** width / height */
  ratio?: number;
  rim?: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div className={cx("arch-frame", className)} data-rim={rim} style={{ aspectRatio: String(ratio), ...style }}>
      <div className="arch-frame-mask">{children}</div>
    </div>
  );
}
