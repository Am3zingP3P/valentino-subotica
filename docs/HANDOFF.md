# Handoff log (append-only)


## CONTENT/SEO agent — 15 Dec 2026

### Built
- `src/lib/seo/metadata.ts` — `buildMetadata({ locale, page, params?, title?, description?, noindex?, image? })`, `buildLayoutMetadata(locale)`, `siteViewport`, `SEO_PAGE_KEYS`, `ogImageUrl()`. Default titles/descriptions come from `messages/*/seo.json`.
- `src/lib/seo/site.ts` — `getSiteUrl`, `absoluteUrl`, `localizedPath/Url` (via `getPathname`), `languageAlternates` (hu, sr-Latn, en, x-default → HU), `isIndexable`, `SITEMAP_PAGES`, `formatAddress`.
- `src/lib/seo/jsonld.ts` — `hairSalonJsonLd(locale, { image?, description?, bookingAction? })`, `breadcrumbJsonLd`, `serializeJsonLd`, `<JsonLd data />` (server component). Verified facts only; no rating, priceRange or sameAs.
- `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/manifest.ts`, `src/app/icon.svg`, `src/app/apple-icon.png`, `src/app/favicon.ico` (replaced), `public/icons/{icon-192,icon-512,maskable-512}.png`.
- `src/app/[locale]/opengraph-image.tsx` + fonts `src/lib/seo/fonts/*.ttf` (OFL texts included).
- Legal pages `src/app/[locale]/(legal)/{privacy,cookies,terms}/page.tsx` + `_components/` (LegalPage, RichText, content.ts, legal.module.css). Copy: `messages/*/legal.json` (drafts pending legal review).
- `messages/*/seo.json`, `messages/*/legal.json`, polished copy in `src/content/catalog.seed.ts` (ids/numbers/types unchanged).
- `tests/unit/i18n-keys.test.ts` — key parity, no empty strings, ICU parses, same ICU arguments across locales (25 tests, all passing).
- `docs/CONTENT.md` (voice, glossary, keyword map), `docs/SEO.md` (implementation, GBP checklist, NAP, Search Console, go-live steps).
- Generator scripts: `scripts/seo/build_og_fonts.py`, `scripts/seo/build_icons.py` (+ `scripts/seo/pyshim/brotli.py`, a Node-zlib shim so fontTools can read WOFF2). New paths not in the ownership table: `scripts/seo/**`, `public/icons/**` — please assign to CONTENT/SEO.

### Routes
`/hu/adatvedelem`, `/sr/privatnost`, `/en/privacy` · `/hu/sutik`, `/sr/kolacici`, `/en/cookies` · `/hu/foglalasi-feltetelek`, `/sr/uslovi-zakazivanja`, `/en/booking-terms` · `/sitemap.xml` · `/robots.txt` · `/manifest.webmanifest` · `/{hu,sr,en}/opengraph-image` · `/icon.svg` · `/apple-icon.png` · `/favicon.ico`

### Env vars
- `NEXT_PUBLIC_SITE_URL` (recommended in production: final domain; fallback VERCEL_PROJECT_PRODUCTION_URL → VERCEL_URL → localhost)
- `SEO_NOINDEX=1` (optional: force noindex). `VERCEL_ENV=preview` is noindex automatically.
- Legal copy reads `BOOKING_RULES.cancelWindowHours` (env `BOOKING_CANCEL_WINDOW_HOURS`) so the terms always match the engine.

### Verified
- `npx tsc --noEmit`: 0 errors (whole project, at time of writing). `npx vitest run tests/unit/i18n-keys.test.ts`: 25/25.
- Dev server (in an isolated copy, because `globals.css` imported the not-yet-existing `src/styles/sections.css` + `motion.css` and every route returned 500 in the shared tree): all routes above 200; head tags checked (title, description, canonical, 4 hreflang, OG/Twitter, `noindex, nofollow`, icons, manifest); robots = `Disallow: /`; sitemap = 36 URLs with alternates; OG PNGs checked in HU/SR/EN; HairSalon + BreadcrumbList JSON-LD shape checked.
- Playwright 390×844 and 1440×900 on the legal pages: no horizontal overflow, no console errors, one H1.

