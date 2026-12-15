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
          sizes={sizes}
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
