# Team contract — read fully before writing code

Several agents build this site in parallel in ONE working directory: `/home/claude/valentino`.
The lead (orchestrator) integrates, commits and deploys. Read `docs/PLAN.md` (approved plan) and
`docs/BRIEF.md` (master brief, sections 05–22 are the most relevant) before starting.

## 0. Non-negotiables (from the brief)
- No invented business facts, prices, staff, reviews, founding year, awards. Verified facts live ONLY in `src/content/salon.ts`.
- Services/staff are SAMPLE data (`src/content/catalog.seed.ts`, `isSample: true`) until the salon confirms. While `salon.sampleContent === true`: show the preview banner, label sample prices/staff, and set `robots: noindex` site-wide.
- No fake reviews. Rating line = `salon.rating` (4.9 · 57 · Google · as of 2026-12-15) with a link to `salon.googleMapsUrl`. Testimonials section must not contain invented quotes — show the rating + "Read reviews on Google" + "leave a review" until real, consented testimonials exist.
- No fake booking confirmations, no decorative buttons, no dead links, no console errors, no horizontal overflow, no placeholder lorem ipsum.
- All user-facing text in HU, SR (Latin) and EN, natural and native. HU is default and first. Never hard-code UI strings in components.
- Never copy the SCISSOR references (brand, wording, layout pixel-for-pixel).

## 1. This is Next.js 16.5 — read the bundled docs
APIs differ from older versions. Before using an API, check `node_modules/next/dist/docs/` (e.g. `app/getting-started/proxy.md`, `app/guides/internationalization.md`, `app/api-reference/file-conventions/*`). Notes:
- `middleware.ts` is now **`src/proxy.ts`** (already set up for next-intl).
- `params` / `searchParams` are Promises: `const { locale } = await params`.
- Cache Components is **OFF** (we removed `cacheComponents`). Use classic static rendering: `generateStaticParams`, `export const revalidate = …`, `export const dynamic = …` where needed.
- next-intl 4: in every server page/layout under `[locale]` call `setRequestLocale(locale)` before using translations. Use `getTranslations` (server) / `useTranslations` (client). Navigation: import `Link`, `usePathname`, `useRouter`, `getPathname` from `@/i18n/navigation` (typed localized pathnames — use internal keys like `/men`, `/book`). Locale config: `src/i18n/routing.ts`.

