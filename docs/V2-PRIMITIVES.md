# v2 primitives (FOUNDATION) — import paths, props, usage

Status: IMPLEMENTED and verified (tsc clean, axe 0 violations, screenshots 390/1024/1440). Everything below exists.

## Tokens (Tailwind 4, from `src/styles/tokens.css`)

Colours (use as `bg-ink`, `text-fog`, `border-line-dark`, `var(--color-ember)` …):

| token | value | use |
| --- | --- | --- |
| `ink` | #0c0b0a | dark page |
| `ink-2` | #151210 | raised dark panel, scrolled header |
| `ink-3` | #1e1a17 | dark cards, inputs on dark |
| `fog` | #efe9e1 | text + buttons on dark |
| `muted-dark` | #a39a8f | body on dark |
| `taupe-dark` | #a08b75 | headline line 2 on dark |
| `cream` | #f2ece3 | light page |
| `cream-2` | #e9e2d7 | raised panel on cream (helper, not in skill — quiet fills only) |
| `muted-light` | #6f665c | body on cream |
| `taupe-light` | #8b7660 | headline line 2 on cream, ≥24px only |
| `ember` | #c97b36 | the only accent: dots, thin rules, hover, focus, active step |
| `ember-deep` | #8e4f1c | accent TEXT on cream |
| `line-dark` | fog @ 12% | hairlines on dark |
| `line-light` | #ddd4c7 | hairlines on cream |
| `fog-6/10/20/40/60` | fog alpha helpers | glass, overlays, hover fills on dark |
| `ink-6/10/20/55/80` | ink alpha helpers | hover fills on cream, scrims, glass (55) |
| `ember-10/20/40` | ember alpha helpers | glow / hover tint |

Fonts: `font-sans` (Onest Variable), `font-mono` (JetBrains Mono Variable). `--font-display` is an alias of
Onest so legacy CSS still works. No serif anywhere.

Radii: `rounded-card` (2rem), `rounded-card-sm` (1.25rem), `rounded-btn` (0.25rem).
Easings: `ease-out` (.22,1,.36,1), `ease-line` (.215,.61,.355,1), `ease-word` (.165,.84,.44,1).

Legacy names (`saffron`, `butter`, `ivory`, `green`, `gilt`, `espresso`, `charcoal`, …) still resolve but are
remapped onto the v2 palette (nothing is yellow/green any more). **Do not use them in new code.**

### Worlds (surfaces)

Put one class on a section; children read the surface variables (`--surface`, `--on-surface`,
`--on-surface-muted`, `--taupe`, `--accent`, `--hairline`, `--btn-bg`, `--btn-fg`, `--focus-ring`).

- `.world-dark` — ink background, fog text, muted-dark body, taupe-dark line 2, ember accent.
- `.world-dark-2` — same on ink-2 (raised band).
- `.world-cream` — cream background, ink text, muted-light body, taupe-light line 2, ember-deep accent text.

Legacy `.surface-ivory|butter` → cream world; `.surface-saffron|green|espresso` → dark world. `<Section tone>`
accepts `"dark" | "dark-2" | "cream"` (and the legacy tones).

### Type & layout classes (from `base.css`)

| class | spec |
| --- | --- |
| `.t-display` | Onest 600, -0.03em, lh .95, clamp(2.5rem→4.5rem) — h1 |
| `.t-h1` | same as display (alias) |
| `.t-h2` | 600, -0.03em, lh .95, clamp(2.1rem→3rem) |
| `.t-h3` | 600, -0.02em, lh 1.05, clamp(1.5rem→2rem) |
| `.t-lead` | 1.25rem, lh 1.55, max 38em |
| `.t-body` | 1–1.125rem, lh 1.55 |
| `.t-small` | .875rem |
| `.t-label` / `.mono` | JetBrains Mono, UPPERCASE, .75rem, tracking .06em |
| `.t-muted` | `color: var(--on-surface-muted)` |
| `.t-taupe` | `color: var(--taupe)` |
| `.t-num` | tabular lining numerals |
| `.container-v` | max 88rem, gutters 1.25rem (<640) / 2rem |
| `.section-pad` | 5rem mobile / 7rem ≥1024 |
| `.grid-12` | 4 → 8 → 12 columns |
| `.hairline` | 1px `var(--hairline)` top border |
| `.ember-dot` | 6px ember dot (inline) |

Legacy `.t-hero .t-d1 .t-d2 .t-d3 .t-d4` still exist (re-specced in Onest).

## UI — `@/components/ui/*` (server-safe unless noted)

