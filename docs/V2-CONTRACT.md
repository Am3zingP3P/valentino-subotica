# v2 rebuild — contract (read fully before touching code)

Goal: a client demo TODAY. The whole site restyled to the v2 design system, every page polished, booking and
admin fully clickable in demo mode (no Supabase needed).

## Sources of truth
- Design system: `/root/.claude/skills/synced/b492df9d-ebb2-4d79-ab81-6bed620611b9_c5edef01-378a-4812-9022-77841ca031c3/valentino-design-system/SKILL.md`
  (tokens, type, components, motion library with exact parameters, page map, done-checklist). Follow it exactly.
- Page plans: section "Page by page plans" below (copied from the approved plan doc).
- Facts: `src/content/salon.ts`, `docs/RESEARCH.md`. Never invent prices, staff, reviews, years, counts.
- Original brief: `docs/BRIEF.md` (HU → SR → EN order, accessibility, no fake confirmations outside demo mode).
- References are mood only (dark SCISSOR-style salon, MARROW/WHANGOD wordmarks). Never copy their copy/layout/logo.

## Ownership (only edit files you own; ask the lead via HANDOFF.md otherwise)
| Agent | Owns |
| --- | --- |
| FOUNDATION | `src/styles/**`, `src/app/[locale]/layout.tsx`, `src/components/ui/**`, `src/components/site/{SiteHeader,SiteFooter,LanguageSwitcher,StickyBookBar,PageTransition}.tsx`, new `src/components/motion/**` (Loader, SmoothScroll, Reveal*, LiquidReveal, Wordmark, LiveStatus, spring helper), `messages/*/common.json`, `docs/V2-PRIMITIVES.md` |
| FX3D | `src/components/three/**`, new `src/components/fx/**` (FluidInk), new `src/components/home/ArchPassage.tsx` (+ its own helpers under `src/components/home/arch/**`) |
| BOOKING | `src/lib/db/**`, `src/lib/booking/**`, `src/lib/auth/**`, `src/lib/email/**`, `src/lib/catalog.ts`, `src/content/catalog.seed.ts`, `src/app/[locale]/(booking)/**`, `src/app/admin/**`, `src/app/api/**`, `src/components/booking/**`, `src/components/admin/**`, `messages/*/booking.json`, `messages/*/admin.json`, `next.config.ts` (only serverExternalPackages / tracing additions), `package.json` deps for pglite |
| HOME | `src/app/[locale]/page.tsx`, `src/components/site/home/**`, `messages/*/site.json` → `home` keys only |
| PAGES | `src/app/[locale]/(site)/**`, `src/app/[locale]/(legal)/**`, `src/app/[locale]/not-found.tsx`, `src/app/not-found.tsx`, other `src/components/site/**` not owned above, `messages/*/site.json` (non-home keys), `messages/*/legal.json` |

Shared JSON files: use small Edit-tool edits (never rewrite the whole file), re-read right before editing.
Do NOT git commit — the lead commits. Do not reformat files you don't own.

## Shared conventions
- Tailwind 4 tokens with EXACTLY the skill names (`--color-ink`, `--color-fog`, `--color-ember`, …,
  `--font-sans`, `--font-mono`). FOUNDATION keeps legacy aliases (old saffron/butter/… names mapped onto the new
  palette) until every page is converted, so nothing breaks mid-way.
- Photos: `salonImage(id)` (colour) + `src/components/site/salon-images-mono.generated.ts` (`salonMonoData[id].monoSrc`)
  — pages show mono, colour comes through LiquidReveal or on hover. Never use photos with children (already excluded).
- i18n: next-intl, every string in HU, SR (Latin), EN. Check ő ű č ć š ž đ render.
- Client components only where needed. Heavy effects lazy + capability-gated + reduced-motion fallback.
- Booking pages: no 3D, no Lenis, no loader.

## Running things
- Dev server: `NEXT_DIST_DIR=.next-<agent> BOOKING_DB=pglite PGLITE_DIR=/tmp/pglite-<agent> npx next dev -p <port>`
  Ports: FOUNDATION 3101, FX3D 3102, BOOKING 3103, HOME 3104, PAGES 3105. Kill only your own server when done.
  Next adds `.next-*` entries to tsconfig.json — leave them, the lead cleans up.
- Playwright: Chromium is preinstalled at
  `/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`
  (pass `executablePath`). No GPU: WebGL runs on SwiftShader — slow but renders; judge looks by screenshots.
- Network: only npm and GitHub reachable. No Google Fonts/CDNs — use npm packages.
- Checks before you finish: `npx tsc --noEmit`, `npx vitest run`, screenshots of your pages at 390 and 1440 wide
  in HU (plus SR/EN spot checks), axe on your pages (`@axe-core/playwright` is installed).
- When done: append a short entry to `docs/HANDOFF.md` (what you built, file list, open issues).

## Page by page plans (approved)
Each page has one job, one world (dark or cream) and at most one heavy effect. Every page ends in the same footer.

**Home · dark** — 1 loader (first visit); 2 hero: full-bleed salon photo with liquid reveal (mono base, colour brush),
giant VALENTINO wordmark low in frame, tag "01 · Trg Jakaba i Komora 2", two-line headline, Book + Call buttons,
glass card with live open/closed status + 4.9 from 57 Google reviews; 3 the arch, pinned 3D passage (FX3D's
`ArchPassage`), beats "front room: men" → "back room: women"; 4 two departments: ink card Men, cream card Women,
arch-framed photos; 5 services preview: four rows per department, duration + "from" price, hover fill; 6 inside the
salon: horizontal scroll strip of mono photos, colour on hover; 7 numbers: 4.9 rating, 57 reviews, 6 days a week,
2 rooms (verified only); 8 visit: address, live hours, click-to-load map; 9 final call-to-action over FluidInk.

**Men · dark** — liquid hero (front room), men's menu by category, three visit steps (arrive, consult at the mirror,
cut and finish), photos, booking CTA prefilled dept=men.
**Women · cream** — same structure, back room, colour/styling services, consultation note where required.
**Services · cream inside a dark frame** — tag + two-line headline + note that the stylist confirms the final price;
sticky Men/Women switch; categories with chips and rows (name, line, duration, "from" price, Book arrow deep link);
sample badges until confirmed.
**Team · dark** — hidden from navigation until names/roles/consent exist (route may stay, noindex, simple notice).
**Gallery · dark** — masonry of mono photos, colour on hover/tap, full-screen viewer with swipe/keys.
**About · dark → cream** — four-beat scroll story: the square and architects Jakab & Komor, the building, the two rooms
and the arch, the regulars. Facts only from RESEARCH.md.
**Contact · dark** — live status, hours table with today highlighted, Call + Route, click-to-load map.
**Booking · cream** — v1 engine/steps, restyled: mono step counter, ember active step, rectangular buttons, sticky summary.
**Legal** cream typography · **404** dark with wordmark + links to all three languages · **Admin** tokens only.
