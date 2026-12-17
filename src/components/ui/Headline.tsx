import type { ReactNode } from "react";
import { RevealLines } from "@/components/motion/Reveal";
import { cx } from "./cx";

type Size = "display" | "h1" | "h2" | "h3";
type As = "h1" | "h2" | "h3" | "h4" | "p";

const SIZE_CLASS: Record<Size, string> = { display: "t-display", h1: "t-h1", h2: "t-h2", h3: "t-h3" };
const DEFAULT_SIZE: Record<As, Size> = { h1: "h1", h2: "h2", h3: "h3", h4: "h3", p: "h2" };

/**
 * Two-line headline: line one in the world's text colour, line two taupe (skill §Type).
 * `reveal` plays the line reveal once in view; `waitForIntro` holds it until the loader lifts (hero).
 */
export function Headline({
  as = "h2",
  size,
  first,
  second,
  reveal = false,
  waitForIntro = false,
  delay,
  className,
  id,
}: {
  as?: As;
  size?: Size;
  first: ReactNode;
  second?: ReactNode;
  reveal?: boolean;
  waitForIntro?: boolean;
  delay?: number;
  className?: string;
  id?: string;
}) {
  const cls = cx("headline", SIZE_CLASS[size ?? DEFAULT_SIZE[as]], className);
  if (reveal) {
    const lines = second !== undefined ? [first, second] : [first];
    return (
      <RevealLines
        as={as}
        id={id}
        className={cls}
        lines={lines}
        lineClassName={[undefined, "headline-l2"]}
        delay={delay}
        waitForIntro={waitForIntro}
      />
    );
  }
  const Tag = as;
  return (
    <Tag id={id} className={cls}>
      <span className="headline-line">{first}</span>
      {second !== undefined ? (
        <>
          {" "}
          <span className="headline-line headline-l2">{second}</span>
        </>
      ) : null}
    </Tag>
  );
}
