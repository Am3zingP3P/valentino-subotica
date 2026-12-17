# QA-A report: visual, responsive, accessibility, performance (17 Dec 2026)

Scope: every public page in HU (home, men, women, services, team, gallery, about, contact, book, privacy,
cookies, terms, 404), plus home/men/women/book in SR and EN. Booking/admin flows themselves are covered by QA-B
(docs/QA-BOOKING.md).

## 1. Method
- Production build in an isolated dist dir (`NEXT_DIST_DIR=.next-qa-a next build && next start -p 3201`), no DB
  (booking in "not connected" mode). Chromium headless shell 1243 from `/opt/pw-browsers`, driven by Playwright
  scripts (kept outside the repo, in `/home/claude/qa-a-scripts/`):
  - `sweep.mjs`: 21 pages × 10 viewports = 210 loads. Per load: HTTP status, `scrollWidth - innerWidth`
    (+ offending elements), broken images, image upscale (rendered CSS size vs real pixels of the served file,
    object-fit aware), H1 count, tap targets < 44 px (inline links in running text exempt), console errors and
    warnings, failed requests, full-page screenshot.
  - `axe.mjs`: @axe-core/playwright, tags wcag2a/aa, wcag21a/aa, wcag22aa, best-practice; 13 HU + 13 EN pages
    at 390×844 and 1440×900 (reduced motion on, all lazy content scrolled into view).
  - `interact.mjs`: mobile menu (open, focus, focus trap, Esc, focus return, scroll lock, 320×568 and 844×390),
    sticky Book bar (hide on scroll down, return on scroll up, never covering the end of the footer), keyboard
    Tab path on home at 1440, services tabs with arrow keys, gallery lightbox (Enter, arrows, focus trap, Esc,
    focus return), reduced motion (no canvas, no running animations, nothing left hidden, no three.js request).
  - `links.mjs`: crawl of every internal `href` starting from /hu, /sr, /en (98 URLs incl. assets and all
    booking deep links). `lang.mjs`: the HU·SR·EN switcher on 12 pages × 3 locales (108 href checks), click-through,
    query-string retention on /book incl. after an in-flow step change.
  - `seo.mjs`: title, description, canonical, hreflang, robots, JSON-LD, `<html lang>` on 24 URLs; robots.txt,
    sitemap.xml, manifest, OG images, icons.
  - `perf.mjs`: 390×844 @3x, CDP CPU throttle 4×, network 9 Mbps / 1.5 Mbps / 60 ms RTT ("fast 4G"), cache off.
    LCP and CLS via PerformanceObserver, CLS again after scrolling the whole page, bytes on the wire per type,
    JS before the load event, and when (and whether) the three.js chunk is requested.
  - Glyph check: Cormorant/Onest rendering of ő ű Ő Ű č ć đ š ž Č Ć Đ Š Ž in the browser and with fontTools/PIL.
- Screenshots reviewed with contact sheets (`sheet.py`) at 320, 390, 768, 1024, 1440.

## 2. Device matrix (final sweep, 210 loads)

| Viewport | Pages | Horizontal overflow | Broken images | One H1 | Console errors | Upscale > 1.3× | Small touch targets |
|---|---|---|---|---|---|---|---|
| 320×568 | 21 | 0 | 0 | 21/21 | 0 | 0 | 0* |
| 360×740 | 21 | 0 | 0 | 21/21 | 0 | 0 | 0* |
| 390×844 | 21 | 0 | 0 | 21/21 | 0 | 0 | 0* |
| 430×932 | 21 | 0 | 0 | 21/21 | 0 | 0 | 0* |
| 768×1024 | 21 | 0 | 0 | 21/21 | 0 | 1 (About hero, 1.30×, see open) | – (fine pointer in test) |
| 1024×768 | 21 | 0 | 0 | 21/21 | 0 | 0 | – |
| 1280×800 | 21 | 0 | 0 | 21/21 | 0 | 0 | – |
| 1440×900 | 21 | 0 | 0 | 21/21 | 0 | 0 | – |
| 1920×1080 | 21 | 0 | 0 | 21/21 | 0 | 0 | – |
| 844×390 | 21 | 0 | 0 | 21/21 | 0 | 0 | 0* |

