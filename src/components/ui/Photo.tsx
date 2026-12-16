import Image from "next/image";
import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import { salonImage, type SalonImageId } from "@/components/site/salon-images";
import { cx } from "./cx";

type Shape = "arch" | "arch-soft" | "rect" | "round";

/**
 * A real salon photo hung like a mirror: arch / rectangle / round shape, optional double gilt hairline,
 * optional masked unveil on scroll. Alt text comes from site.json → images.<id> (HU/SR/EN).
 */
export function Photo({
  id,
  shape = "rect",
  gilt = false,
  ratio,
  sizes,
  eager = false,
  reveal = true,
  decorative = false,
  position,
  className,
  imgClassName,
  style,
}: {
  id: SalonImageId;
  shape?: Shape;
  gilt?: boolean;
  /** width / height of the frame; defaults to the image's own ratio */
  ratio?: number;
  sizes: string;
  /** LCP image: load eagerly with high fetch priority */
  eager?: boolean;
  reveal?: boolean;
  decorative?: boolean;
  /** object-position, e.g. "50% 30%" */
  position?: string;
  className?: string;
  imgClassName?: string;
  style?: CSSProperties;
}) {
  const t = useTranslations("site.images");
  const img = salonImage(id);
  const r = ratio ?? img.width / img.height;
  const shapeClass = shape === "rect" ? "" : shape === "round" ? "round" : shape;
  // object-fit: cover in a frame narrower than the photo crops by height, so the browser needs a
  // proportionally wider file than the frame width the caller described in `sizes`.
  const coverScale = Math.max(1, img.width / img.height / r);
  return (
    <div
      className={cx("frame-img", shapeClass, gilt && "gilt", className)}
      style={{ aspectRatio: String(r), ...style }}
    >
      <div className={cx("absolute inset-0", reveal && "reveal-unveil")}>
        <Image
          src={img.src}
          alt={decorative ? "" : t(id)}
          fill
          sizes={scaleSizes(sizes, coverScale)}
          placeholder={eager ? "empty" : "blur"}
          blurDataURL={img.blurDataURL}
          {...(eager ? { preload: true, fetchPriority: "high" as const } : { loading: "lazy" as const })}
          className={cx("object-cover", imgClassName)}
          style={position ? { objectPosition: position } : undefined}
        />
      </div>
    </div>
  );
}

/** Multiplies every source-size length in a `sizes` string (e.g. "(min-width: 1024px) 22vw, 60vw"). */
function scaleSizes(sizes: string, k: number) {
  if (k <= 1.02) return sizes;
  return sizes
    .split(",")
    .map((part) =>
      part.replace(/(\d+(?:\.\d+)?)(vw|px)\s*$/, (_, n: string, unit: string) => `${Math.round(Number(n) * k)}${unit}`),
    )
    .join(",");
}