```tsx
import { LinkButton, AnchorButton, Button } from "@/components/ui/Button";
```
Props (all three): `variant?: "primary" | "secondary" | "ghost"` (default primary), `tone?: "dark" | "cream"`
(force colours; default = read from the surrounding world), `size?: "sm" | "md" | "lg"`, `block?`,
`arrow?: boolean` (default true for primary on all three, false otherwise — arrow nudges 3px on hover), `className`.
Raw class API if you need it: `btn btn-primary|btn-secondary|btn-ghost [btn-sm|btn-lg] [btn-tone-dark|btn-tone-cream]`,
arrow = `<ArrowIcon className="btn-arrow" />`, leading icon = `className="btn-icon"`.
`LinkButton` takes next-intl `Link` props (`href` typed pathnames, `{ pathname, query }` OK). `AnchorButton`
takes `<a>` props + `external?`, `newTabLabel?`. Rectangular (0.25rem), min-height 44px.
```tsx
<LinkButton href={{ pathname: "/book", query: { dept: "men" } }}>{t("cta.book")}</LinkButton>
<AnchorButton variant="secondary" href={`tel:${salon.phone.e164}`}><PhoneIcon className="btn-icon" />{t("cta.call")}</AnchorButton>
```

```tsx
import { SectionTag } from "@/components/ui/SectionTag"; // SectionLabel (old name) = same component
<SectionTag no={2}>Két terem</SectionTag>          // [02] KÉT TEREM (mono, 1px box)
<SectionTag no="01">Trg Jakaba i Komora 2</SectionTag>
```
Props: `no?: number | string`, `children`, `as?: "p" | "span" | "div"`, `className`.

```tsx
import { Headline } from "@/components/ui/Headline";
<Headline as="h2" size="h2" first="Két terem," second="egy boltív." reveal />
```
Props: `as?: "h1"…"h4" | "p"` (default h2), `size?: "display" | "h1" | "h2" | "h3"` (default from `as`),
`first: ReactNode`, `second?: ReactNode` (taupe), `reveal?: boolean` (line reveal via RevealLines),
`waitForIntro?: boolean` (hero: start after the loader), `delay?: number` ms, `className`, `id`.

```tsx
import { Price, Duration, SampleBadge, formatRsd } from "@/components/ui/Price";
<Price service={s} />   // mono: "OD 1.200 RSD" style per locale  ·  <Duration minutes={30} />  ·  <SampleBadge />
```

```tsx
import { Chip } from "@/components/ui/Chip";
<Chip active={cat === "cuts"} onClick={…}>Vágás</Chip>     // <button aria-pressed>
<Chip as="span">45 perc</Chip>                               // static tag
```
Props: `as?: "button" | "span"` (default button), `active?`, `className`, + button props.

```tsx
import { GlassCard } from "@/components/ui/GlassCard";
<GlassCard className="p-5">…</GlassCard>   // ink @55% + blur 12px + 1px line-dark, radius card-sm. Hero only.
```
Props: `as?`, `className`, `children`, any div props.

```tsx
import { ArchFrame } from "@/components/ui/ArchFrame";
<ArchFrame ratio={0.78} rim className="w-full"><Photo id="green-room" sizes="40vw" /></ArchFrame>
```
Props: `ratio?: number` (w/h, default 0.78), `rim?: boolean` (thin ember rim, default true), `className`,
`children` (fills the frame). Semicircular top via CSS mask.

```tsx
import { Photo } from "@/components/ui/Photo";
<Photo id="arch-and-beam" sizes="(min-width:1024px) 40vw, 92vw" />                 // mono (default)
<Photo id="arch-and-beam" tone="hover" sizes="…" />                               // mono → colour on hover/focus-within
<Photo id="arch-and-beam" tone="color" sizes="…" />                               // colour only
<Photo id="green-room" shape="arch" gilt sizes="…" />                             // arch + ember rim
```
Props: `id: SalonImageId`, `sizes` (required), `tone?: "mono" | "color" | "hover"` (default mono),
`shape?: "rect" | "arch" | "arch-soft" | "round" | "card"` (card = radius 2rem), `gilt?` (= ember rim),
`ratio?`, `eager?` (LCP), `reveal?` (masked unveil on scroll, default true), `decorative?`, `position?`,
`className`, `imgClassName`, `style`. Alt text from `site.images.<id>`.

Others kept: `Section` / `Container` (`@/components/ui/Section`), `Icons` (`@/components/ui/Icons`, adds
`ArrowIcon`), `cx`.

## Motion — `@/components/motion/*` (client components)

All are progressive enhancement: without JS everything is visible and static. All are off under
`prefers-reduced-motion: reduce`.