\* touch viewports: every link/button ≥ 44 px high. Footer links "Női"/"Tim" are 22–23 px wide but 44 px
high (WCAG 2.5.8 satisfied). The privacy page controller-data phone link was 18 px; fixed after the final sweep
(CSS only). On mouse (fine pointer) widths footer links stay 32 px high (≥ 24 px AA minimum, by design).
Console: the only error is the intended 404 status on the 404 URL. Warnings: `THREE.Clock` deprecation from
R3F 9 internals (40×, known, not trivially fixable in our code: the Clock is created inside R3F's store) and
lavapipe GPU-stall driver messages (headless only).

## 3. Issues found → fixed

| # | Severity | Issue | Fix (file) |
|---|---|---|---|
| 1 | High (visual) | Home reviews: Cormorant's old-style "9" in the giant "4,9" descended into the "★★★★★ az 5-ből" line at ≥ 1024 px (glyph over text). | `font-variant-numeric: lining-nums` on `.reviews-number` (`src/styles/sections.css`) |
| 2 | High (a11y, axe serious) | Gallery filter counts: contrast 4.4:1. | `opacity-60` → `opacity-75` (`src/components/site/GalleryGrid.tsx`) |
| 3 | Medium (a11y, axe moderate on every page) | Preview banner outside any landmark (`role="note"`). | `<aside aria-label="Előnézet/Pregled/Preview">` (`src/app/[locale]/layout.tsx`, new key `preview.label` in `messages/*/common.json`) |
| 4 | Medium (typography) | Serbian "Zakažite", "Ženski"…: Cormorant's lowercase caron is a tall deep wedge (verified: identical in the static TTF and the variable woff2, latin-ext subset *is* loaded, so not a subset/fallback bug). It read as floating above the word. | Tiny override font for č/š/ž only (caron shortened to 60 %, foot unchanged, weight axis kept; 1.7 KB each) declared after @fontsource so it wins for those code points: `scripts/fonts/caron_fix.py` → `public/fonts/cormorant-caron-fix-{normal,italic}.woff2`, `src/styles/fonts-fix.css`, imported in `src/app/[locale]/layout.tsx`. Uppercase Č Š Ž were already fine. HU ő ű render correctly (Cormorant even has `loclHUN` forms, used because `<html lang="hu">`). |
| 5 | Medium (image quality) | Photos blown up beyond 1.25×: `next/image` `sizes` ignored object-fit cover crops (a landscape photo in a portrait arch needs a wider file): women's page people photo 1.92×, men's sink 1.54×. | `Photo` multiplies the `sizes` lengths by `imageRatio / frameRatio` when cover-cropping by height (`src/components/ui/Photo.tsx`) |
| 6 | Medium (image quality) | Small source files shown too large: boombox 1.38–1.43×, wall clock 1.33–1.45× (About, men's page), About hero 1.59–1.75× at 768 and 844×390, gallery lightbox 1.34× (arch-and-beam full screen). | Men's page rect slots follow a landscape photo's own ratio up to 1.2 (`DepartmentPage.tsx`); About boombox stage `min(78%, 22rem)`, clock `min(80%, 18rem)`, hero photo `min(100%, 34rem)` (`sections.css`, `about/page.tsx`); lightbox frame capped at 1.25× the photo's pixels (`GalleryGrid.tsx` + `.lightbox-frame`) |
| 7 | Medium (visual, mobile) | About: the 3D boombox accent was clipped by the viewport edge at 320–430 px. | Same boombox-stage width change leaves room for the accent (`sections.css`) |
| 8 | Medium (layout) | Team page ≥ 1024: two sample profiles per department filled 2 of 4 columns, two thirds of each row empty. | `.team-dept`: department title left (sticky), cards right, auto-fill grid (`team/page.tsx`, `sections.css`) |
| 9 | Low (visual) | Home department cards at 768: titles of the two cards not aligned when one description is a line longer. | Mirror on top, text directly below, CTA pinned to the bottom (`.dept-link`, `.dept-text`, `.dept-cta` in `sections.css`) |
| 10 | Low (a11y, PLAN 44 px bar) | Touch targets 18–36 px: footer nav/legal links, footer phone/directions, home service-column titles, legal breadcrumbs, TOC, controller phone link. | `@media (pointer: coarse)` min-height 44 px (`sections.css`, `legal.module.css`) |
| 11 | Low (visual) | Mobile menu: when the dialog scrolls (short screens) the grain texture stopped after the first screenful (visible seam). | `.menu-dialog.grain::before { position: fixed }` (`sections.css`) |
| 12 | Low (a11y) | QA-B saw the skip link on screen in a booking screenshot: it showed on any `:focus` (also programmatic focus after a pointer navigation). | `.skip-link:focus-visible` (`sections.css`); keyboard Tab still reveals it. Not re-verified in a build (CSS-only, last change). |

## 4. Open issues (ranked)

1. **Medium – web fonts are the heaviest asset**: 170 KB (EN 109 KB, HU/SR 170–222 KB) on every page: Cormorant
   normal + italic and Onest, latin + latin-ext variable files. Options for the lead/SITE: drop the italic axis
   file where only one italic word is used above the fold, or subset Cormorant to the used glyphs.
2. **Medium – JS budget**: first-load JS ≈ 162–183 KB gz on marketing pages (target < 120 KB); ≈ 135 KB of it is
   React 19 + Next 16 runtime (see SITE note in HANDOFF). Booking page 214 KB (BOOKING-owned).
3. **Low – 404 server HTML**: the not-found response is streamed as `<html id="__next_error__">` without `lang`,
   with the home `<title>` until the client applies the 404 metadata (Next 16 streaming metadata behaviour). Status
   404 and noindex are correct; browsers end up with lang + "Az oldal nem található" title.
4. **Low – About hero at 768×1024**: arch-and-beam (678 px source) still 1.30× in a 544 px frame; acceptable,
   a better photo fixes it.
5. **Low – canonical/hreflang host** shows `http://localhost:3000` locally (static pages) and the request host on
   dynamic booking pages: set `NEXT_PUBLIC_SITE_URL` in production (already in QA-B's request list).
6. **Info – `THREE.Clock` deprecation warning** (R3F 9 + three r187), harmless; goes away with an R3F update.
7. **Info – staff sample names** "Borbély 1/2" use Cormorant's old-style "1", which looks like "ı" at display size;
   disappears with real names.
8. **Info – team portraits and detail crops** are small phone shots; a real photo shoot is the only real fix.

Checked and fine: language switcher (108/108 hrefs correct on 12 pages × 3 locales, click-through keeps the page,
`?dept=&service=` kept, also after an in-flow step change); all 98 crawled internal URLs 200 (only `/` → 307 `/hu`,
intended; `<link rel=preconnect href="/">` is emitted by Next itself); mobile menu (modal `<dialog>`, focus inside,
trap, Esc closes, focus returns to the menu button, page scroll locked, scrollable at 320×568 and 844×390); sticky
Book bar hides on scroll down, returns on scroll up, footer padded so the last line clears it; services tabs
(arrow keys, `aria-selected`); gallery lightbox (Enter opens, arrows step, focus trapped, Esc closes, focus returns
to the thumbnail).

## 5. Performance (Playwright lab numbers, 390×844, 4× CPU, 9 Mbps/60 ms, cache off, local server)

| Page | FCP ms | LCP ms | CLS (load / after full scroll) | JS before load (KB, wire) | three.js | Fonts KB | Total KB |
|---|---|---|---|---|---|---|---|
| /hu | 640 | 640 | 0 / 0 | 170 | 240 KB, requested at 1.9 s (load 1.1 s) | 204 | 1139 |
| /hu/ferfi-fodraszat | 544 | 708 | 0 / 0 | 168 | – | 170 | 642 |
| /hu/noi-fodraszat | 424 | 448 | 0 / 0 | 168 | – | 170 | 684 |
| /hu/szolgaltatasok | 328 | 328 | 0 / 0 | 173 | – | 170 | 558 |
| /hu/csapat | 356 | 356 | 0 / 0 | 168 | – | 170 | 598 |
| /hu/galeria | 388 | 388 | 0 / 0 | 183 | – | 170 | 762 |
| /hu/rolunk | 440 | 440 | 0 / 0 | 170 | 240 KB, only when the boombox nears the viewport (10.2 s, after scrolling) | 170 | 849 |
| /hu/kapcsolat | 376 | 376 | 0 / 0 | 163 | – | 170 | 543 |
| /hu/foglalas | 364 | 364 | 0 / 0 | 214 | – | 170 | 599 |
| /hu/adatvedelem | 416 | 416 | 0 / 0 | 166 | – | 204 | 584 |
| /sr | 536 | 620 | 0 / 0 | 170 | 240 KB at 1.8 s (load 1.0 s) | 222 | 1151 |
| /en | 536 | 536 | 0 / 0 | 170 | 240 KB at 1.4 s (load 0.8 s) | 109 | 1027 |

- three.js is never in the initial bundle; it is requested only after the load event + idle (home) or near the
  viewport (About). With `prefers-reduced-motion: reduce`: no three.js request and no canvas on /hu and /hu/rolunk
  (also total JS 233 KB instead of 484 KB on home).
- CLS 0 everywhere, including the 3D cross-fade and font swap.
- These are lab numbers on a fast local host; field LCP on real phones will be higher (RTT, TLS, CDN). Hero LCP
  is the hero section/text or the preloaded hero image, both rendered server-side.

## 6. Accessibility results
- axe (WCAG 2.0/2.1/2.2 A+AA + best practice), 52 runs (13 HU + 13 EN pages × 390/1440): **0 violations** after
  fixes (before: 1 serious color-contrast on gallery, 1 moderate `region` on every page).
- One H1 on every page (210/210). Landmarks: banner (header), aside (preview), main, contentinfo (footer), named
  navs (main, language, footer). Heading order checked on all pages (section labels are not headings; H2 per
  section, H3 inside).
- Keyboard path on home: skip link → wordmark → nav → HU·SR·EN → Book → hero CTAs → rating link → department
  arches → services → team → gallery → reviews → location (directions, phone, map button) → CTA → footer; focus
  indicator present on every stop.
- Reduced motion: content fully visible (no element left at opacity < 1 or clipped), no running animations, no
  canvas, no three.js.

## 7. SEO head
All 23 page URLs checked: localized `<title>` (unique) and description (106–166 chars), canonical, hreflang
`hu`, `sr-Latn`, `en`, `x-default`, `robots: noindex, nofollow` (sampleContent), OG image, `<html lang>` hu /
sr-Latn / en. Exactly one HairSalon JSON-LD `<script>` on home and contact (legal pages: one BreadcrumbList).
`/robots.txt` (`Disallow: /` while noindex), `/sitemap.xml` (36 URLs), `/manifest.webmanifest`,
`/{hu,sr,en}/opengraph-image` (PNG ~120 KB), icons: all 200.

## 8. Screenshots index (`/home/claude/valentino-shots/qa-a/`)
- `{locale}-{page}-{W}x{H}.png`: full-page screenshots of all 210 matrix loads (taken on the build with fixes 1–3,
  5, 8 and 10 applied; fixes 4, 6, 7, 9, 11, 12 came after, see the files below).
- `sheets/*.png`: contact sheets used for review (e.g. `hu-home-390-*.png`, `hu-home-1440-*.png`,
  `hu-about-320-1.png`, `hu-home-768-*.png`), `reviews-1440.png` (before) / `reviews-1440-after.png`,
  `team-1440-after.png`.
- `dept-cards-768-after.png`, `lightbox-1440.png` (1.25× cap), `menu-open-390.png`, `menu-open-320x568.png`,
  `menu-open-844x390.png`, `sticky-at-end-390.png`, `focus-ring-1440.png`, `reduced-motion-hu-1440.png`,
  `reduced-motion-hu-rolunk-1440.png`.
- Glyphs: `glyphs-display.png` (browser, final: ž š č with the fixed caron), `glyph-sr-book-h1.png`
  ("Zakažite termin"), `glyphs-pil.png` / `glyphs-caron.png` (original Cormorant outlines), `glyphs-fixed-pil.png`.