### Requests to other owners
- **SITE**: (1) render `<JsonLd data={hairSalonJsonLd(locale)} />` on home and contact; (2) stop using `site.meta.*` (duplicates `seo.json`, mentions the 4.9 rating which goes stale); all pages should use `buildMetadata({ locale, page })`; (3) header: if the header overlays the first section, set `--legal-hero-offset: var(--header-h)` globally or tell me and I'll add it to the legal hero; (4) the footer already links to the legal pages; keep the labels in sync with the page titles.
- **Lead**: (1) `alternateLinks: false` in `src/i18n/routing.ts` (next-intl's `Link:` header uses `hreflang="sr"` and an unprefixed x-default, which contradicts our HTML hreflang); (2) add `taxId` / `registrationNumber` (null) to `salon.ts` when known, and set `legalName` only after the owner confirms (don't print the partners' names before that); (3) `common.json` HU fix below.
- **BOOKING**: tell me the staff session cookie name when `src/lib/auth` exists. I'll add it in `src/app/[locale]/(legal)/_components/content.ts` (it shows "to be confirmed" until then).

### Copy corrections (proposed; owners apply)
`file · key: current → proposed`

**messages/hu/common.json (Lead)**
- `price.from`: `{price} -tól` → `{price}-től` (no space; the price ends in "RSD" → front vowel: "2 500 RSD-től")

**messages/hu/site.json (SITE)**
- `home.hero.rating`: `{value} a Google-ön` → `{value} a Google-on` (vowel harmony: "gugli" takes back vowels). Same fix ("Google-ön" → "Google-on") in `home.hero.ratingLink`, `home.intro.body2`, `home.reviews.title`, `home.reviews.read`, `home.reviews.honest`.
- `home.departments.women.body`: `Vágás, festés és styling – a zöld teremben ott vár a búrás szárító is.` → `Vágás, festés és frizurák – a zöld teremben a búrás szárító is ott vár.`
- `dept.men.lead`: `…géppel vágás…` → `…gépi hajvágás…`
- `dept.women.lead`: `Vágás és szárítás, festés…` → `Vágás és beszárítás, festés…`
- `dept.women.servicesTitle`: `Vágás, festés, styling.` → `Vágás, festés, frizura.`
- `meta.women.description`: `Vágás és szárítás,…` → `Vágás és beszárítás,…` (or delete `meta.*`, see request above)

**messages/sr/site.json (SITE)**
- `home.departments.women.body`: `Šišanje, farbanje i stilizovanje, a u zelenoj…` → `Šišanje, farbanje i frizure, a u zelenoj…` ("stilizovanje" is a calque)
- `dept.women.servicesTitle`: `Šišanje, boja, stil.` → `Šišanje, farbanje, frizure.`
- `footer.directions`: `Uputstva za dolazak` → `Kako do nas` (also `messages/sr/common.json` `cta.directions` — Lead)

**messages/en/site.json (SITE)**
- `dept.men.lead`: `Cuts, skin fades, clipper cuts…` → `Cuts, fades, clipper cuts…` (catalog now says "Fade haircut"; "skin fade" is a specific variant)

**messages/hu/booking.json (BOOKING)**
- `review.policy`: `Az időpont előtt {hours} óráig online díjmentesen lemondhatja vagy áthelyezheti.` → `Legkésőbb {hours} órával az időpont előtt online díjmentesen lemondhatja vagy áthelyezheti.` ("12 óráig" reads as "until 12 o'clock")
- `email.manageHint`: `Az időpont előtt {hours} óráig online módosíthat vagy mondhat le.` → `Legkésőbb {hours} órával az időpont előtt online módosíthat vagy mondhat le.`
- `email.labels.priceFrom`: `{price}-tól` → `{price}-től` (consistent with `site.price.from`)
- `steps.stepOf`: `{current}. lépés / {total}` → `{current}. lépés (összesen {total})`
- Typography: em dash "—" → spaced en dash "–" in `department.hint`, `review.payment`, `success.manageHint`, `manage.rescheduled`

**messages/sr/booking.json (BOOKING)**
- `steps.department` and `review.department`: `Salon` → `Odeljenje`; `department.heading`: `Koji salon vam treba?` → `Koje odeljenje vam treba?` (site says "Jedan salon, dva odeljenja")
- `details.legal`: `…u skladu sa <privacy>obaveštenjem o privatnosti</privacy>.` → `…u skladu sa <privacy>politikom privatnosti</privacy>.` (page title is "Politika privatnosti")
- `review.policy`: `…najkasnije {hours} sati pre početka.` → `…najkasnije {hours, plural, one {# sat} few {# sata} other {# sati}} pre početka.` (same plural pattern in `email.manageHint`; `manage.tooLate`: `Manje od {hours} sati` → `Manje od {hours, plural, one {# sata} few {# sata} other {# sati}}`)
- `email.confirmation.intro` / `email.reschedule.intro` / `email.cancellation.intro` / `email.reminder.intro`: `Poštovani/a {name},` → `Zdravo, {name},` (the slash form reads like a form letter; matches HU "Kedves" and EN "Hello")
- `success.directions`, `email.directions`: `Uputstva za dolazak` → `Kako do nas`

**messages/en/booking.json (BOOKING)**
- `details.legal`: `…described in the <privacy>privacy notice</privacy>.` → `…described in the <privacy>privacy policy</privacy>.` (matches the page title)
- `review.policy`: `…free of charge until {hours} hours before…` → `…free of charge up to {hours} hours before…`; same in `email.manageHint` (`until` → `up to`)

**messages/*/admin.json** — still empty at time of review; nothing to proofread.

### Known gaps
- Legal texts are drafts: need review by a Serbian lawyer and owner approval (retention 24 months, 15-minute lateness rule and no-show policy are proposals). Registered name, PIB, MB, e-mail, database provider and data-centre regions are shown as "to be confirmed".
- Staff cookie name pending (BOOKING). Cookie notice says no browser storage is used. That is true today (the booking flow keeps state in the URL); update it if that changes.
- HairSalon JSON-LD is ready but not yet rendered on any page (SITE).
- Keyword map is hypotheses only; validate with GBP *Performance → Searches* and Search Console.

## BOOKING agent — interim note (cookies)
Staff-only cookies, set only on `/admin` after login (never for website visitors), both essential:
- `vlt_admin` — signed session (httpOnly, Secure in production, SameSite=Lax, path `/`, 7 days). Contains only the user id + a session version (no personal data).
- `vlt_admin_locale` — admin interface language (hu/sr/en), 1 year.
The public booking flow sets no cookies and uses no browser storage: step state lives in the URL, form fields in memory only.
Booking copy corrections from the CONTENT review have been applied to messages/*/booking.json.

## SITE agent — 15 Dec 2026

### Built
- **Design system** — `src/styles/tokens.css` (roles kept; added `saffron-deep`, `umber`, `green-deep`, `leaf`, `gilt-deep`, `parchment`; fluid type scale; metric-adjusted Cormorant fallback against font-swap CLS), `base.css` (surfaces `surface-{ivory,butter,saffron,green,espresso}` that set text/accent/button/focus colours, 12-col grid, type classes, static SVG grain), `components.css` (buttons with "gilt mirror" hover hairline, sweep/CTA links, numbered section labels, arch + double-gilt frames, badge, price/duration, service rows, native `<details>` FAQ with animated height, chips, open-status, hours table), `sections.css` (chrome + every page), `motion.css`. Contrast for every text/background pair: `python3 scripts/images/contrast.py` (all ≥ 4.5; never ivory on saffron, gilt/ochre never text on light).
- **UI primitives** `src/components/ui/`: `Section`/`Container`, `SectionLabel`, `LinkButton`/`AnchorButton`/`Button`, `Photo` (next/image in arch/rect/round frame, gilt, scroll unveil, LCP mode), `Price`/`Duration`/`SampleBadge`/`formatRsd`, icons incl. `ArchMark` (vaulted mirror + the wooden beam = the logo mark).
- **Chrome** (`src/app/[locale]/layout.tsx`, `src/components/site/`): preview banner (common.preview.banner while `salon.sampleContent`), sticky header (wordmark, Men · Women · Services · Team · Gallery · Contact, HU · SR · EN switcher keeping page + dynamic params + query, always-visible Book; header takes the first section's colour via `[data-top]` and turns ivory on scroll), native-`<dialog>` mobile menu (focus trap/Esc/focus return, staggered CSS entrance), footer (address, phone, directions, hours, nav, legal links, sample note, oversized wordmark), `StickyBookBar` (mobile, department/services pages, hides on scroll down, footer padded so it never covers content). Admin messages are not sent to the client provider.
- **Pages**: home (hero + 7 numbered sections + final CTA), `/men`, `/women` (shared `DepartmentPage`), `/services` (Radix Tabs, CSS sliding pill, category anchors, `#men|#women|#<categoryId>` deep links), `/team` (honest sample profiles, vaulted monogram slots, "Book with …" → `/book?staff=&dept=`), `/gallery` (filter All/Salon/People + Radix Dialog lightbox: arrows, swipe, focus return, HU/SR/EN alt), `/about` (verified square story from RESEARCH.md: "bears the names of" Jakab & Komor, synagogue completed 1902 / reopened 2018, City Hall, dairy market, park with fountain; no founding year), `/contact` (address, live open status, hours, directions, tel, drawn map + Google map on tap, booking CTA), localized `not-found.tsx` + `(site)/[...rest]` catch-all, `(site)/template.tsx` view transitions (React `<ViewTransition>`, CSS in motion.css).
- Every page: `buildMetadata({ locale, page })`, `setRequestLocale`, `generateStaticParams`. `<JsonLd data={hairSalonJsonLd(locale)} />` on home and contact. `site.meta.*` removed except `meta.notFound` (404 title).
- **Booking links** follow CONTRACT §3: `/book?dept=…&service=…` per service, `/book?dept=` on department pages, `/book?staff=&dept=` on staff cards. Consultation-only services show "Consultation first" + tel link instead of Book.
- **Open now** (`src/components/site/hours.ts`, `OpenHours.tsx`): computed client-side in Europe/Belgrade every minute (static pages never freeze the status); SSR renders an empty line of equal height.
- **Images**: `scripts/images/build_salon_images.py` → 18 graded crops in `public/images/salon/` + `salon-images.generated.ts`. Inventory, crops, placements and consent status: `docs/IMAGES.md`.
- **3D**: `src/components/site/Lazy3D.tsx` imports `@/components/three/HeroMirror` and `BoomboxObject` through `next/dynamic({ ssr:false })`. Hero renders `HeroMirrorFallback` (server, LCP, same geometry) underneath and `LazyHeroMirror` on top inside the CSS arch opening; About renders the boombox accent off the corner of the boombox photo (own positioned wrapper). Nothing waits for WebGL.
- **Copy**: `messages/{hu,sr,en}/site.json`, identical key sets (223 → now fewer after meta removal; the i18n key test should still pass). CONTENT review corrections applied (HU "Google-on", beszárítás, gépi hajvágás, frizura; SR frizure, "Kako do nas"; EN "fades").

### Verify
- `npx tsc --noEmit` — clean for SITE files (remaining errors at time of writing are in BOOKING files: `src/app/admin/(panel)/page.tsx` missing `CalendarView`, `src/app/api/booking/ics/[token]/route.ts` `RouteContext`).
- `NEXT_DIST_DIR=.next-site npx next dev -p 3101`; screenshots in `/home/claude/valentino-shots/site/` (every page in HU at 390×844, 768×1024, 1440×900; home in SR and EN). Overflow sweep also at 320, 430, 844×390, 1024, 1280, 1920: no horizontal overflow; one H1 per page; no console errors (only the 3D agent's `THREE.Clock` deprecation warning and the expected 404 status on the 404 test URL).
- Interaction checks done with Playwright: menu open/Esc/focus return, language switch keeps page (`/hu/ferfi-fodraszat` → `/sr/muski-frizer`) and query (`/en/book?dept=men&service=men-fade` → `/hu/foglalas?dept=men&service=men-fade`), lightbox arrows/close/focus return, gallery filter, tabs via keyboard and hash.

### Performance note (honest)
Production build measured on 15 Dec: first-load JS (modern browsers, gz) ≈ 165 KB on home/men/about, ≈ 175 KB on gallery, services slightly more (Radix Tabs). Of this ≈ 135 KB is the framework itself (React DOM 19.3 ≈ 70 KB + Next 16 client/router ≈ 60 KB); SITE code + next-intl + next/image ≈ 30 KB. The 120 KB target is not reachable with this framework baseline; Motion was removed from the marketing pages to keep our share small. three.js is never in the initial bundle.

### Requests
- **Lead**: (1) `src/app/not-found.tsx` (root, non-locale paths) is not mine — consider a minimal branded one. (2) Optional: allow-list `quality` values if we ever want q>75 (`images.qualities`), currently default 75 is used. (3) The `Studio lepote Baron` same-address issue (RESEARCH L1): once the owner describes the entrance, add a one-line "how to find the door" fact to `salon.ts` and I'll show it in the location block.
- **3D**: `THREE.Clock` deprecation warning appears in the console when the hero canvas mounts — please switch to `THREE.Timer`.
- **CONTENT/SEO**: header is sticky (not overlaying), so no `--legal-hero-offset` is needed. Legal pages may set `data-top="<tone>"` on their first section (or use `<Section top tone=…>`) if they want the header to match their hero colour.
- **Owner/Lead before launch**: publication consent for every person in the photos (docs/IMAGES.md), real prices/team, the Google review deep link (`salon.googleReviewUrl` — when set, the reviews block shows a "Leave a review" button instead of the "link coming soon" note), re-check the 4.9/57 rating date.

### Known gaps
- Photos are low-resolution phone shots; detail crops are deliberately shown small in frames. A real shoot would lift gallery/team pages.
- Team portraits are monogram slots until consented portraits exist.
- `home.location.title` copy key is currently unused (street name is used as the heading).
- View transitions animate only in browsers with the View Transitions API (Chromium 125+, recent Safari/Firefox); others swap instantly.

## 3D agent — 15 Dec 2026
**Built** (all procedural R3F 9 + three r187, details in `docs/3D.md`):
- `HeroMirror` ({ image: { src, width, height, alt }, className?, variant?: "hero" | "compact" }): an arch-topped gilded mirror with a swept moulding profile, about 230 instanced pearl beads and a shell crest, PBR gilt in a procedural warm PMREM environment. The glass shows the salon photo with parallax depth, a bevelled edge, a lamp sheen and an etched-glass ornament modelled on the salon's mirrors. Dust motes glint in the lamp beam. It reacts to the pointer (desktop) and to scroll, breathes when idle, and eases back to rest.
- `HeroMirrorFallback` (same `image`, plus `className?`, `variant?`, `priority?` = true, `sizes?`): **server-safe, no three.js**. The same photo in a CSS arch with a gilt band, pearl ring and double gilt hairline, on the same backdrop gradient, at the same size and position as the 3D mirror at rest, so the canvas cross-fades without a jump. It uses `next/image` with `preload` and `fetchPriority="high"`.
- `ArchesScene` ({ active?: "men" | "women" | null, className? }): two vaulted arches. The saffron men's room has a gilded mirror and a studded chair; the green women's room has the wood beam and a hood dryer. A tulip sconce sits between them. `active` lifts that arch's veil, floods it with light and leans the view towards it.
- `BoomboxObject` ({ className? }): a low-poly silver cassette boombox with woofers, tweeters, a tuner, a cassette with turning reels, a handle and an antenna, on a transparent canvas. It turns slowly and "plays" on hover.
- `useCanRender3D()`, plus a shared loader (`SceneMount`): mount → reduced-motion / Save-Data / 2G / deviceMemory checks → near the viewport → `load` + idle → WebGL2 probe (`failIfMajorPerformanceCaveat`) → lazy import → fade in after the first frame. Rendering pauses off-screen or in a hidden tab. DPR is capped at 1.5 / 1.25 and drops further on slow frames. An error boundary and context-loss handling keep the fallback. Everything is disposed on unmount. The canvas is aria-hidden with pointer-events none.
- Textures: `public/textures/hero-room.jpg|webp` (1200×1588, warm-graded crop of `barber-standing-arch-boombox.png`) and `arch-interior.jpg|webp` (a people-free, low-res alternative). Regenerate with `python3 scripts/three/make-textures.py`.
- Tools: `scripts/three/shoot.mjs` (Playwright and lavapipe screenshots, console output, draw calls per frame) and `scripts/three/measure-bundle.mjs`.

**Use (SITE agent):** import via `next/dynamic(() => import("@/components/three").then(m => m.HeroMirror), { ssr: false })` in a client component. Render `<HeroMirrorFallback image={…} />` underneath, in a `relative` container with a definite height. Example image: `{ src: "/textures/hero-room.jpg", width: 1200, height: 1588, alt: <localised> }`. Drive `ArchesScene active` from hover **and focus** of your own panels. Snippets are in `docs/3D.md`.

**Perf:** draw calls per frame are hero 7, boombox 13, arches 26. The lazy JS is a shared three + R3F chunk of about 246 KB gz plus the scene modules (3–7 KB gz). The hero path is about 252 KB gz, at the ~250 KB budget, and none of it is in the initial bundle. Frame times on this machine come only from a CPU software rasteriser, so they are not representative; please profile on a real mid-range Android before launch.

**Open issues / requests**
- The hero photo shows one staff member (unnamed): **publication consent to confirm**. The people-free alternative (`arch-interior`) is low-res. Swap after the photo shoot as described in docs/3D.md.
- Lead: my first `next dev` run (like the other agents') auto-added `.next-3d/...` entries to `tsconfig.json` `include`. They are harmless (`.next-*` is excluded); tidy them if you like.
- Lead/SITE: during my session `src/app/globals.css` imported `../styles/sections.css` and `motion.css`, which did not exist yet, and that broke every route in dev. I verified in a gitignored scratch copy instead (since deleted).
- Dev console: `THREE.Clock … deprecated` comes from R3F 9 internals with three r187 and is harmless.
- The temporary test route `src/app/admin-3d-test/` has been deleted. The `__3d-test` name from the brief would have been a non-routable private folder.

## BOOKING agent — final handoff
Full architecture, schema, env vars, owner setup, migrations and security: **docs/BOOKING.md**.

**Built**
- DB layer: `src/lib/db/{sql,core,index,migrations}.ts` — one tagged-template `sql` interface over postgres.js (DATABASE_URL / POSTGRES_URL; Supabase pooler → `prepare:false`, `max_pipeline:1`; SSL `require`) and PGlite (dev `./.pglite`, in-memory in tests). Production without a URL → `getDb()` = null → "booking not connected" mode. `db/migrations/0001_init.sql` (btree_gist + `EXCLUDE USING gist` no-overlap constraint), idempotent runner under `pg_advisory_xact_lock`, runs on first DB use per process and via `npm run db:migrate` (`scripts/db-migrate.ts`). Seeds `catalog.seed.ts` only into empty tables. `scripts/db-sync-migrations.ts` embeds the .sql files (unit test guards drift).
- `getCatalog()` (`src/lib/catalog.ts`): DB-backed, active + ordered, `source: "database"`; seed fallback when no DB or DB unreachable. Signature unchanged.
- Engine (pure, DST-safe): `src/lib/booking/{time,availability,selection,phone,config}.ts`. Use-cases: `service.ts` (create/cancel/reschedule/availability, idempotency, rate limits, 23P01 handling with fresh alternatives), `admin.ts`, `reminders.ts`, `security.ts`, `ics.ts`, Server Actions `actions.ts`.
- E-mail: `src/lib/email/*` (Resend REST, HU/SR/EN templates: confirmation, reschedule, cancellation, reminder; .ics attached). Skips silently without `RESEND_API_KEY`.
- Public UI: `src/app/[locale]/(booking)/book/page.tsx`, `book/manage/[token]/page.tsx`, `src/components/booking/*` (6 steps, URL state via `history.pushState`, deep links, Motion transitions with reduced-motion, keyboard calendar grid, aria-live, focus moved to each step heading, honest not-connected screen). Uses `buildMetadata` (manage page noindex + no-referrer) and site primitives (`.btn`, `.surface-*`, `.label`, `SectionLabel`).
- Admin: `src/app/admin/**` (own `<html>`, noindex), `src/components/admin/*`, `src/lib/auth/*`. Login, `/admin/setup` (ADMIN_SETUP_TOKEN, only while no owner exists), roles owner/reception/stylist enforced server-side in every action, day view (column per stylist, horizontally scrollable), week, month, appointment drawer (status, move with conflict check, internal note), manual booking with free-time suggestions, customers + history, services + categories CRUD (3 languages, staff assignment), team (profile, hours, breaks, time off), holidays/special hours, users, audit log, account/password, CSV export. HU default / SR / EN.
- Messages: `messages/*/booking.json`, `messages/*/admin.json` (identical key sets; test enforces). CONTENT copy corrections applied.
- Tests: `tests/unit/booking/*.test.ts` — 69 booking tests (94 total in repo), all green.

**Routes**: `/{hu}/foglalas` `/{sr}/zakazivanje` `/{en}/book` (+ `?dept=&service=&staff=`), `/…/kezeles|upravljanje|manage/[token]`, `GET /api/booking/availability`, `GET /api/booking/ics/[token]`, `GET /api/cron/reminders`, `GET /api/admin/export`, `/admin/*`.

**Env vars**: `DATABASE_URL` | `POSTGRES_URL`, `AUTH_SECRET` (≥32 chars, required for admin in prod), `ADMIN_SETUP_TOKEN` (≥12 chars, once), `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`; optional `BOOKING_TOKEN_SECRET`, `BOOKING_DB` (pglite|none), `PGLITE_DIR`, `DB_POOL_MAX`, `BOOKING_MIN_NOTICE_MIN`, `BOOKING_HORIZON_DAYS`, `BOOKING_SLOT_STEP_MIN`, `BOOKING_CANCEL_WINDOW_HOURS`, `REMINDER_HOURS_BEFORE`.

**Verified**: `npx tsc --noEmit` clean; `npx vitest run` 94/94. Playwright (Chromium) against `NEXT_DIST_DIR=.next-booking next dev -p 3103` in PGlite mode: book → success → manage → cancel in hu/en/sr at 390×844, 1440×900, 320×640 (no console errors, no horizontal overflow); deep link + reschedule; not-connected mode (`BOOKING_DB=none`) shows the call notice, never a success; admin setup → login → day view shows the booking → status change, week/month and all admin pages at both sizes.

**Requests to other owners**
- Lead: add `vercel.json` → `{"crons":[{"path":"/api/cron/reminders","schedule":"0 7 * * *"}]}` and set `AUTH_SECRET`, `ADMIN_SETUP_TOKEN`, `CRON_SECRET`, `DATABASE_URL`/`POSTGRES_URL` (+ `RESEND_API_KEY`, `EMAIL_FROM`, `NEXT_PUBLIC_SITE_URL`) in Vercel. `next dev` with a custom `NEXT_DIST_DIR` rewrites the `include` list of `tsconfig.json`; I restored the committed version — consider adding `".next-*/types/**/*.ts"` once so it stops churning (exclude already has `.next-*`).
- Lead: `@electric-sql/pglite` is loaded at runtime with `turbopackIgnore` (never bundled; dev/test only). If a production `next start` with `BOOKING_DB=pglite` is wanted, keep it in devDependencies installed locally — fine as is.
- CONTENT: cookie names for the notice are in the interim note above (`vlt_admin`, `vlt_admin_locale`, staff only). Booking terms should state: free online cancel/reschedule until 12 h before (configurable), pay at the salon.
- SITE: booking pages render inside your header/footer; booking styles are scoped under `.bk-*` (`src/components/booking/booking.css`). The Cormorant "Ž" in "Zakažite" renders with a high caron at display sizes — check the latin-ext subset/fallback.

**Known gaps**
- Reminders are e-mail only (SMS/Viber later); with Hobby cron (daily) reminders arrive up to 24 h ahead rather than exactly 24 h.
- Admin calendar has no drag-and-drop (move via the drawer form); admin overrides do not warn about working hours (overlaps are still impossible).
- Staff names are single-language in the admin editor (applied to all three locales).
- No customer merge/delete UI yet (GDPR erasure requests: handle via DB until added); no deposits/payments (out of MVP scope).
- PGlite is single-process: stop `next dev` before `npm run db:migrate` locally; restart dev after editing `src/lib/db/*`.

## QA-B (booking + admin: functional, security, language) — 17 Dec 2026
Full report: **docs/QA-BOOKING.md**. Final run: booking E2E 60/60 and admin E2E 60/60 on phone-390, phone-320, tablet-768, desktop-1440; `npx vitest run` 95/95; `npx tsc --noEmit` clean.

**Fixed**: double-tap race answered "slot taken" to a parallel duplicate (`src/lib/booking/service.ts` + unit test); deep links from the site's department/team Book buttons jumped to the next step on the first service tap so combinations were impossible (`BookingFlow.tsx`); consultation-only services from the URL appeared in the summary (`BookingFlow.tsx`); success greeting used the Hungarian surname (`Outcome.tsx`); unreadable "Go to sign in" button on /admin/setup (`admin.css`); server-side length/shape caps for service/staff actions (`admin.ts`); HU/SR/EN copy fixes incl. ICU plurals for hours (`messages/*/booking.json`, `messages/*/admin.json`, `src/lib/email/templates.ts`).

**E2E specs**: `tests/e2e/booking.spec.ts`, `tests/e2e/admin.spec.ts`, `tests/e2e/helpers.ts` — run against any `BASE_URL` (+ `NODB_BASE_URL` for the not-connected test, `ADMIN_SETUP_TOKEN`, optional `ADMIN_EMAIL`/`ADMIN_PASSWORD`), `--workers=1`. Command in docs/QA-BOOKING.md.

**Requests**: Lead — add security headers in `next.config.ts` (nosniff, Referrer-Policy, frame-ancestors / X-Frame-Options, `X-Robots-Tag: noindex` on `/admin` + `/api/admin`), set `NEXT_PUBLIC_SITE_URL` in production. Content — HU 4-digit prices render "2500 RSD" (CLDR) vs "2 500" in CONTENT.md. SITE/QA-A — check the skip link is only visible on focus (seen next to the sticky header in a 320 px full-page screenshot of the booking success page). Sandbox note: Playwright 1.66 needs Chromium 1259; `/opt/pw-browsers` has 1243 (use a `PLAYWRIGHT_BROWSERS_PATH` folder with symlinks).

## QA-A (visual, responsive, a11y, performance) — 17 Dec 2026
Full report: **docs/QA.md**. 21 pages × 10 viewports (320→1920 + 844×390): 0 horizontal overflow, 0 broken images, one H1 everywhere, 0 console errors (only `THREE.Clock` warnings). axe on 26 pages × 2 sizes: 0 violations. 98 internal URLs 200; language switcher 108/108. CLS 0; three.js only after load+idle, never with reduced motion.

**Fixed**: "4,9" old-style 9 overlapping the stars line (lining-nums); gallery count contrast; preview banner now an `<aside>` landmark (`common.preview.label` added in 3 locales); Cormorant's tall lowercase caron (č š ž) via a 1.7 KB override font (`scripts/fonts/caron_fix.py`, `public/fonts/`, `src/styles/fonts-fix.css`); `Photo` scales `sizes` for cover crops; small photos no longer blown up (men's photo row, About boombox/clock/hero, lightbox capped at 1.25×); About 3D boombox no longer clipped on phones; team page split layout ≥1024; department card titles aligned; 44 px touch targets on coarse pointers (footer, legal); menu grain seam; skip link only on `:focus-visible`.

**Open / requests**: Lead/SITE — fonts are 170–222 KB per page (consider dropping/subsetting the Cormorant italic file); first-load JS 162–183 KB gz (framework baseline); 404 streamed HTML lacks `lang` until hydration (Next behaviour); set `NEXT_PUBLIC_SITE_URL`. BOOKING — /book first-load JS 214 KB. 3D — `THREE.Clock` warning comes from R3F internals.

## v2 FOUNDATION — 17 Dec 2026
Tokens, base CSS, UI primitives, motion library and site chrome rebuilt to the v2 design system. API reference for
page agents: **docs/V2-PRIMITIVES.md**.

**Files**: `src/styles/{tokens,base,components,chrome,sections,motion}.css` (chrome.css new; sections.css now only legacy
page sections recoloured; fonts-fix.css + `public/fonts/cormorant-caron-fix-*` deleted), `src/app/globals.css`,
`src/app/[locale]/layout.tsx`, `src/components/ui/{Button,SectionTag,SectionLabel,Headline,Chip,GlassCard,ArchFrame,Photo,Price,Section,Icons,index}.tsx`,
`src/components/motion/{intro.ts,SmoothScroll,Loader,Reveal,spring,LiquidReveal,Wordmark,LiveStatus}.tsx`,
`src/components/site/{SiteHeader,SiteFooter,StickyBookBar}.tsx`, `messages/*/common.json` (+`status`, +`chrome`).

**Behaviour**: dark default body (ink/fog), ember selection + 2px focus ring; legacy colour names remapped (no yellow/green
anywhere); header fixed (transparent → ink-2 blur on scroll; `data-header="cream"` / legacy light `data-top` → cream
header), honest preview strip inside the header while `salon.sampleContent`; `<main>` padded by `--header-total`
unless a section has `data-header-overlay`; Team removed from header/menu/footer nav; full-screen menu dialog
(focus trap, Escape, Lenis stopped); footer ink with rounded top, live status, hours, wordmark 13rem @5 %; loader on
first visit per session (all marketing pages; never booking/admin/reduced motion) driven by an inline head script
(`html.js` + `data-intro`), CSS fallback lifts it if JS never loads; reveals are progressive (no-JS: 0/23 hidden).

**Verified**: `npx tsc --noEmit` clean; `npx vitest run` 116/116; Playwright 390/1024/1440 on /hu, /sr, /hu/szolgaltatasok,
/en/about, /hu/galeria, /hu/foglalas, /en/contact: 0 overflow, 0 console errors; axe (wcag2a/aa/21aa/22aa) 0 violations
on /hu, /hu/szolgaltatasok, /sr/kontakt, /en/about + a temporary primitives page (removed); ő ű č ć š ž đ render in
Onest and JetBrains Mono; LiquidReveal paints colour on pointer move and auto-strokes on touch; reduced motion → no
loader, no Lenis, everything visible.

**Notes / requests**
- BOOKING: `src/app/admin/layout.tsx` still imports `@fontsource-variable/cormorant-garamond` — swap to
  `@fontsource-variable/onest/wght.css` + `@fontsource-variable/jetbrains-mono/wght.css` (`--font-display` is Onest now).
  `<main>` already has header padding: the booking hero shows a large empty band above "Online foglalás" — drop any
  extra top padding meant for the old sticky header.
- HOME: `sr` date in the hero rating renders Cyrillic ("децембар") — format with `sr-Latn-RS`.
- Lead: `@fontsource-variable/cormorant-garamond` can be removed from package.json once admin stops importing it.
  `.next-foundation` entries were added to tsconfig.json by `next dev` (left in place per contract).
- `formatRsd` now forces grouping (`useGrouping: "always"`) so HU 4-digit prices read "2 500" as in CONTENT.md.

## FX3D (v2) — 17 Dec 2026
**Built**
- `src/components/home/ArchPassage.tsx` — pinned scroll section (props `beats`, `fallbackImage`, `id?`, `tag?`,
  `heading?`, `className?`). Styles `src/components/home/arch/ArchPassage.module.css`; beat timing
  `src/components/home/arch/beats.ts`; R3F scene `src/components/home/arch/ArchScene.tsx` (dynamic import only);
  procedural textures + shaders `src/components/home/arch/materials.ts` (arch-rim SDF glow, floor light pool,
  light cone, arched mirror, plaster, haze). Reuses `three/scenes/lib/DustMotes`.
- `src/components/fx/FluidInk.tsx` + `FluidInk.module.css` + `src/components/fx/fluid/engine.ts` (Pavel
  Dobryakov's WebGL fluid, MIT notice kept; TS/WebGL2 port, config exactly per skill item 5).
- `src/components/three/gates.ts` — `passesEffectGates`, `canRunHeavyEffect`, `FrameBudget` (20 ms / 2 s).
- `tests/unit/fx3d.test.ts` — beat crossfade, frame budget, ink palette (vitest 116/116).
- Usage: docs/V2-PRIMITIVES.md → "FX3D".

**Checks**: `npx tsc --noEmit` clean, eslint clean on FX3D files, `npx vitest run` 116/116. Screenshots
(SwiftShader, `__VALENTINO_3D__="force"`) at progress 0 / 0.5 / 1, 1440×900 and 390×844, plus fluid, no-3D
fallback and reduced motion: `/mnt/user-data/outputs/fx3d/` (copy in `/tmp/fxshots/final/`). Temporary lab
route removed.

**Open**
- Old v1 scenes (`HeroMirror*`, `ArchesScene`, `BoomboxObject`, `scenes/*Canvas.tsx`, `three/index.ts`) are NOT
  deleted: still imported by `src/app/[locale]/page.tsx` (HOME) and `src/components/site/Lazy3D.tsx`. Delete
  them (keep `capability.ts`, `gates.ts`, `scenes/lib/DustMotes.tsx`) once those imports are gone.
- Real devices not tested (no GPU here); the frame-budget downgrade is unit-tested only. In this 2-core
  sandbox both effects fall back unless forced.
- Fluid hue band 0.04–0.11 (per skill) reads slightly olive in thin ink tails under the scrim; narrowing to
  ~0.04–0.09 would remove it if the client notices.
- R3F still prints the `THREE.Clock` deprecation warning (library internals).

## BOOKING agent (v2) — demo mode + restyle — 17 Dec 2026
Details: **docs/BOOKING.md §6a** (demo mode). Screenshots: `/home/claude/valentino-shots/v2-booking/` (every booking step + manage at 390/1440 in HU; admin login, day, week, drawer, services, customers, closures, audit at 390/1440).

**Demo mode (works on Vercel with zero env vars)**
- `src/lib/db/config.ts` (new, pure): `resolveDbConfig()` — URL → Postgres; `BOOKING_DB=none|demo|pglite`; production/Vercel without URL → **demo** (was "none"); dev → PGlite on disk; tests → in-memory. `isDemoConfig()`; `isDemoMode()` re-exported from `@/lib/db`.
- `src/lib/db/core.ts`: demo = in-memory PGlite → migrate → catalog seed → `seedDemo()` once per process (memoised `getDb()` promise). PGlite is a normal dynamic import now; `@electric-sql/pglite` moved to `dependencies`; `next.config.ts` adds `serverExternalPackages` + `outputFileTracingIncludes` (wasm, data, btree_gist) — verified in the `.nft.json` traces.
- `src/lib/db/demo-seed.ts` (new): deterministic demo data (≈25–34 appointments −2…+10 days, all statuses, 20 "Demo – …" customers, holidays + special hours, time off, users, audit trail). Demo owner **demo@example.com / valentino-demo** (precomputed bcrypt).
- Fixed demo-only fallbacks: session key (`src/lib/auth/session.ts`), manage-token secret (`src/lib/booking/security.ts`) — named `valentino-demo-mode-not-for-production:*`, one-line warning, never used when a DB URL is set. Cron (`src/app/api/cron/reminders/route.ts`) no-ops in demo; `/admin/setup` closed in demo; e-mails never sent in demo (`src/lib/email/send.ts` logs only).
- Admin: `/admin/login` demo access panel + one-click `enterDemoAction` (`src/app/admin/actions.ts`, refused outside demo; self-heals the demo owner). Logout now revokes server-side (session_version bump) except for the shared demo owner.
- UI labels: `src/components/booking/DemoNotice.tsx` (booking, success, manage pages), `AdminDemoRibbon` in `src/components/admin/AdminShell.tsx`; success screen in demo says no real appointment / no e-mail. Keys `booking.demo.*`, `admin.demo.*` in HU/SR/EN.
- Verified: `next build` with no env vars (main tree, `.next-booking-prod`), then `NODE_ENV=production next start` with no DATABASE_URL/PGLITE_DIR → real bookings, admin, e2e below.

**Restyle**
- Booking (`src/components/booking/booking.css` rewritten, BookingFlow/Outcome/ManageBooking/manage page markup): cream world, `data-header="cream"`, no extra top band, mono step counter (phones) + numbered steps with ember active step, ink sticky summary card, rectangular `bk-btn` buttons with 3px arrow nudge, mono prices/durations/times, ink/cream department cards with mono salon photos (no people), calm alerts. Self-contained (token names with fallbacks), no 3D/Lenis/loader.
- Admin (`src/components/admin/admin.css` re-tokened): ink bar with ember underline nav, cream page, paper cards, mono labels/times, v2 status colours (no yellow/green), new auth page; admin layout now Onest + JetBrains Mono (Cormorant removed). Calendar blocks show time · name on one line, services in the admin language (was always HU). Owner's "reset password" + "new user password" fields are `type=password`.

**Checks**: `npx tsc --noEmit` clean · `npx vitest run` 116/116 (new `tests/unit/booking/demo-mode.test.ts`) · Playwright against the production build in demo mode (`E2E_DEMO=1`, `PW_CHROMIUM_PATH=…/chrome-headless-shell`): booking 14/14 + admin 16/16 on desktop-1440, 30/30 on phone-390 (the not-connected test is skipped without `NODB_BASE_URL`) · axe 0 violations on booking + admin pages at 390/1440.

**Test changes**: `playwright.config.ts` accepts `PW_CHROMIUM_PATH`; e2e selectors `.bk-btn--primary`; admin spec supports demo (`E2E_DEMO=1`: demo owner, cron 200 no-op, demo panel test, deletes its own time-off entry); logout test now checks the old cookie is revoked.

**Open**
- Per-instance demo data (documented): bookings made on one serverless instance are not visible on another; data resets when an instance is recycled.
- `scripts/db-migrate.ts` refuses demo/none (nothing persistent to migrate).
- Lead: `next dev` added `.next-booking/...` to tsconfig `include` (leave/clean as you prefer). Build dir `.next-booking-prod` can be deleted.

## HOME (v2) — 17 Dec 2026
Built the v2 home page per the contract plan (dark, cinematic). Sections: 01 liquid hero (people-thumbs-up mono LCP,
VALENTINO wordmark, LiveStatus + 4.9/57 glass card, Book + Call) · 02 FX3D `ArchPassage` (3 beats: front room/men →
beam → back room/women; fallback photo people-under-arch-wide-mono 1538px) · 03 Men (ink) / Women (cream) cards with
ArchFrame photos, colour on hover · 04 cream services slab: 4 bookable rows per department from `getCatalog()`
(consultation-only services skipped), deep links `/book?dept&service`, sample badges + sample-price note · 05 pinned
horizontal photo strip (GSAP ScrollTrigger ≥1024px; native swipe + centre photo in colour on touch; static under
reduced motion) · 06 verified numbers 4.9/5, 57, 6/7, 2 (count-up plays once on enter — not scrubbed, so a stopped
scroll never shows a wrong rating; server HTML = final values) · 07 visit: address, live status, hours table with
today highlighted (salon.ts via hours.ts helpers), Call + Route, own click-to-load dark map (MapBlock not used — its
SVG still has v1 yellow/green fills) · 08 CTA over FX3D `FluidInk`.
Files: `src/app/[locale]/page.tsx`, `src/components/site/home/{Hero,Departments,ServicesPreview,InsideSalon,
HorizontalStrip,Numbers,CountUp,Visit,HomeHours,HomeMap,FinalCta}.tsx`, `home.module.css`, `format.ts` (sr-Latn dates).
Copy: `messages/*/site.json` → `home` rewritten (HU/SR-Latin/EN); kept `home.gallery.cta`, `home.location.label`,
`home.cta.title/body` because DepartmentPage/blocks.tsx use them.
Checks: tsc clean, vitest 120/120, axe 0 violations (main; HU/SR 1440, EN 390, HU 390 reduced motion), no horizontal
overflow at 375/390/768/1440/1920. page.tsx no longer imports the v1 HeroMirror / Lazy3D / HeroMirrorFallback /
blocks (CtaBand, LocationBlock, ServiceRow) — v1 scenes can be deleted if nothing else uses them.
Open: hero photo is low-res amateur material (best available); a pro shoot would lift the page most. Rating 4.9/57 is
the salon.ts snapshot (as of Dec 2026, shown in the card) — re-check before launch.

## v2 PAGES — 17 Dec 2026
Inner pages rebuilt to the v2 system (shared layer: `src/components/site/pages/pages.css`, prefix `pg-`).

**Pages**: Men (dark) / Women (cream): LiquidReveal arch hero (`barber-in-the-room` / `arch-and-beam-tall`, colour = green
room behind the arch), mono fact strip from the catalog (count, chair-time range, lowest "from" price), menu by category
(sticky category head, rows: no · name · line · duration · price · stretched Book arrow → `/book?dept=…&service=…`,
consultation rows show badge + call link), three numbered visit steps, mono photo row (colour on hover), booking CTA card
(dept prefilled, LiveStatus, link to the other department). Services: dark intro + cream panel in a dark frame, sticky
Radix Tabs Men/Women switch (sliding pill, `#men|#women|#<categoryId>` deep links) + category chips; both panels SSR.
Team: dark notice "introduced soon", Book/Men/Women, `noindex` (no people). Gallery: dark CSS-columns masonry of mono
photos, colour on hover/focus/tap, Radix viewer (arrows, Escape, swipe, focus return, Lenis stopped, counter
aria-live). About: dark → cream four chapters (square + three official square names, building, two rooms, regulars with
the dated Google rating) with sticky chapter index. Contact: address headline, LiveStatus, Call + Route, hours card
(today highlighted), phone/address/booking strip, click-to-load map (drawn SVG, nothing from Google before the click).
Legal: cream typography, mono labels, sticky numbered TOC, 42rem measure. 404 (locale + root): dark, ghost wordmark,
links to HU/SR/EN.

**Files**: `src/app/[locale]/(site)/{about,contact,gallery,services,team}/page.tsx`, `src/app/[locale]/not-found.tsx`,
`src/app/not-found.tsx`, `src/app/[locale]/(legal)/_components/{LegalPage.tsx,legal.module.css}`,
`src/components/site/{DepartmentPage,ServicesTabs,GalleryGrid,MapBlock,OpenHours}.tsx`,
`src/components/site/pages/{pages.css,MenuRow.tsx,PageIntro.tsx,Ornaments.tsx}`, `messages/*/site.json` (dept,
servicesPage, teamPage, galleryPage, aboutPage, contactPage, notFound rewritten; unused `status`, old contactInfo keys,
bookWith/portraitSoon/teamPage.services removed). Deleted (no importers): `site/blocks.tsx`, `site/ServiceRow.tsx`,
`site/Lazy3D.tsx`, `OpenStatus`.

**Verified**: tsc clean; vitest 120/120; Playwright 1440 + 390 on every page in HU, SR/EN spot checks (men, women, services,
about, contact, team, gallery, cookies): 0 horizontal overflow, 0 console errors, 0 Google requests; axe (wcag2a/aa/21/22)
0 violations on all PAGES routes at 1440 and the checked ones at 390; viewer keyboard + focus return and services tab
arrows tested; reduced motion → all content visible. Screenshots: `/tmp/pg/*.png`.

**Open / requests**
- Lead/SEO: `/team` is still in `SITEMAP_PAGES` (`src/lib/seo/site.ts`) — remove it now that the page is noindex.
- FOUNDATION: 404 responses log "Encountered a script tag while rendering React component" (the layout's inline intro
  script inside the not-found render); harmless but noisy.
- Photos: back-room originals are tiny (green-room 372 px, hood-dryer 249 px); a real shoot would let the women's page and
  gallery grow. Consent for every person shown is still to be confirmed (docs/IMAGES.md).
- About "regulars" relies on the project-supplied note of a long-time reviewer (PLAN.md); confirm the review before launch.

### BOOKING follow-up — demo journal (cross-instance), 17 Dec 2026
- New `src/lib/db/demo-journal.ts` (pure: encode/decode signed cookie, snapshot, idempotent replay) and `src/lib/db/demo-journal-server.ts` (server-only: `getDbForRequest()`, `syncDemoJournal()`, `journalAppointment()`, `journalByToken()`). Demo mode only; no-op with DATABASE_URL.
- Hooked into: `src/lib/booking/actions.ts` (create/cancel/reschedule), availability + ics routes, manage page, `getCurrentUser()` (`src/lib/auth/index.ts`, so every admin page/action replays first), admin actions setStatus / reschedule / manual booking (`src/app/admin/actions.ts`). Docs: BOOKING.md §6a.
- Tests: `tests/unit/booking/demo-journal.test.ts` (A→fresh B with same id/token, idempotent replay, status update, seeded rows, conflict skip, tamper + size cap); e2e `demo mode: a booking made on one instance is visible on a fresh instance` (needs `E2E_DEMO=1 DEMO_B_URL=<second server>`; checks manage page, .ics and admin day view on the second server, and that the second server does not know the booking without the cookie). The team deep-link part of the old deep-link test now uses `/en/book?staff=…` directly (v2 team page has no Book links).
- Results: vitest 120/120; tsc clean; production build with no env; e2e demo mode booking 30/30 (desktop-1440 + phone-390, incl. 2× fresh-instance), admin 16/16 desktop-1440 and 16/16 phone-390.
