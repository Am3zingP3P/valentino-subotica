"use client";

import {
  Children,
  Fragment,
  useEffect,
  useRef,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";
import { isIntroDone, isPageCovered, prefersReducedMotion, subscribeIntro, subscribePageLift } from "./intro";

/**
 * Reveals (skill §Motion 3), played once via IntersectionObserver.
 * Progressive enhancement: the hidden start state only applies under `html.js` + `[data-armed]`-less fallback
 * timing in motion.css, so without JS (or if hydration fails) every word stays visible.
 */
function useReveal(waitForIntro: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.dataset.armed = "true";
    if (prefersReducedMotion()) {
      el.dataset.in = "true";
      return;
    }
    let seen = false;
    let ready = !waitForIntro || isIntroDone();
    // during a page-curtain navigation, hold everything until the curtain starts to lift
    let lifted = !isPageCovered();
    const play = () => {
      if (seen && ready && lifted) {
        el.dataset.in = "true";
        io.disconnect();
        unsub();
        unsubLift();
      }
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          seen = true;
          play();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    io.observe(el);
    const unsub = subscribeIntro(() => {
      ready = true;
      play();
    });
    const unsubLift = subscribePageLift(() => {
      lifted = true;
      play();
    });
    return () => {
      io.disconnect();
      unsub();
      unsubLift();
    };
  }, [waitForIntro]);
  return ref;
}

type Common = {
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  /** extra delay before the first line/word/item, ms */
  delay?: number;
  /** hero copy: wait until the intro loader lifts */
  waitForIntro?: boolean;
  id?: string;
};

const delayStyle = (delay?: number, style?: CSSProperties) =>
  ({ ...(delay ? { ["--rv-delay" as string]: `${delay}ms` } : null), ...style }) as CSSProperties;

/** Line reveal: each line clipped, translateY 100 % → 0, 900 ms ease-line, 120 ms stagger. */
export function RevealLines({
  as: Tag = "div",
  lines,
  className,
  lineClassName,
  style,
  delay,
  waitForIntro = false,
  id,
}: Common & {
  lines: ReactNode[];
  /** one class for every line, or one per line (e.g. [undefined, "t-taupe"]) — serialisable from server components */
  lineClassName?: string | (string | undefined)[];
}) {
  const ref = useReveal(waitForIntro);
  return (
    <Tag ref={ref} id={id} className={className} style={delayStyle(delay, style)} data-reveal="lines">
      {lines.map((line, i) => (
        <Fragment key={i}>
          <span className="rl-line">
            <span
              className={["rl-inner", Array.isArray(lineClassName) ? lineClassName[i] : lineClassName]
                .filter(Boolean)
                .join(" ")}
              style={{ ["--i" as string]: i } as CSSProperties}
            >
              {line}
            </span>
          </span>
          {i < lines.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}

/** Word reveal: translateY 24 px + fade, 700 ms ease-word, 35 ms stagger. */
export function RevealWords({
  as: Tag = "p",
  text,
  className,
  style,
  delay,
  waitForIntro = false,
  id,
}: Common & { text: string }) {
  const ref = useReveal(waitForIntro);
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <Tag ref={ref} id={id} className={className} style={delayStyle(delay, style)} data-reveal="words">
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="rw-word" style={{ ["--i" as string]: i } as CSSProperties}>
            {w}
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}

/** Card/item reveal: translateY 28–48 px + fade, ~800 ms ease-out, 100 ms × index stagger. */
export function RevealItem({
  as: Tag = "div",
  index = 0,
  distance = 36,
  className,
  style,
  delay,
  waitForIntro = false,
  id,
  children,
}: Common & { index?: number; distance?: number; children: ReactNode }) {
  const ref = useReveal(waitForIntro);
  return (
    <Tag
      ref={ref}
      id={id}
      className={className}
      data-reveal="item"
      style={
        {
          ["--i" as string]: index,
          ["--rv-dist" as string]: `${distance}px`,
          ...delayStyle(delay, style),
        } as CSSProperties
      }
    >
      {children}
    </Tag>
  );
}

/** Convenience: wraps each child in a RevealItem with an increasing index. */
export function RevealStagger({
  children,
  className,
  itemClassName,
  distance,
  delay,
  as = "div",
  itemAs = "div",
}: {
  children: ReactNode;
  className?: string;
  itemClassName?: string;
  distance?: number;
  delay?: number;
  as?: ElementType;
  itemAs?: ElementType;
}) {
  const Tag = as;
  return (
    <Tag className={className}>
      {Children.toArray(children).map((child, i) => (
        <RevealItem key={i} as={itemAs} index={i} distance={distance} delay={delay} className={itemClassName}>
          {child}
        </RevealItem>
      ))}
    </Tag>
  );
}
