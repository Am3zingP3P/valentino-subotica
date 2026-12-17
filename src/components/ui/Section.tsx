import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { cx } from "./cx";

/** v2 worlds: "dark" | "dark-2" | "cream". Legacy v1 tones still accepted (remapped in base.css). */
export type Tone = "dark" | "dark-2" | "cream" | "ivory" | "butter" | "saffron" | "green" | "espresso";

const WORLD: Record<Tone, string> = {
  dark: "world-dark",
  "dark-2": "world-dark-2",
  cream: "world-cream",
  ivory: "surface-ivory",
  butter: "surface-butter",
  saffron: "surface-saffron",
  green: "surface-green",
  espresso: "surface-espresso",
};

type SectionProps<T extends ElementType> = {
  as?: T;
  tone?: Tone;
  grain?: boolean;
  pad?: boolean;
  /** marks the first section of a page so the header can take its colour */
  top?: boolean;
  className?: string;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "className" | "children">;

/** A full-bleed band with a surface colour. Components inside read the surface variables. */
export function Section<T extends ElementType = "section">({
  as,
  tone = "dark",
  grain = false,
  pad = true,
  top = false,
  className,
  children,
  ...rest
}: SectionProps<T>) {
  const Tag = (as ?? "section") as ElementType;
  return (
    <Tag
      {...rest}
      data-top={top ? tone : undefined}
      className={cx(WORLD[tone], grain && "grain", pad && "section-pad", className)}
    >
      {children}
    </Tag>
  );
}

export function Container({ className, children, ...rest }: ComponentPropsWithoutRef<"div">) {
  return (
    <div {...rest} className={cx("container-v", className)}>
      {children}
    </div>
  );
}
