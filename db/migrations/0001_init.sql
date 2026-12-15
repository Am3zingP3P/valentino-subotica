-- Valentino booking schema v1.
-- Times of day are stored as 'HH:mm' text in Europe/Belgrade wall time; instants are timestamptz (UTC).
-- Overlapping active appointments for one staff member are impossible thanks to the
-- exclusion constraint appointments_no_overlap (btree_gist).

create extension if not exists btree_gist;

create table if not exists app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists departments (
  id text primary key check (id in ('men', 'women')),
  name jsonb not null,
  tagline jsonb not null default '{}'::jsonb,
  sort int not null default 0
);

create table if not exists service_categories (
  id text primary key,
  department_id text not null references departments (id),
  name jsonb not null,
  sort int not null default 0
);

create table if not exists services (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  department_id text not null references departments (id),
  category_id text not null references service_categories (id),
  name jsonb not null,
  description jsonb not null default '{}'::jsonb,
  duration_min int not null check (duration_min between 5 and 600),
  buffer_min int not null default 0 check (buffer_min between 0 and 120),
  price_rsd int check (price_rsd is null or price_rsd >= 0),
  price_from boolean not null default false,
  requires_consultation boolean not null default false,
  combinable boolean not null default false,
  active boolean not null default true,
  is_sample boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists staff (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  slug text not null unique,
  display_name jsonb not null,
  role jsonb not null default '{}'::jsonb,
  department text not null check (department in ('men', 'women', 'both')),
  bio jsonb not null default '{}'::jsonb,
  photo text,
  active boolean not null default true,
  bookable_online boolean not null default true,
  is_sample boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists staff_services (
  staff_id text not null references staff (id) on delete cascade,
  service_id text not null references services (id) on delete cascade,
  primary key (staff_id, service_id)
);

-- One working interval per staff member and ISO weekday (1 = Monday … 7 = Sunday); breaks inside it.
create table if not exists working_hours (
  staff_id text not null references staff (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  start_time text not null check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text not null check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$|^24:00$'),
  breaks jsonb not null default '[]'::jsonb,
  primary key (staff_id, weekday),
  check (end_time > start_time)
);

create table if not exists time_off (
  id uuid primary key default gen_random_uuid(),
  staff_id text not null references staff (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text check (reason is null or char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists time_off_staff_range on time_off (staff_id, starts_at, ends_at);

-- Salon-wide exceptions for one local date: closed all day, or special opening hours.
create table if not exists salon_closures (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  closed boolean not null default true,
  open_time text check (open_time is null or open_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  close_time text check (close_time is null or close_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$|^24:00$'),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  check (closed or (open_time is not null and close_time is not null and close_time > open_time))
);

create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email text check (email is null or char_length(email) <= 254),
  locale text not null default 'hu' check (locale in ('hu', 'sr', 'en')),
  marketing_consent boolean not null default false,
  marketing_consent_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists staff_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text not null check (char_length(name) between 1 and 120),
  password_hash text not null,
  role text not null check (role in ('owner', 'reception', 'stylist')),
  staff_id text references staff (id) on delete set null,
  locale text not null default 'hu' check (locale in ('hu', 'sr', 'en')),
  active boolean not null default true,
  session_version int not null default 1,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists appointments (
  id uuid primary key default gen_random_uuid(),
  staff_id text not null references staff (id),
  customer_id uuid not null references customers (id),
  department_id text not null references departments (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null, -- end of chair time (shown to the client)
  blocked_until timestamptz not null, -- ends_at + cleanup buffer (protected by the exclusion constraint)
  status text not null default 'booked'
    check (status in ('booked', 'confirmed', 'arrived', 'completed', 'cancelled', 'no_show')),
  source text not null default 'online' check (source in ('online', 'admin')),
  any_staff boolean not null default false,
  locale text not null default 'hu' check (locale in ('hu', 'sr', 'en')),
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  customer_email text check (customer_email is null or char_length(customer_email) <= 254), -- confirmations/reminders go here
  customer_note text check (customer_note is null or char_length(customer_note) <= 500),
  internal_note text check (internal_note is null or char_length(internal_note) <= 2000),
  total_price_rsd int,
  price_from boolean not null default false,
  manage_token_hash text unique,
  idempotency_key text unique,
  cancelled_at timestamptz,
  cancelled_by text check (cancelled_by is null or cancelled_by in ('customer', 'staff')),
  reminder_sent_at timestamptz,
  created_by uuid references staff_users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (blocked_until >= ends_at),
  constraint appointments_no_overlap exclude using gist (
    staff_id with =,
    tstzrange(starts_at, blocked_until, '[)') with &&
  ) where (status in ('booked', 'confirmed', 'arrived', 'completed'))
);
create index if not exists appointments_starts_at on appointments (starts_at);
create index if not exists appointments_customer on appointments (customer_id, starts_at desc);

-- Snapshot of what was booked (names/prices/durations at booking time).
create table if not exists appointment_services (
  appointment_id uuid not null references appointments (id) on delete cascade,
  position smallint not null,
  service_id text references services (id) on delete set null,
  name jsonb not null,
  duration_min int not null,
  price_rsd int,
  price_from boolean not null default false,
  primary key (appointment_id, position)
);

create table if not exists audit_log (
  id int generated by default as identity primary key,
  at timestamptz not null default now(),
  actor_type text not null check (actor_type in ('staff', 'customer', 'system')),
  actor_id uuid,
  actor_label text,
  action text not null,
  entity text not null,
  entity_id text,
  data jsonb not null default '{}'::jsonb,
  ip text
);
create index if not exists audit_log_at on audit_log (at desc);

create table if not exists rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);