```tsx
import { useSmoothScroll } from "@/components/motion/SmoothScroll";
const { lenis, stop, start } = useSmoothScroll();   // stop() while an overlay/dialog is open, start() after
```
`SmoothScroll` (provider) is already mounted in the locale layout. Lenis + GSAP ScrollTrigger are synced
(`lenis.on("scroll", ScrollTrigger.update)`, gsap ticker drives Lenis). Off on `/book*` and under reduced
motion → `lenis` is null and stop/start are no-ops. In your ScrollTrigger code just
`import { gsap } from "gsap"; import { ScrollTrigger } from "gsap/ScrollTrigger"; gsap.registerPlugin(ScrollTrigger)`
— no scroller option needed (Lenis drives the native scroll position).
Also: `stopSmoothScroll()` / `startSmoothScroll()` plain functions for non-React code.

```tsx
import { useIntroReady } from "@/components/motion/Loader";
const ready = useIntroReady();   // false while the intro loader is on screen, then true (always true on repeat visits)
```
The loader itself is mounted by the layout (home only, first visit per session). Non-React: the
`<html>` gets `data-intro="done"` and `window` fires `valentino:intro-done` when it finishes.

```tsx
import { RevealLines, RevealWords, RevealItem } from "@/components/motion/Reveal";
<RevealLines as="h1" className="t-display" lines={["Két terem,", <span className="t-taupe">egy boltív.</span>]} waitForIntro />
<RevealWords as="p" className="t-lead t-muted" text={t("hero.lead")} delay={300} />
<RevealItem index={i} distance={40}><Card/></RevealItem>
```
- `RevealLines`: `as`, `lines: ReactNode[]`, `className`, `lineClassName?: string | (string|undefined)[]`
  (array = one class per line, e.g. `[undefined, "t-taupe"]`; NO functions — server components can't pass them),
  `delay?` ms, `waitForIntro?`. Lines get 0.2em/0.14em clip padding so accents (Ő Č Ž) aren't cut.
  Clip mask, translateY 100%→0, 900ms ease-line, 120ms line stagger.
- `RevealWords`: `as`, `text: string`, `className`, `delay?`, `waitForIntro?`. translateY 24px + fade,
  700ms ease-word, 35ms stagger.
- `RevealItem`: `as?` (div), `index?` (stagger 100ms × index), `distance?` (28–48, default 36), `delay?`,
  `className`, `children`, `waitForIntro?`. ~800ms ease-out.
- `RevealStagger`: wraps each child in a RevealItem with increasing index (`className`, `itemClassName`, `as`, `itemAs`).
All play once via IntersectionObserver. NOTE: RevealItem owns `transform`/`opacity` transitions on its element —
put hover transforms on a child, not on the RevealItem itself.

```tsx
import { Magnetic } from "@/components/motion/spring";
<Magnetic strength={0.25}><LinkButton …/></Magnetic>  // fine pointers only
import { createSpring } from "@/components/motion/spring"; // { set(target), value, destroy() } for custom hovers
```

```tsx
import { LiquidReveal } from "@/components/motion/LiquidReveal";
<LiquidReveal id="people-under-arch-wide" sizes="100vw" priority position="50% 40%" className="absolute inset-0" />
```
Props: `id: SalonImageId` (mono base image = LCP via next/image, colour painted by canvas), `sizes`,
`priority?`, `position?` (object-position), `className`, `alt?` (defaults to `site.images.<id>`),
`autoStroke?: "touch" | "always" | "never"` (default touch). Fills its positioned parent. Pointer tracking is
global (overlay text/buttons above it don't block the brush).

```tsx
import { Wordmark } from "@/components/motion/Wordmark";
<Wordmark fit className="text-fog/90" />      // VALENTINO filling its container width (container-query units)
<Wordmark size="13rem" className="opacity-5" />
```
Props: `fit?` (fill width exactly — 18.8cqi), `size?` (CSS length), `as?`, `className`, `reveal?` (letters rise
after the intro). Always `aria-hidden`; the letters are CSS generated content, so axe contrast never flags it.
Colour it with `color` (e.g. `text-fog/90`, or `style={{ color: "rgb(239 233 225 / .05)" }}`).

```tsx
import { LiveStatus } from "@/components/motion/LiveStatus";
<LiveStatus />                  // ● Most nyitva · 19:00-ig   ·  10:42 Szabadka
<LiveStatus variant="compact" />
```
Props: `variant?: "full" | "compact"`, `showClock?` (default true), `className`. Europe/Belgrade time,
recomputed every 30s, hydration-safe (server renders a neutral placeholder with the same box size).

## Chrome (owned by FOUNDATION; already in the layout)
- The header is `position: fixed`. `<main>` gets `padding-top: var(--header-total)` (= `--header-h` + the 2rem
  preview strip while `salon.sampleContent`), so normal pages start below it — **do not add header height again**.
- Full-bleed hero that should sit UNDER the transparent header: put `data-header-overlay` on that section
  (main padding drops to 0) and pad your hero content with `pt-[calc(var(--header-total)+2rem)]`.
- `SiteHeader` — transparent with fog text, ink-2 @90% + blur after 24px scroll. Pages with a CREAM top
  section: add `data-header="cream"` to the first section → cream header with ink text until it scrolls.
  Nav: Férfi · Női · Szolgáltatások · Galéria · Rólunk · Kapcsolat (Team hidden), HU·SR·EN, Book. Mobile: Menu
  button → full-screen ink `<dialog>` (focus trap + Escape native, Lenis stopped).
- Loader: mounted in the layout for every marketing page, first visit per session only (sessionStorage `vl-intro`),
  never on booking/admin or with reduced motion. Hero copy: pass `waitForIntro` to reveals / `Headline`.
- `SiteFooter` — same on every page.
- `StickyBookBar` — `import { StickyBookBar } from "@/components/site/StickyBookBar"; <StickyBookBar dept="men" />`
  mobile only.
- `PageTransition` — unchanged API (`<PageTransition>{children}</PageTransition>`).

## Rules of thumb for page agents
- First section of a dark page needs top padding for the header: `pt-[calc(var(--header-h)+2rem)]` or full-bleed hero.
- Section tag + two-line headline + body is the standard section head.
- Prices/durations/times/counters always mono (`Price`, `Duration`, `.mono`).
- Ember never as text on cream (use `text-ember-deep`).

## CSS variables page code can read
`--header-h` (4rem / 4.75rem ≥1024), `--preview-h`, `--header-total`, `--gutter`, `--container` (88rem),
`--space-section` (5rem / 7rem), `--text-h1/h2/h3/lead/small/label`, world vars (`--surface`, `--on-surface`,
`--on-surface-muted`, `--taupe`, `--accent`, `--accent-text`, `--hairline`, `--btn-bg`, `--btn-fg`, `--focus-ring`).
`<html>` carries `.js` and `data-intro="pending|done"` before first paint.

## Notes
- Root font-size is fluid `clamp(100%, 0.2vw + 0.85rem, 125%)` — rem scales slightly with the viewport.
- `motion.css` reveal rules are unlayered (they beat utilities only in the hidden state); `.liquid` is in the
  components layer, so `absolute inset-0` on LiquidReveal works.
- Fonts: `@fontsource-variable/onest` + `@fontsource-variable/jetbrains-mono` (latin-ext; ő ű č ć š ž đ verified in
  both). Cormorant and the caron patch are gone; `--font-display` = Onest.

## FX3D
Both effects are client components, lazy (three.js / the fluid engine load via dynamic `import()` after
load + idle, never in the first chunk) and gated: WebGL2, ≥ 4 cores, no Save-Data/2G, no reduced motion;
frame time > 20 ms for 2 s → fallback. QA only: `window.__VALENTINO_3D__ = "force" | "off"` before mount
(`force` skips the core/perf-caveat gates and the frame budget so headless SwiftShader renders).

```tsx
import { ArchPassage } from "@/components/home/ArchPassage";
<ArchPassage
  id="arch"
  tag="03 · A boltív"                       // optional: boxed mono number + label, top-left
  heading={t("arch.heading")}               // optional: visually hidden h2; beat titles then become h3
  beats={[{ kicker, title, body? }, …]}     // 2–3 localized beats, crossfade at 0–1/n, 1/n–2/n, …
  fallbackImage={{ src: salonMonoData["arch-and-beam"].monoSrc, alt: t("…") }}
/>
```
- Renders its own full section: ink background, ≈280svh tall with a sticky 100svh stage (CSS sticky +
  ScrollTrigger progress; works with the global Lenis). Do NOT wrap it in an ancestor with `overflow: hidden`
  / `overflow: clip` / `contain: paint` — that breaks `position: sticky`. No extra padding needed.
- Overlay UI (tag, counter) sits below `--header-total`; beats bottom-left (desktop), bottom (mobile).
- 3D on: dark plaster wall, ember-rimmed arch, dolly through into a hazy back room (arched backlit mirror,
  barber chair). 3D off: the mono photo scales 1.04 → 1.24 with the same beats. Reduced motion: not pinned,
  photo + all beats laid out statically.
- The photo wrapper has `role="img"` + `aria-label={fallbackImage.alt}`; beats are real DOM text.

```tsx
import { FluidInk } from "@/components/fx/FluidInk";
<section className="relative overflow-hidden …">   {/* any positioned parent */}
  <FluidInk />                                      {/* absolute inset-0 background, pointer-events none */}
  <div className="relative">…CTA content…</div>
</section>
```
Props: `className?`, `scrim?` (default true — radial ink scrim for text legibility), `children?` (decorative
overlay only, rendered in a pointer-events:none layer; put real content NEXT to FluidInk). Fallback: static CSS
ember glow. Window pointer/touch input stirs the ink (passive listeners); auto-cursor orbit; paused off screen.
