# Booking system — architecture, operations, security

Custom booking engine for Valentino (Next.js 16 App Router + Postgres). The salon owns all data; there are no
per-booking fees. Everything below lives in paths owned by the BOOKING agent (see `docs/CONTRACT.md` §2).

## 1. Overview

```
Browser ─ /[locale]/book ───────── BookingFlow (client, 6 steps, state in the URL)
        │   GET /api/booking/availability  → free start times only (hint)
        │   Server Action createBookingAction → createBooking() ─┐
        ─ /[locale]/book/manage/[token] ─ ManageBooking           │  transaction:
            cancel / reschedule Server Actions, GET /api/booking/ics/[token]
                                                                  │   advisory lock (staff)
Staff ─ /admin (own root layout, noindex) ─ Server Actions ───────┤   re-check exact slot
                                                                  │   INSERT / UPDATE
Vercel Cron ─ GET /api/cron/reminders (CRON_SECRET) ──────────────┘   EXCLUDE constraint = final guard
                                         Postgres (postgres.js)  |  PGlite locally / in tests
```

| Layer | Files |
|---|---|
| DB driver + `sql` builder | `src/lib/db/sql.ts` (tagged template → bind params), `src/lib/db/core.ts` (postgres.js / PGlite adapters, migrations, seed), `src/lib/db/index.ts` (`getDb()` singleton, server-only) |
| Migrations | `db/migrations/*.sql` (source of truth) → embedded in `src/lib/db/migrations.ts` by `npx tsx scripts/db-sync-migrations.ts` (a unit test fails if they drift) |
| Pure engine | `src/lib/booking/time.ts` (wall time ↔ UTC), `availability.ts`, `selection.ts`, `phone.ts`, `config.ts` |
| Use-cases | `src/lib/booking/service.ts` (create / cancel / reschedule / availability), `admin.ts` (staff use-cases), `reminders.ts`, `security.ts` (tokens, rate limits, audit), `data.ts` (loaders) |
| Catalog API for the site | `src/lib/catalog.ts` → `getCatalog()` (DB, falls back to the sample seed) |
| Public UI | `src/app/[locale]/(booking)/book/**`, `src/components/booking/**` |
| Admin | `src/app/admin/**`, `src/components/admin/**`, `src/lib/auth/**` |
| E-mail | `src/lib/email/send.ts` (Resend REST), `templates.ts`, `booking.ts` |
| Copy | `messages/{hu,sr,en}/booking.json`, `messages/{hu,sr,en}/admin.json` |

## 2. Data model (Postgres)

| Table | Purpose |
|---|---|
| `departments`, `service_categories`, `services` | Catalog. Names/descriptions are `jsonb` `{hu,sr,en}`. Service: `duration_min`, `buffer_min` (cleanup after, hidden from clients), `price_rsd` (null = on consultation), `price_from`, `requires_consultation` (never bookable online), `combinable`, `active`, `is_sample`, `sort`. |
| `staff`, `staff_services` | Team + which services each person performs. `bookable_online` lets a person exist on the site without online booking. |
| `working_hours` | One interval per staff member and ISO weekday, `'HH:mm'` Europe/Belgrade wall time, `breaks jsonb [{start,end}]`. |
| `time_off` | Per-staff blocked periods (`timestamptz` range). |
| `salon_closures` | Salon-wide: closed day or special hours for one local date (override weekly hours). |
| `customers` | Name, phone (E.164, unique), optional e-mail, locale, `marketing_consent` + timestamp, internal notes. |
| `appointments` | `staff_id`, `customer_id`, `starts_at`, `ends_at` (chair time), `blocked_until` (= end + buffer), `status` (`booked confirmed arrived completed cancelled no_show`), `source` (`online`/`admin`), `any_staff`, `locale`, snapshot of the client name/e-mail/note, `internal_note`, price snapshot, `manage_token_hash` (sha-256 only), `idempotency_key` (unique), reminder/cancel timestamps. |
| `appointment_services` | Snapshot of every booked service (name/price/duration at booking time). |
| `staff_users` | Admin accounts: e-mail, bcrypt hash, role `owner/reception/stylist`, optional `staff_id`, `session_version`. |
| `audit_log` | Every mutation (actor, action, entity, JSON data, IP). |
| `rate_limits` | Fixed-window counters (works on serverless). |
| `app_settings` | Auto-generated server secret for manage tokens. |
| `schema_migrations` | Applied migration versions. |

**No double booking — enforced by the database:**

