import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;
const base = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true, focusable: false } as const;

export function PhoneIcon(p: P) {
  return (
    <svg {...base} {...p}>
      <path
        d="M6.6 3.5h2.6l1.4 4-2 1.3a12 12 0 0 0 6.6 6.6l1.3-2 4 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PinIcon(p: P) {
  return (
    <svg {...base} {...p}>
      <path d="M12 21s-6.5-6.1-6.5-11.2a6.5 6.5 0 1 1 13 0C18.5 14.9 12 21 12 21Z" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="12" cy="9.8" r="2.3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function ClockIcon(p: P) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ExternalIcon(p: P) {
  return (
    <svg {...base} {...p}>
      <path d="M14 4.5h5.5V10M19.5 4.5 11 13M10 5.5H5.5v13h13V14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function StarIcon(p: P) {
  return (
    <svg {...base} {...p}>
      <path
        d="m12 3.6 2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.5l-5.1 2.8L8 13.6l-4.3-4 5.8-.7L12 3.6Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function CloseIcon(p: P) {
  return (
    <svg {...base} {...p}>
      <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ArrowIcon(p: P) {
  return (
    <svg {...base} {...p}>
      <path d="M4.5 12h14.5M13.5 6.5 19 12l-5.5 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    </svg>
  );
}

export function ChevronIcon({ dir = "right", ...p }: P & { dir?: "left" | "right" }) {
  return (
    <svg {...base} {...p} style={{ transform: dir === "left" ? "scaleX(-1)" : undefined, ...p.style }}>
      <path d="m9.5 5.5 6.5 6.5-6.5 6.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The salon's signature shape: a vaulted mirror with a double gilt line. */
export function ArchMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 22 30"
      width="22"
      height="30"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <path d="M1 29V11a10 10 0 0 1 20 0v18Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4.5 25.5V11.4a6.5 6.5 0 0 1 13 0v14.1Z" fill="none" stroke="currentColor" strokeWidth="1" opacity=".75" />
      <path d="M1 18.5h20" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}
