import type { ComponentProps, ComponentPropsWithoutRef, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cx } from "./cx";

type Variant = "primary" | "secondary";
type Size = "sm" | "md" | "lg";

function classes(variant: Variant, size: Size, block?: boolean, className?: string) {
  return cx("btn", `btn-${variant}`, size !== "md" && `btn-${size}`, block && "btn-block", className);
}

type Common = { variant?: Variant; size?: Size; block?: boolean; className?: string; children: ReactNode };

/** Internal, locale-aware link styled as a button (typed localized pathnames). */
export function LinkButton({
  variant = "primary",
  size = "md",
  block,
  className,
  children,
  ...rest
}: Common & Omit<ComponentProps<typeof Link>, "className" | "children">) {
  return (
    <Link {...rest} className={classes(variant, size, block, className)}>
      {children}
    </Link>
  );
}

/** Plain anchor (tel:, external) styled as a button. External links get rel + new-tab hint. */
export function AnchorButton({
  variant = "primary",
  size = "md",
  block,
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
      className={classes(variant, size, block, className)}
    >
      {children}
      {external && newTabLabel ? <span className="sr-only"> {newTabLabel}</span> : null}
    </a>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  block,
  className,
  children,
  type = "button",
  ...rest
}: Common & Omit<ComponentPropsWithoutRef<"button">, "className" | "children">) {
  return (
    <button {...rest} type={type} className={classes(variant, size, block, className)}>
      {children}
    </button>
  );
}
