# QA-B — booking + admin: functional, security and language QA (17 Dec 2026)

## Method
- Production build (`NEXT_DIST_DIR=.next-qa-b next build`) served with `next start` on :3202 with embedded PGlite
  (`BOOKING_DB=pglite PGLITE_DIR=… AUTH_SECRET=<48 chars> ADMIN_SETUP_TOKEN=qa-setup-token CRON_SECRET=qa-cron`), plus a second
  server on :3203 with `BOOKING_DB=none` for the not-connected mode.
- Durable Playwright specs, runnable against any `BASE_URL`: `tests/e2e/booking.spec.ts` (15 tests), `tests/e2e/admin.spec.ts`
  (15 serial tests), shared `tests/e2e/helpers.ts`. Run on phone-390, phone-320, tablet-768, desktop-1440.
- Code review of every admin Server Action, route handler, auth/session, token, rate-limit and SQL path.
- Native-editor read of `messages/{hu,sr,en}/booking.json` and `admin.json`; all 12 e-mails rendered (4 kinds × 3 languages).
- `npx vitest run` (95/95) and `npx tsc --noEmit` (clean) after the fixes.

### How to run the E2E specs
```bash
# server (example): NEXT_DIST_DIR=.next-x npx next build && BOOKING_DB=pglite PGLITE_DIR=/tmp/pg AUTH_SECRET=… \
#   ADMIN_SETUP_TOKEN=qa-setup-token CRON_SECRET=… NEXT_DIST_DIR=.next-x npx next start -p 3202
# optional second server for the not-connected test: BOOKING_DB=none … npx next start -p 3203
BASE_URL=http://localhost:3202 NODB_BASE_URL=http://localhost:3203 ADMIN_SETUP_TOKEN=qa-setup-token \
  npx playwright test tests/e2e/booking.spec.ts tests/e2e/admin.spec.ts --workers=1 \
  --project=phone-390 --project=phone-320 --project=tablet-768 --project=desktop-1440
```
Notes: each test sets a random `x-forwarded-for` and a unique phone so rate limits do not interfere; slots are random.
The admin spec creates the owner through `/admin/setup` on a fresh DB (or uses `ADMIN_EMAIL`/`ADMIN_PASSWORD`), creates its own
reception/stylist users per run, and caches the owner session in the OS temp dir (the owner login limit is 8 per 15 min).
In this sandbox Playwright 1.66 wants Chromium build 1259 but `/opt/pw-browsers` has 1243: point `PLAYWRIGHT_BROWSERS_PATH` at a
folder with `chromium_headless_shell-1259 -> /opt/pw-browsers/chromium_headless_shell-1243` (and the same for `chromium-`).

## Test matrix (final run: booking 60/60, admin 60/60 across the 4 projects)
| Area | Check | Result |
|---|---|---|
| Booking HU/SR/EN | men, single service, chosen barber → success only after the server stored it → manage page shows it | pass |
| | .ics: valid VCALENDAR/VEVENT, CRLF, DTSTART/DTEND = Europe/Belgrade wall time in UTC, updated after reschedule | pass |
| | manage → reschedule → cancel (dialog), status persists after reload, buttons gone | pass |
| Women multi-service | totals update live (60 → 90 perc, 2500 → 4000 RSD-től); non-combinable replaces; first available | pass (after fix 2) |
| Consultation-only | not a button, tel link; deep link ignored; API `unavailable_selection` | pass (after fix 3) |
| Deep links from site | real buttons on /hu/ferfi-fodraszat, /sr/zenski-salon, /en/team (stylist stays preselected) | pass (after fix 2) |
| History / refresh | back/forward between steps; refresh keeps step + date/time; details intentionally memory-only | pass |
| Calendar | arrow keys / Enter, slot list changes with the day | pass |
| Validation ×3 languages | empty name, 1-letter name, letters, short/long numbers, bad e-mail; accepts +381 64…, 064…, +36 30…, 06 30…, 00381… | pass |
| Concurrency | two browsers submit the same slot → exactly one success, other gets "just taken" + alternatives, alternative books | pass |
| Double submit | double click → one booking; server-side parallel duplicate key → same booking | pass (after fix 1) |
| No DB | flow ends with "Online booking is being connected" + tel:+38124554992, never success (HU/SR/EN) | pass |
| Public data | availability JSON has only dates/times | pass |
| Admin auth | /admin → login; setup wrong token refused, right token once, then closed; wrong/right password; per-e-mail rate limit | pass |
| | cookie `vlt_admin` httpOnly, SameSite=Lax (Secure in production); tampered cookie → login; password change signs out other sessions; logout | pass |
| Calendar | online booking in day/week/month; arrived → completed persists; no-show and cancel free the slot | pass |
| Manual booking | phone booking saved; same chair/time → conflict message; customer + history | pass |
| Services | create in 3 languages → public booking shows it in each language; price/duration change; deactivate → gone | pass |
| Staff / closures | time off blocks the day; Saturday off then on; special hours (10–12) and closed day; delete restores | pass |
| CSV | formula injection escaped (`'=HYPERLINK…`), text/csv, no-store | pass |
| Audit | export, appointment.create/status, service.update, auth.login, user.create present | pass |
| Roles | stylist/reception: menu hidden, pages redirect `denied=1`; recorded owner `saveService` Server Action replayed with their cookies → `forbidden`, without cookies → `unauthenticated`; export 403 stylist / 200 reception | pass |
| Cancellation window | booking moved by staff to ~3 h ahead → manage page: "too late" + phone, no cancel/reschedule | pass |
| Admin language | HU → SR → EN → HU, `<html lang>` follows | pass |
| Cron | no / wrong bearer → 401; right bearer → OK | pass |
| E-mails | 4 kinds × HU/SR/EN render, `lang` set, values escaped | pass |

