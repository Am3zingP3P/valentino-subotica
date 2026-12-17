import type { ComponentProps, ComponentPropsWithoutRef, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowIcon } from "./Icons";
import { cx } from "./cx";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";
type Tone = "dark" | "cream";

function classes(variant: Variant, size: Size, tone?: Tone, block?: boolean, className?: string) {
  return cx(
    "btn",
    `btn-${variant}`,
    size !== "md" && `btn-${size}`,
    tone && `btn-tone-${tone}`,
    block && "btn-block",
    className,
  );
}

type Common = {
  variant?: Variant;
  size?: Size;
  /** force colours; default = read from the surrounding world (.world-dark / .world-cream) */
  tone?: Tone;
  block?: boolean;
  /** trailing arrow that nudges 3px on hover; default true for primary */
  arrow?: boolean;
  className?: string;
  children: ReactNode;
};

function Inner({ children, arrow }: { children: ReactNode; arrow: boolean }) {
  return (
    <>
      {children}
      {arrow ? <ArrowIcon className="btn-arrow" /> : null}
    </>
  );
}

/** Internal, locale-aware link styled as a button (typed localized pathnames). */
export function LinkButton({
  variant = "primary",
  size = "md",
  tone,
  block,
  arrow,
  className,
  children,
  ...rest
}: Common & Omit<ComponentProps<typeof Link>, "className" | "children">) {
  return (
    <Link {...rest} className={classes(variant, size, tone, block, className)}>
      <Inner arrow={arrow ?? variant === "primary"}>{children}</Inner>
    </Link>
  );
}

/** Plain anchor (tel:, external) styled as a button. External links get rel + new-tab hint. */
export function AnchorButton({
  variant = "primary",
  size = "md",
  tone,
  block,
  arrow,
  className,
  children,
  external,
  newTabLabel,
  ...rest
}: Common & { external?: boolean; newTabLabel?: string } & Omit<ComponentPropsWithoutRef<"a">, "className" | "children">) {
  return (
    <a
      {...rest}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : null)}
      className={classes(variant, size, tone, block, className)}
    >
      <Inner arrow={arrow ?? variant === "primary"}>{children}</Inner>
      {external && newTabLabel ? <span className="sr-only"> {newTabLabel}</span> : null}
    </a>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  tone,
  block,
  arrow,
  className,
  children,
  type = "button",
  ...rest
}: Common & Omit<ComponentPropsWithoutRef<"button">, "className" | "children">) {
  return (
    <button {...rest} type={type} className={classes(variant, size, tone, block, className)}>
      <Inner arrow={arrow ?? variant === "primary"}>{children}</Inner>
    </button>
  );
}