```sql
constraint appointments_no_overlap exclude using gist (
  staff_id with =, tstzrange(starts_at, blocked_until, '[)') with &&
) where (status in ('booked','confirmed','arrived','completed'))
```
(`create extension btree_gist` is in the first migration.) Cancelled and no-show rows do not block.

## 3. Booking rules

`src/lib/booking/config.ts` (env-overridable): min notice **2 h** (`BOOKING_MIN_NOTICE_MIN`), horizon **60 days**
(`BOOKING_HORIZON_DAYS`), slot grid **15 min** (`BOOKING_SLOT_STEP_MIN`), online cancel/reschedule until **12 h**
before (`BOOKING_CANCEL_WINDOW_HOURS`), reminder **24 h** before (`REMINDER_HOURS_BEFORE`), max 4 services.

- A start time is free when it lies inside staff hours ∩ salon hours (closures/special hours override), the chair
  time does not touch a break or time off, it respects min notice + horizon, and `[start, end + buffer)` does not
  overlap another active appointment's `[start, blocked_until)`.
- Multi-service: only `combinable` services of one department; staff must perform **all** of them; duration = sum,
  buffer = the largest buffer.
- "First available": among free stylists the one with the fewest booked minutes that day (ties → display order).
  If that chair is taken in a race, the next free stylist is tried automatically.
- **DST**: slots are generated per local date in wall time and converted one by one (`@date-fns/tz`); days are
  stepped with calendar arithmetic. Non-existent wall times are skipped; ambiguous ones use the first occurrence.
  Tests cover the last Sundays of March and October.
- Reschedule keeps the services; same stylist unless the client chose "first available".
- Admin bookings/moves ignore notice/horizon/working hours (staff decide) but can never overlap (constraint).

## 4. Request flow & concurrency

`createBooking` (service.ts): zod validation (field error codes, phone → E.164) → honeypot → idempotent replay
by key (returns the same booking + token) → rate limits (10/h per IP, 6/day per phone) → availability hint →
per candidate stylist: `BEGIN; pg_advisory_xact_lock(hashtext('staff:'||id)); recompute the exact slot from fresh
rows; INSERT customer/appointment/services/audit; COMMIT`. `23P01` (exclusion) → next stylist or `slot_taken` with
the 6 nearest free alternatives. `23505` on the idempotency key → replay. The UI shows success **only** after this
returns `ok: true`.

Manage token = HMAC-SHA256(server secret, appointment id) (deterministic so a double-submit returns the same link);
only `sha256(token)` is stored. The secret is `BOOKING_TOKEN_SECRET` or a random value generated once in
`app_settings`.

## 5. Routes

| Route | What |
|---|---|
| `/{hu,sr,en}/{foglalas,zakazivanje,book}` | Booking flow. Deep links: `?dept=men|women`, `&service=<id>` (repeatable), `&staff=<id>|any`; step state: `&date=`, `&time=`, `&step=` |
| `/{locale}/{foglalas/kezeles,zakazivanje/upravljanje,book/manage}/[token]` | View / cancel / reschedule / .ics (noindex, no-referrer) |
| `GET /api/booking/availability?services=a,b&staff=any&from=&to=` | Free times per day (max 45 days), or `?token=` for reschedule. 120 req/min per IP |
| `GET /api/booking/ics/[token]` | Calendar file |
| `GET /api/cron/reminders` | Reminder e-mails, `Authorization: Bearer $CRON_SECRET` |
| `GET /api/admin/export?from=&to=` | CSV (owner, reception) |
| `/admin`, `/admin/login`, `/admin/setup`, `/admin/new`, `/admin/customers[/id]`, `/admin/services[/id\|new]`, `/admin/staff[/id\|new]`, `/admin/closures`, `/admin/users`, `/admin/audit`, `/admin/account` | Staff admin (HU default, SR, EN) |

## 6. Environment variables