## 2. Ownership (do not edit files you do not own — ask in your final report instead)
| Owner | Owns |
|---|---|
| Lead | `package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.json`, `src/i18n/**`, `src/proxy.ts`, `src/app/layout.tsx`, `src/lib/types.ts`, `src/content/salon.ts`, `messages/*/common.json`, `docs/CONTRACT.md`, `docs/PLAN.md`, git |
| SITE agent | `src/app/[locale]/layout.tsx`, `src/app/[locale]/page.tsx`, `src/app/[locale]/(site)/**`, `src/app/[locale]/not-found.tsx`, `src/app/globals.css`, `src/styles/**`, `src/components/site/**`, `src/components/ui/**`, `public/images/**`, `public/brand/**`, `messages/*/site.json`, `docs/IMAGES.md`, `scripts/images/**` |
| 3D agent | `src/components/three/**`, `public/textures/**`, `scripts/three/**`, `docs/3D.md` |
| BOOKING agent | `src/app/[locale]/(booking)/**`, `src/app/admin/**`, `src/app/api/**`, `src/lib/booking/**`, `src/lib/db/**`, `src/lib/auth/**`, `src/lib/catalog.ts`, `src/lib/email/**`, `src/components/booking/**`, `src/components/admin/**`, `db/**`, `scripts/db-*.ts`, `messages/*/booking.json`, `messages/*/admin.json`, `tests/unit/booking/**`, `docs/BOOKING.md` |
| CONTENT/SEO agent | `src/app/[locale]/(legal)/**`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/manifest.ts`, `src/app/icon.*`, `src/app/apple-icon.*`, `src/app/[locale]/opengraph-image.tsx`, `src/lib/seo/**`, `src/content/catalog.seed.ts` (copy quality only — keep types/ids), `messages/*/legal.json`, `messages/*/seo.json`, `docs/SEO.md`, `docs/CONTENT.md` |
| RESEARCH agent | `docs/RESEARCH.md` only (no code) |
| CONTENT/SEO agent (added) | `public/icons/**`, `scripts/seo/**` |
Shared, append-only: `docs/HANDOFF.md` — each agent appends a short section when it finishes (what it built, routes, env vars, open issues, requests to other owners).

## 3. Interfaces between agents
- **Catalog**: `getCatalog()` in `src/lib/catalog.ts` (server only) returns `Catalog` (`src/lib/types.ts`). Site pages read services/staff ONLY through it. Booking agent implements DB-backed version with seed fallback; signature must not change.
- **Booking entry links**: the site links to booking with query params on the localized `/book` path: `?dept=men|women`, `&service=<serviceId>` (repeatable), `&staff=<staffId>`. Booking agent must honour them. Use `<Link href={{ pathname: "/book", query: { dept: "men", service: "men-fade" } }}>`.
- **Header/Footer** are site-owned and render on booking pages too (they live in `[locale]/layout.tsx`). Admin (`/admin`) has its own layout with its own `<html>`.
- **3D**: 3D agent exports from `src/components/three/index.ts`:
  - `HeroMirror` — client component: `<HeroMirror image={{ src, width, height, alt }} className? />`. It renders NOTHING itself until it decides to mount the canvas; the site renders the static fallback (`<HeroMirrorFallback …/>` exported too, or its own) underneath / instead. It handles: capability detection, lazy import of three, reduced motion, pausing off-screen, fade-in.
  - optional `ArchesScene`, `BoomboxObject` with the same pattern. Document props in `docs/3D.md`.
  - Site agent dynamically imports these (`next/dynamic`, `ssr: false`) so three.js never enters the initial bundle.
- **SEO helpers**: content agent exports `buildMetadata({ locale, page, title?, description? })` from `src/lib/seo/metadata.ts` (canonical, hreflang alternates using `getPathname`, OG, noindex while sample content) and `<JsonLd />` / `hairSalonJsonLd(locale)` from `src/lib/seo/jsonld.ts`. Site and booking pages call `buildMetadata` in `generateMetadata`. Until it exists, write `generateMetadata` that will be easy to switch (the lead will wire it if needed).
- **Messages**: namespaces = files `messages/<locale>/<ns>.json` (`common`, `site`, `booking`, `admin`, `legal`, `seo`). Keys in all 3 locales must match exactly (a test will diff them).

## 4. Data and environment
- Database: Postgres. Env `DATABASE_URL` or `POSTGRES_URL` (Supabase/Neon on Vercel). When neither is set: local dev/tests use PGlite (`@electric-sql/pglite`, has `btree_gist`); on Vercel without a DB the booking UI must show an honest "online booking is being connected — call 024 554 992" state at submit time (never a fake success).
- Other env (all optional): `AUTH_SECRET` (admin sessions), `ADMIN_SETUP_TOKEN` (first owner account creation), `RESEND_API_KEY`, `EMAIL_FROM`, `GOOGLE_PLACES_API_KEY`, `NEXT_PUBLIC_SITE_URL`. Document every env var you use in `docs/HANDOFF.md`.
- Time zone: `Europe/Belgrade` everywhere for display and schedules.

## 5. Working rules
- **Do not commit, push, or run git commands that change history.** The lead commits.
- **Do not run `npm install`.** Everything needed should already be installed (next-intl, motion, zod, postgres, jose, bcryptjs, date-fns + @date-fns/tz, radix dialog/tabs/popover/visually-hidden, clsx, three, @react-three/fiber, @react-three/drei, pglite, vitest, playwright, axe). If something essential is missing, write the request in `docs/HANDOFF.md` and work around it.
- Builds/dev servers: always use your own dist dir and port to avoid clashing:
  - SITE: `NEXT_DIST_DIR=.next-site npx next dev -p 3101`
  - 3D: `NEXT_DIST_DIR=.next-3d npx next dev -p 3102`
  - BOOKING: `NEXT_DIST_DIR=.next-booking npx next dev -p 3103`
  - CONTENT: `NEXT_DIST_DIR=.next-content npx next dev -p 3104`
  Prefer `npx tsc --noEmit` and `npx vitest run` for fast checks. The machine has only 2 CPUs and 7 GB RAM — keep at most one dev server running, stop it when done (kill your own PID only). Avoid full `next build` unless needed; if you build, use your dist dir.
- Visual checks: Playwright with the preinstalled Chromium (`/opt/pw-browsers`) or `google-chrome`. Screenshot your pages at 390×844 and 1440×900 at least. You can view PNGs with the Read tool.
- Network: only npm registry and GitHub are reachable from the shell. No Google Fonts, no image CDNs. Fonts come from @fontsource (already imported).
- Accessibility and performance are part of "done", not extras.
- When finished, append to `docs/HANDOFF.md` and end your final message with: files created, routes, how to verify, known gaps.

## 6. Facts (sources)
Address, phone, hours, rating, category: Google Maps listing (accessed 2026-12-15). Registered as a partnership-run hair shop "Valentino" (mojgrad.rs). No website, no confirmed social accounts. Real photos supplied by the owner's side on 2026-12-15 (`assets/salon-originals/`); people in them are NOT to be named, and publication consent is still to be confirmed.
