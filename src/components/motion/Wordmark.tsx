import type { CSSProperties, ElementType } from "react";
import { cx } from "@/components/ui/cx";

const LETTERS = "VALENTINO".split("");

/**
 * The giant VALENTINO wordmark (decorative, always aria-hidden). Server component.
 * - `fit`: fills its container's width (container-query units), e.g. low in the hero.
 * - `size`: any CSS length, e.g. "13rem" in the footer.
 * The letters are CSS generated content (decorative: no text node for assistive tech or contrast checkers).
 * - `reveal`: letters rise one by one after the intro (CSS, motion.css; static under reduced motion / no JS).
 */
export function Wordmark({
  fit = false,
  size,
  as: Tag = "p",
  reveal = false,
  className,
  style,
}: {
  fit?: boolean;
  size?: string;
  as?: ElementType;
  reveal?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const word = (
    <span
      className="v-wordmark"
      style={size ? { fontSize: size } : undefined}
      data-wm={reveal ? undefined : "Valentino"}
      data-wm-reveal={reveal || undefined}
    >
      {reveal
        ? LETTERS.map((l, i) => (
            <span key={i} className="v-wordmark-letter" data-wm={l} style={{ ["--i" as string]: i } as CSSProperties} />
          ))
        : null}
    </span>
  );
  return (
    <Tag aria-hidden="true" className={cx(fit && "v-wordmark-fit", className)} style={style}>
      {word}
    </Tag>
  );
}
