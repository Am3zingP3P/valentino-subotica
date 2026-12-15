# Valentino — approved plan (Phase A summary, approved 15 Dec 2026)

Full proposal: the "Valentino Subotica — Phase A proposal" doc. Master brief: `docs/BRIEF.md`.
Visual references (study, never copy): `docs/references/ref-1..7.png` (ref 1–4 = "SCISSOR" salon mockups — NEVER copy that brand, logo, wording or layout pixel-for-pixel; ref 5 & 7 = oversized wordmark tattoo sites; ref 6 = "Boltwick" booking SaaS — only its plain-language booking benefits).

## Positioning
"The salon on the square": quiet, warm, editorial. One Valentino brand with two clearly signposted departments — **Men's barbering** and **Women's salon** — equal weight. Long-established salon on Trg Jakaba i Komora, central Subotica; 4.9 on Google from 57 reviews; one reviewer has come for 40 years (founding year unknown — never state one).

## Visual direction — UPDATED 15 Dec after real salon photos arrived
Real photos (`assets/salon-originals/`) show Valentino's true identity, which overrides the provisional "ivory quiet luxury" palette:
- Saturated **saffron / ochre yellow walls** in the front room; a **lime-green back room** (with a hood dryer → women's salon) seen through a **vaulted arch**; dark wood ceiling beam.
- **Gilded, ornate mirrors with etched glass**, vintage **tulip-glass wall sconces**, a **vintage cassette boombox** on a wooden shelf, wall clock, classic **black studded barber chairs** on chrome bases, wooden cabinets, striped tile backsplash, warm beige floor tiles, wooden waiting chairs with floral upholstery.
- Mood of the photos: candid, joyful, family-run neighbourhood salon, staff and regulars laughing together over coffee. Decades of loyalty.

**Direction: "Under the arch on Jakab and Komor Square"** — warm heritage editorial. Premium craft (type, layout, motion) wrapped around an authentic, characterful, friendly salon. Not cold luxury, not a hipster barber template, not black-and-gold.
- Palette (tokens in `src/styles/tokens.css`, site agent may refine values but keep the roles):
  - Saffron `#E0A526` (the wall colour; large colour fields, hero/section backgrounds) and Ochre `#C9861A` (deeper tone, hover/emphasis on light)
  - Butter `#F6E7BF` (light warm background) and Ivory `#FAF5EA` (base background)
  - Salon green `#3E5A2B` (deepened from the lime room: women's accent, links/active on light, good contrast) and Lime `#A6C43B` (tiny accents only, never text)
  - Gilt `#B89456` (mirror frames: hairlines, ornaments, numbered labels)
  - Espresso `#2A211C` / Walnut `#5B4636` (wood, chairs; dark sections, men's pages) and Charcoal `#1C1B1A` (text)
- Men's pages lean espresso + saffron (chairs, wood, boombox); women's pages lean ivory/butter + salon green (the green room, the dryer). Same grid, type and components.
- Type: Cormorant Garamond (display serif, large editorial titles; italics for warmth) + Onest (UI/body/prices). Self-hosted via @fontsource.
- Signature motifs taken FROM THE REAL ROOM: the vaulted arch (frames for photos, section transitions, the department split), gilded mirror frames (thin double gilt borders around images), the boombox/radio as a playful "since the cassette days" heritage note, warm lamp glow. Oversized editorial wordmark moment (ref 5/7) once per page at most.
- Photography: use the real photos, but treat them: consistent warm grade, slight grain, art-directed crops (interior details: arch, mirror + sconce, boombox shelf, studded chair, hood dryer), mostly in arch or gilt-framed shapes because the files are low-resolution phone shots (720–2048 px). Never upscale beyond ~1.25×. Crop out the "Samsung Quad Camera / Galaxy A52" watermark. People photos: usable in the preview as candid "the people" moments; DO NOT name anyone; mark every people photo in `docs/IMAGES.md` as "publication consent to confirm". The photo with children was deliberately NOT supplied to the project — never add children's photos.
- No stock photos, no AI images presented as the salon, team or work. Decorative abstract art (arches, light, grain, ornament lines) is allowed.

## Sitemap (localized slugs in `src/i18n/routing.ts`)
Home · Men's barbering · Women's salon · Services · Team · Gallery · About · Contact · Book (+ Manage booking) · Privacy · Cookies · Booking terms · `/admin` (staff only, not indexed).

### Homepage, top to bottom
1. Header: wordmark, Men's, Women's, Services, Team, Gallery, Contact, language selector (HU · SR · EN), Book (always visible).
2. Hero: one headline, "Book" + "Services", Google rating line (4.9 · 57 reviews, Google, as of Dec 2026).
3. Department split: two large panels Men's / Women's (desktop: hovered side widens; mobile: stacked cards). Plain links underneath.
4. Short introduction to the salon (only verified facts).
5. Popular services per department with prices and durations.
6. Team preview. 7. Gallery preview. 8. Testimonials + "Read reviews on Google". 9. Location: address, hours, directions (static map image/art, interactive map only on tap). 10. Final booking CTA; footer with legal links.

### Journeys
- Men: lands on men's page → services/prices/durations → "Book" on a service opens booking with Men's + that service preselected → barber or "first available" → time → name + phone → confirmation.
- Women: gallery + stylist profiles matter more → "from" prices, what changes price, "consultation first" services not bookable online → "Book with [name]" → combine services where allowed (total time/price update live) → time → optional note → confirmation.

## Booking flow (6 steps, a page not a modal; deep-linkable; back button works)
| Step | Content |
|---|---|
| 1 Department | Men's / Women's (skipped when preselected) |
| 2 Service | name, duration, price, short description; multi-select where `combinable` |
| 3 Stylist | specific or "first available"; only stylists who do ALL chosen services |
| 4 Date & time | calendar of free days, then slots; computed on the server in Europe/Belgrade |
| 5 Details | name, phone, optional email, optional note, marketing consent (separate, unticked); no account |
| 6 Confirmation | summary, price, cancellation rule; success ONLY after the server stored the booking; add-to-calendar (.ics); manage link |
Mobile: slim sticky "Book" bar on department/service pages, hides while scrolling down.

## Booking engine rules
- Postgres exclusion constraint on (staff_id, tstzrange(start,end)) for active appointments → no overlaps even under concurrency.
- Server revalidates availability at submit inside a transaction; browser availability is only a hint.
- Idempotency key per booking attempt (double tap → same booking).
- Store UTC timestamptz; schedules in Europe/Belgrade wall time; generate slots per local day (DST-safe: last Sunday of March/October).
- Rules: weekly hours per staff, breaks, days off/time off, salon holidays & special hours, per-service duration + buffer, minimum notice (default 2 h), horizon (default 60 days), slot step (default 15 min).
- Abuse: rate limit per IP and per phone, honeypot, phone validation (Serbian + international), no customer data in public endpoints.
- Cancel/reschedule via unguessable token link (default: free until 12 h before).
- Notifications: email via Resend when RESEND_API_KEY set; SMS/Viber later. Without email, the confirmation page + .ics still work.

## Admin (/admin, phone/tablet first)
Roles: **owner** (everything), **reception** (all calendars, create/move/cancel, arrived/completed/no-show), **stylist** (own calendar, own bookings, block own time, notes). Views: day (columns per stylist), week, month; quick manual booking; customers + history; services (CRUD, prices, durations, buffers, assignment); staff (profile, hours, days off); salon hours/holidays; CSV export; audit log. Admin UI in Hungarian and Serbian (default HU), English optional.

## Motion and 3D (UPDATED: owner wants Awwwards-level craft AND 3D in v1)
CSS + View Transitions first; Motion for React for UI/step transitions. No intro loader, no scroll-jacking, no smooth-scroll library. Respect prefers-reduced-motion. Masked reveals, text rises, considered parallax. Nothing blocks first render or the Book button.

3D (React Three Fiber + Drei, already installed) — signature pieces built procedurally from the REAL room (no downloaded models):
- **Hero: "The gilded mirror"** — an arch-topped, ornate gilded mirror frame (like the salon's) floating in warm lamp light; inside the mirror a graded real salon photo (texture) with subtle depth/parallax; dust motes in the light; reacts gently to pointer (desktop) and scroll; settles when idle. The static LCP image (same photo in a CSS arch/gilt frame) renders first; the canvas fades in after the page is interactive, only on capable devices (WebGL2, not reduced-motion, not Save-Data, deviceMemory ≥ 4 when available). Pauses off-screen. DPR capped (1.5 desktop, 1.25 mobile).
- **Department split: "Two arches"** — optional second scene or a CSS 3D/perspective treatment: two vaulted arches (saffron room / green room) that open on hover/tap.
- One more small 3D accent is allowed (e.g. the vintage boombox or a studded barber chair as a low-poly object in the About/Heritage section), lazy and cheap.
Budget: three.js chunk loads only after idle; total 3D JS ≤ ~250 KB gz; 60 fps target on mid laptop, ≥ 30 fps on mid Android; no layout shift.

## Quality bars
- Core Web Vitals (mobile p75): LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1. Marketing pages < 120 KB JS compressed.
- WCAG 2.2 AA: semantic HTML, one H1, visible focus, keyboard everything, labels, 44 px targets, contrast, reduced motion.
- Responsive: 320–360, 375–390, 400–430, 768, 1024, 1280, 1440, 1920+, portrait & landscape. No horizontal overflow.
- i18n: HU default and first; SR Latin; EN. Everything translated (incl. validation, errors, emails, metadata, alt text). Natural native copy, no machine-translation tone.
- SEO: per-locale metadata, canonical, hreflang (hu, sr-Latn, en, x-default), HairSalon JSON-LD from verified facts only, sitemap, robots. While `salon.sampleContent` is true the whole site must be `noindex`.
- Privacy: no non-essential cookies (so no consent banner needed); essential cookies only (locale, staff session). Data minimisation. Marketing consent separate.
