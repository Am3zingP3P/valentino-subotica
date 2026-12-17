/** Decorative outline of the salon's arch (thin rules, one ember rim). Always aria-hidden. */
export function ArchLines({ className, tone = "dark" }: { className?: string; tone?: "dark" | "cream" }) {
  const line = tone === "dark" ? "rgb(239 233 225 / 0.14)" : "rgb(12 11 10 / 0.12)";
  return (
    <svg className={className} viewBox="0 0 400 520" fill="none" aria-hidden="true" focusable="false">
      <path d="M20 520V200a180 180 0 0 1 360 0v320" stroke={line} strokeWidth="1" />
      <path d="M48 520V200a152 152 0 0 1 304 0v320" stroke="#c97b36" strokeOpacity="0.7" strokeWidth="1" />
      <path d="M96 520V212a104 104 0 0 1 208 0v308" stroke={line} strokeWidth="0.75" />
      <path d="M20 268H380" stroke={line} strokeWidth="0.75" />
    </svg>
  );
}