| Var | Required | Notes |
|---|---|---|
| `DATABASE_URL` or `POSTGRES_URL` | for live booking | Supabase/Neon/any Postgres ≥ 13 with `btree_gist`. Supabase pooled URLs (`:6543`, `pooler.supabase.com`, `pgbouncer=true`) automatically get `prepare: false` + `max_pipeline: 1`. SSL `require` unless the URL sets `sslmode` or points to localhost. **Without it in production the site runs in demo mode** (§6a). |
| `AUTH_SECRET` | for admin in production | ≥ 32 chars (`openssl rand -base64 48`). Signs the `vlt_admin` session cookie. In development a DB-stored fallback is used. |
| `ADMIN_SETUP_TOKEN` | once | ≥ 12 chars; enables `/admin/setup` while no owner exists. Remove it afterwards. |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional | e.g. `Valentino <foglalas@your-domain>` (domain verified in Resend). Without the key e-mails are skipped (logged once); confirmation page + .ics still work. |
| `CRON_SECRET` | for reminders | Vercel Cron sends it as a Bearer token. |
| `NEXT_PUBLIC_SITE_URL` | recommended | Absolute links in e-mails/.ics (falls back to request host / `VERCEL_URL`). |
| `BOOKING_TOKEN_SECRET` | optional | Overrides the auto-generated manage-token secret (changing it invalidates existing links). |
| `BOOKING_DB` | optional | `demo` forces demo mode (in-memory, seeded), `pglite` forces embedded DB on disk (e.g. local `next start`), `none` forces the honest "booking not connected" mode ("please call", admin disabled). A database URL always wins over all three. |
| `PGLITE_DIR`, `DB_POOL_MAX` | optional | Local PGlite directory (default `./.pglite`); postgres.js pool size (default 5). |
| `BOOKING_MIN_NOTICE_MIN`, `BOOKING_HORIZON_DAYS`, `BOOKING_SLOT_STEP_MIN`, `BOOKING_CANCEL_WINDOW_HOURS`, `REMINDER_HOURS_BEFORE` | optional | Rule overrides. |

## 6a. Demo mode (until Supabase is connected)

`resolveDbConfig()` (`src/lib/db/config.ts`): URL → Postgres; `BOOKING_DB=none|demo|pglite` → that mode; otherwise
production/Vercel → **demo**, development → PGlite on disk, tests → in-memory PGlite.

- **Database:** PGlite (Postgres in WASM) **in memory** — Vercel's filesystem is read-only apart from `/tmp`. On
  the first request per server instance the memoised `getDb()` promise creates it, runs the normal migrations and
  the sample catalog seed, then `seedDemo()` (`src/lib/db/demo-seed.ts`). PGlite is a normal dependency, listed in
  `serverExternalPackages`, and its wasm/data/btree_gist files are added with `outputFileTracingIncludes`
  (`next.config.ts`). Cold start ≈ 1–2 s on the first request of an instance.
- **Demo data (deterministic):** seeded PRNG + ids derived from labels, relative to "today" in Europe/Belgrade:
  ~25–34 appointments from 2 days ago to +10 days across both departments and all four sample stylists (past =
  completed, one no-show, two cancellations, the current one "arrived", upcoming booked/confirmed; online and
  phone bookings), 20 customers named `Demo – …` with `@example.com` e-mails and `+381 60 000 0xxx` phones,
  public holidays within 45 days as closures + one special-hours day (Christmas Eve when near), one time-off
  entry, staff users (owner, reception, stylist) and an audit trail.
- **Admin access:** `/admin/login` shows a **Demo access** panel: one-click "Enter demo admin" (server action
  `enterDemoAction`, refused outside demo mode) plus the visible credentials **demo@example.com /
  valentino-demo**. `/admin/setup` is not needed (says so). Logging out the shared demo owner only removes the
  cookie (other viewers stay signed in); other accounts are revoked server-side as usual.
- **Secrets:** nothing needs to be set. In demo mode only, missing `AUTH_SECRET` / `BOOKING_TOKEN_SECRET` fall back
  to fixed, clearly-named constants (`valentino-demo-mode-not-for-production:*`, one-line warning in the log), so
  a session or manage link created on one instance verifies on another. These fallbacks are never used when a
  database URL is set (then a missing `AUTH_SECRET` still disables admin login, as before). The reminder cron is a
  no-op in demo mode (no `CRON_SECRET` needed); `/admin/setup` refuses (no `ADMIN_SETUP_TOKEN` needed).
- **Honesty:** booking pages, the success screen, the manage page and the admin show a localized "Demo mode"
  label; the success screen says that no real appointment was created and no e-mail was sent. E-mails are never
  sent in demo mode — `sendEmail()` only logs the subject.
