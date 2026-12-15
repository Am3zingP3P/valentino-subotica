/**
 * Tiny, safe markup for legal copy kept in messages/<locale>/legal.json (no HTML in messages):
 *   blank line           → new paragraph
 *   lines starting "- "  → bullet list (a block where every line is a bullet)
 *   **bold**             → <strong>
 *   [label](/privacy)    → localized internal link (internal pathname key from routing.ts)
 *   [label](https://…)   → external link (also tel: and mailto:)
 *   [[text]]             → "to be confirmed" marker
 * Unknown internal targets render as plain text, so a typo can never produce a dead link.
 */
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { routing, type AppPathname } from "@/i18n/routing";
import styles from "./legal.module.css";

const INTERNAL = new Set(Object.keys(routing.pathnames));
const INLINE = /\[\[(.+?)\]\]|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

function renderLink(label: string, href: string, key: string): ReactNode {
  if (href.startsWith("/")) {
    if (!INTERNAL.has(href) || href.includes("[")) return label;
    return (
      <Link key={key} href={href as Exclude<AppPathname, `${string}[${string}`>}>
        {label}
      </Link>
    );
  }
  if (/^(https:\/\/|tel:|mailto:)/.test(href)) {
    return (
      <a key={key} href={href} rel={href.startsWith("https://") ? "noopener" : undefined}>
        {label}
      </a>
    );
  }
  return label;
}

export function inline(text: string, keyPrefix = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    const index = m.index ?? 0;
    if (index > last) out.push(text.slice(last, index));
    const key = `${keyPrefix}-${n++}`;
    if (m[1] !== undefined) {
      out.push(
        <span key={key} className={styles.tbc}>
          {m[1]}
        </span>,
      );
    } else if (m[2] !== undefined) {
      out.push(<strong key={key}>{inline(m[2], key)}</strong>);
    } else {
      out.push(renderLink(m[3], m[4], key));
    }
    last = index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim() !== "");
  return (
    <div className={className}>
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (lines.every((l) => l.startsWith("- "))) {
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.slice(2), `${i}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{inline(lines.join(" "), String(i))}</p>;
      })}
    </div>
  );
}
