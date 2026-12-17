import Image from "next/image";
import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import { salonImage, type SalonImageId } from "@/components/site/salon-images";
import { salonMonoData } from "@/components/site/salon-images-mono.generated";
import { cx } from "./cx";

type Shape = "arch" | "arch-soft" | "rect" | "round" | "card";
type Tone = "mono" | "color" | "hover";

const monoOf = (id: SalonImageId) =>
  (salonMonoData as Record<string, { monoSrc: string; monoBlur: string } | undefined>)[id];

/**
 * A real salon photo. v2 shows the warm monochrome grade by default; `tone="hover"` layers the colour
 * original on top and fades it in on hover / focus-within (or when a parent link/button is hovered),
 * `tone="color"` shows colour only. `gilt` = thin ember rim. Alt text: site.json → images.<id>.
 */
export function Photo({
  id,
  tone = "mono",
  shape = "rect",
  gilt = false,
  ratio,
  sizes,
  eager = false,
  reveal = true,
  decorative = false,
  parallax = false,
  position,
  className,
  imgClassName,
  style,
}: {
  id: SalonImageId;
  tone?: Tone;
  shape?: Shape;
  gilt?: boolean;
  /** width / height of the frame; defaults to the image's own ratio */
  ratio?: number;
  sizes: string;
  /** LCP image: load eagerly with high fetch priority */
  eager?: boolean;
  reveal?: boolean;
  decorative?: boolean;
  /** large photos: drift the image ±40px max while scrolling (ScrollFx) */
  parallax?: boolean;
  /** object-position, e.g. "50% 30%" */
  position?: string;
  className?: string;
  imgClassName?: string;
  style?: CSSProperties;
}) {
  const t = useTranslations("site.images");
  const img = salonImage(id);
  const mono = monoOf(id);
  const r = ratio ?? img.width / img.height;
  const shapeClass = shape === "rect" ? "" : shape === "round" ? "round" : shape === "card" ? "shape-card" : shape;
  // object-fit: cover in a frame narrower than the photo crops by height, so the browser needs a
  // proportionally wider file than the frame width the caller described in `sizes`.
  const coverScale = Math.max(1, img.width / img.height / r);
  const sz = scaleSizes(sizes, coverScale);
  const alt = decorative ? "" : t(id);
  const showMono = tone !== "color" && mono;
  const load = eager ? { preload: true, fetchPriority: "high" as const } : { loading: "lazy" as const };
  const objectPosition = position ? { objectPosition: position } : undefined;

  return (
    <div
      className={cx("frame-img", shapeClass, gilt && "gilt", tone === "hover" && "photo-hover", className)}
      style={{ aspectRatio: String(r), ...style }}
      data-parallax={parallax || undefined}
    >
      <div className={cx("absolute inset-0", reveal && "reveal-unveil")}>
        <Image
          src={showMono ? mono.monoSrc : img.src}
          alt={alt}
          fill
          sizes={sz}
          placeholder={eager ? "empty" : "blur"}
          blurDataURL={showMono ? mono.monoBlur : img.blurDataURL}
          {...load}
          className={cx("object-cover", imgClassName)}
          style={objectPosition}
        />
        {tone === "hover" && showMono ? (
          <Image
            src={img.src}
            alt=""
            aria-hidden="true"
            fill
            sizes={sz}
            loading="lazy"
            className={cx("object-cover photo-color", imgClassName)}
            style={objectPosition}
          />
        ) : null}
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