- **Presenter journal (cross-instance):** in demo mode every successful booking, manage-link cancel/reschedule and
  admin status change / move / phone booking also writes a snapshot of that appointment into the signed, httpOnly
  cookie `vlt_demo_journal` (HMAC, one entry per appointment id, newest 10, < 3.5 KB; `src/lib/db/demo-journal.ts`
  + `demo-journal-server.ts`). Every demo request that reads booking data (availability API, manage page, .ics,
  booking actions, and every admin page/action via `getCurrentUser()`) replays it into that instance first:
  missing appointments are inserted with the same id (so the same manage link works), existing ones get the
  snapshot's status/stylist/time; overlap conflicts are skipped quietly. Idempotent; each distinct cookie value is
  replayed once per instance. So the presenter sees their own bookings everywhere; other visitors don't.
- **Limitation — per instance:** every serverless instance holds its own in-memory copy. A booking made on one
  instance is invisible to another, and everything resets when an instance is recycled (a manage link from an
  old instance then shows "not found"). The presenter's own changes are carried by the journal cookie (above); other
  visitors' changes are not. Fine for a click-through demo; the real launch uses Supabase via `DATABASE_URL`, which switches demo mode off automatically.

## 7. Migrations on Vercel

Nothing to run manually: the first request that touches the database in each server instance runs the
migration runner (one transaction, `pg_advisory_xact_lock`, so concurrent cold starts are safe; works through
transaction poolers), then seeds the sample catalog **only if the catalog tables are empty**. `npm run db:migrate`
(`scripts/db-migrate.ts`, flag `--no-seed`) does the same from a terminal. To add a migration: create
`db/migrations/0002_xxx.sql`, run `npx tsx scripts/db-sync-migrations.ts`, commit both.

Reminders: add to `vercel.json` (lead): `{"crons":[{"path":"/api/cron/reminders","schedule":"0 7 * * *"}]}`
(Hobby = daily; on Pro use hourly `0 * * * *` for closer-to-24 h reminders).

## 8. First owner account

1. Set `ADMIN_SETUP_TOKEN` (and `AUTH_SECRET`) in Vercel, redeploy.
2. Open `/admin/setup`, enter the token, your name, e-mail and a password (≥ 10 chars).
3. Sign in at `/admin/login`. Create reception/stylist accounts under **Users** (stylists must be linked to a team member).
4. Remove `ADMIN_SETUP_TOKEN`. The page refuses to work once an owner exists anyway.

## 9. Replacing the sample data

The seed (`src/content/catalog.seed.ts`, `isSample: true`) is copied into the DB on first start. Edit the real
services, prices, team, working hours and holidays in the admin (**Services**, **Team**, **Holidays & hours**);
saving a record clears its `is_sample` flag. Sample barbers can be deactivated (keeps history) once real staff exist.
`salon.sampleContent` in `src/content/salon.ts` (lead) still controls the preview banner and sample-price labels.

## 10. Security notes

- Public endpoints return only free times or the token holder's own booking — never other customers' data.
  Customer names are snapshotted per appointment; e-mails for reminders are per appointment, so booking with
  someone else's phone cannot redirect their notifications.
- All SQL uses bind parameters (`sql` tagged template). Inputs validated with zod / explicit checks on the server.
- Rate limits (DB-backed): bookings 10/h per IP + 6/day per phone, manage actions 30/h per IP, availability 120/min
  per IP, login 20/15 min per IP + 8/15 min per e-mail, setup 10/15 min per IP. Honeypot field on the form.
- Admin: bcrypt (cost 12), constant-time-ish unknown-user path, JWT HS256 in `vlt_admin` (httpOnly, Secure in
  prod, SameSite=Lax, 7 days) re-validated against the DB on every request (deactivation, role change and password
  change take effect immediately via `session_version`). Every Server Action re-checks authentication **and**
  role on the server; Next.js blocks cross-origin action POSTs (CSRF). Stylists only see/act on their own column.
- Every mutation writes `audit_log`. CSV export guards against spreadsheet formula injection.
- Cookies: `vlt_admin` (session) and `vlt_admin_locale` (admin language, path `/admin`) — staff only. The public
  booking flow sets no cookies and stores nothing in the browser.
- Backups: use the provider's (Supabase PITR / Neon branches). CSV export is a human-readable fallback.

## 11. Local development & tests

- `npm run dev` without `DATABASE_URL` → PGlite in `./.pglite` (single process: stop the dev server before
  `npm run db:migrate`; delete `.pglite/` to reset). After editing `src/lib/db/*` restart the dev server (the DB
  handle is cached on `globalThis`).
- `npx vitest run tests/unit/booking` — engine, DST, phone, selection, real-Postgres integration (concurrency,
  idempotency, constraint, manage flow, cancellation window, rate limits), admin permissions, CSV, sessions,
  e-mails, reminders, message key parity, migration sync.