## Issues found
### Fixed
| # | Severity | Issue | Fix (file) |
|---|---|---|---|
| 1 | High | Double tap race: two parallel requests with the same idempotency key → the second got "slot just taken" although its booking existed (the client could show an error after a successful booking) | re-check the key before answering `slot_taken` (`src/lib/booking/service.ts`) + unit test (`tests/unit/booking/booking-db.test.ts`) |
| 2 | High | Deep links without `step` (site "Book" on department pages, team "Book with …"): the first service tap jumped to the next step, so services could not be combined | pin `step=services` when toggling (`src/components/booking/BookingFlow.tsx`) |
| 3 | Medium | Deep link to a consultation-only/inactive service listed it in the summary | ignore non-bookable services from the URL (`BookingFlow.tsx`) |
| 4 | Medium | Success title greeted the first word of the name, i.e. the surname in Hungarian ("Hamarosan találkozunk, Kovács!") | full name (`src/components/booking/Outcome.tsx`) |
| 5 | Medium | "Go to sign in" button on /admin/setup: green text on espresso, unreadable | `.adm-auth-card a:not(.adm-btn)` (`src/components/admin/admin.css`) |
| 6 | Low | Service/staff Server Actions trusted text lengths and shapes from the client | server caps: names ≤120, descriptions ≤400, bio ≤1000, department enum, arrays, integer sort (`src/lib/booking/admin.ts`) |
| 7 | Low | Copy: HU `details.email`, `email.cancellation.subject` ("A(z) 2026. … napi"), SR em dashes, SR `manage.tooLate` word order, SR cancellation subject, EN em dashes, EN "1 hours" risk (ICU plurals in `review.policy`, `manage.tooLate`, `email.manageHint`); admin HU "Naplózás" → "Eseménynapló", "E-mail-cím"; SR consent label without slash form, `staff.active`; EN `invalid_hours` said "opening hours" for staff hours; e-mail sign-off dash | `messages/*/booking.json`, `messages/*/admin.json`, `src/lib/email/templates.ts` |

### Open
| Severity | Issue | Owner / suggestion |
|---|---|---|
| Medium | No security headers. Add in `next.config.ts` `headers()`: for `/:path*` `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN` (or CSP `frame-ancestors 'self'`); for `/admin/:path*` and `/api/admin/:path*` also `X-Robots-Tag: noindex, nofollow` and `X-Frame-Options: DENY`. (SameSite=Lax already keeps the session out of cross-site frames.) | Lead |
| Low | IP rate limits read `x-forwarded-for`; Next keeps a client-supplied value, so they are spoofable when self-hosted without a proxy that overwrites it (Vercel overwrites it). Per-phone / per-e-mail limits still apply. | document / accept |
| Low | Logout only deletes the cookie; a stolen 7-day JWT stays valid until a password change or role change bumps `session_version`. Option: "sign out everywhere" button. | Booking |
| Low | Per-e-mail login limit (8/15 min) counts successes and can be used to lock the owner out for 15 min. | accept |
| Low | Without `NEXT_PUBLIC_SITE_URL`, e-mail/.ics links use the request Host header. Set it in production. | Lead (env) |
| Low | .ics for a cancelled booking uses `METHOD:CANCEL` without ORGANIZER; some clients ignore it. | Booking |
| Low | Two simultaneous `/admin/setup` posts with the valid token could create two owners (needs the token). | accept |
| Low | Owner's "set new password" field for other users is `type=text`. | Booking |
| Info | Hungarian prices show "2500 RSD" (CLDR: no grouping for 4 digits); CONTENT.md examples say "2 500". Site and booking are consistent; decide in CONTENT. | Content |
| Info (site) | In full-page screenshots at 320 px the skip link "Ugrás a tartalomra" appears next to the sticky header after the success screen; please check it is only visible on focus. | SITE / QA-A |

## Security review notes
- Every admin Server Action goes through `run(cap, …)` → `assertUser` (verified JWT + live DB row + `session_version`) and the
  use-case re-checks the capability/staff ownership (`canActForStaff`, `can`). Pages use `requireUser(cap)`. Export route:
  `assertUser("export")`. Verified by replaying a captured owner action with stylist, reception and no cookies.
- CSRF: Server Actions are POST with Next's Origin/Host check; cookie SameSite=Lax; no GET mutations. Cron: constant-time Bearer compare.
- Session cookie: httpOnly, SameSite=Lax, Secure when `NODE_ENV=production`, HS256 with `AUTH_SECRET` (≥32 chars required in prod).
- Passwords: bcrypt cost 12, min 10 chars, dummy compare for unknown e-mails. Setup token: `timingSafeEqual`, page closes once an owner exists.
- Manage tokens: HMAC-SHA256(secret, id), only sha256 stored, format-checked, looked up by hash; manage page noindex + no-referrer; .ics no-store.
- Public responses: availability returns only dates/times; the manage page only the holder's own booking (name, services, time).
- SQL: every query is the `sql` tagged template (bind parameters); `raw()` is not used outside the builder.
- Input validation: zod for public bookings (lengths, phone → E.164, e-mail), honeypot, admin checks (+ new caps, fix 6).
- Rate limits (DB-backed): bookings, manage, availability, login, setup. Admin layout: `robots noindex`.
- CSV: formula-injection guard on `= + - @ \t \r` (phones appear as `'+381…`, as intended by the guard).
