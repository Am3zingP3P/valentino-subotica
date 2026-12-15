/**
 * Database drivers + migration runner. No "server-only" import here so scripts (tsx) and tests
 * (vitest) can use it; application code imports from "@/lib/db" instead.
 */
import path from "node:path";
import postgres from "postgres";
import { build, json, sql, type Db, type Queryable, type SqlFragment, type TxQueryable } from "./sql";
import { MIGRATIONS } from "./migrations";
import { categories, departments, services, staff, workingHours } from "@/content/catalog.seed";

export type DbConfig =
  | { kind: "postgres"; url: string }
  | { kind: "pglite"; dataDir?: string }
  | { kind: "none"; reason: string };

/**
 * DATABASE_URL / POSTGRES_URL → Postgres (Supabase, Neon, …).
 * No URL in development/tests → PGlite (embedded Postgres; ./.pglite in dev, in-memory in tests).
 * No URL on Vercel / in production → "none": the site runs in "booking not connected" mode.
 * BOOKING_DB=pglite forces PGlite (e.g. local `next start`), BOOKING_DB=none forces the disconnected mode.
 */
export function resolveDbConfig(env: Record<string, string | undefined> = process.env): DbConfig {
  const url = env.DATABASE_URL || env.POSTGRES_URL;
  if (url) return { kind: "postgres", url };
  if (env.BOOKING_DB === "none") return { kind: "none", reason: "BOOKING_DB=none" };
  const production = Boolean(env.VERCEL) || env.NODE_ENV === "production";
  if (production && env.BOOKING_DB !== "pglite") return { kind: "none", reason: "no DATABASE_URL in production" };
  if (env.VITEST || env.NODE_ENV === "test") return { kind: "pglite" };
  return { kind: "pglite", dataDir: env.PGLITE_DIR || path.join(process.cwd(), ".pglite") };
}

// ---------------------------------------------------------------------------------------------
// postgres.js
// ---------------------------------------------------------------------------------------------

export function createPostgresDb(url: string): Db {
  const pooled = /pooler\.supabase\.com|:6543(\/|$|\?)|pgbouncer=true/i.test(url);
  const local = /@(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url);
  const client = postgres(url, {
    max: Number(process.env.DB_POOL_MAX || 5),
    idle_timeout: 20,
    connect_timeout: 10,
    // Transaction-mode poolers (Supabase :6543, PgBouncer) cannot keep prepared statements.
    prepare: !pooled,
    ...(pooled ? { max_pipeline: 1 } : {}),
    ...(url.includes("sslmode=") ? {} : { ssl: local ? false : ("require" as const) }),
    onnotice: () => {},
    connection: { application_name: "valentino-web" },
  });

  const wrap = (q: postgres.Sql | postgres.TransactionSql): TxQueryable => ({
    async query<T>(fragment: SqlFragment): Promise<T[]> {
      const { text, values } = build(fragment);
      const rows = await q.unsafe(text, values as postgres.ParameterOrJSON<never>[]);
      return rows as unknown as T[];
    },
    async execRaw(text: string) {
      await q.unsafe(text);
    },
  });

  const base = wrap(client);
  return {
    kind: "postgres",
    query: base.query,
    async tx<T>(fn: (tx: TxQueryable) => Promise<T>): Promise<T> {
      const result = await client.begin((t) => fn(wrap(t)));
      return result as T;
    },
    async close() {
      await client.end({ timeout: 5 });
    },
  };
}

// ---------------------------------------------------------------------------------------------
// PGlite (embedded Postgres in WASM) — local development and tests only
// ---------------------------------------------------------------------------------------------

export async function createPgliteDb(dataDir?: string): Promise<Db> {
  // Runtime imports (not bundled): PGlite is a dev/test dependency and is never used on Vercel.
  const [{ PGlite }, { btree_gist }] = await Promise.all([
    import(/* webpackIgnore: true */ /* turbopackIgnore: true */ "@electric-sql/pglite"),
    import(/* webpackIgnore: true */ /* turbopackIgnore: true */ "@electric-sql/pglite/contrib/btree_gist"),
  ]);
  const pg = dataDir ? new PGlite(dataDir, { extensions: { btree_gist } }) : new PGlite({ extensions: { btree_gist } });
  await pg.waitReady;

  type PgTx = { query: typeof pg.query; exec: typeof pg.exec };
  const wrap = (q: PgTx): TxQueryable => ({
    async query<T>(fragment: SqlFragment): Promise<T[]> {
      const { text, values } = build(fragment);
      const res = await q.query<T>(text, values as unknown[]);
      return res.rows;
    },
    async execRaw(text: string) {
      await q.exec(text);
    },
  });

  const base = wrap(pg);
  return {
    kind: "pglite",
    query: base.query,
    async tx<T>(fn: (tx: TxQueryable) => Promise<T>): Promise<T> {
      return pg.transaction((t) => fn(wrap(t as unknown as PgTx)));
    },
    async close() {
      await pg.close();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Migrations + seed
// ---------------------------------------------------------------------------------------------

const MIGRATION_LOCK_ID = 7_311_982; // arbitrary constant shared by every app instance

async function appliedVersions(q: Queryable): Promise<Set<string> | null> {
  const [reg] = await q.query<{ exists: boolean }>(sql`select to_regclass('public.schema_migrations') is not null as exists`);
  if (!reg?.exists) return null;
  const rows = await q.query<{ version: string }>(sql`select version from schema_migrations`);
  return new Set(rows.map((r) => r.version));
}

async function catalogIsEmpty(q: Queryable): Promise<boolean> {
  const [row] = await q.query<{ has: boolean }>(sql`select exists(select 1 from departments) as has`);
  return !row?.has;
}

export interface MigrateResult {
  applied: string[];
  seeded: boolean;
}

/**
 * Idempotent. Applies pending migrations inside ONE transaction guarded by a transaction-scoped
 * advisory lock (works through transaction poolers too), then seeds the sample catalog when the
 * catalog tables are empty.
 */
export async function migrate(db: Db, opts: { seed?: boolean } = {}): Promise<MigrateResult> {
  const seed = opts.seed ?? true;
  const done = await appliedVersions(db);
  if (done && MIGRATIONS.every((m) => done.has(m.version)) && (!seed || !(await catalogIsEmpty(db)))) {
    return { applied: [], seeded: false };
  }
  return db.tx(async (tx) => {
    await tx.execRaw(`select pg_advisory_xact_lock(${MIGRATION_LOCK_ID})`);
    await tx.execRaw(
      "create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now())",
    );
    const applied = (await appliedVersions(tx)) ?? new Set<string>();
    const newly: string[] = [];
    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue;
      await tx.execRaw(m.sql);
      await tx.query(sql`insert into schema_migrations (version) values (${m.version})`);
      newly.push(m.version);
    }
    let seeded = false;
    if (seed && (await catalogIsEmpty(tx))) {
      await seedCatalog(tx);
      seeded = true;
    }
    return { applied: newly, seeded };
  });
}

/** Inserts the SAMPLE catalog (src/content/catalog.seed.ts). Call only on empty tables. */
export async function seedCatalog(q: Queryable): Promise<void> {
  for (const [i, d] of departments.entries()) {
    await q.query(sql`insert into departments (id, name, tagline, sort) values (${d.id}, ${json(d.name)}, ${json(d.tagline)}, ${i + 1})`);
  }
  for (const c of categories) {
    await q.query(
      sql`insert into service_categories (id, department_id, name, sort) values (${c.id}, ${c.department}, ${json(c.name)}, ${c.sort})`,
    );
  }
  for (const s of services) {
    await q.query(sql`
      insert into services (id, department_id, category_id, name, description, duration_min, buffer_min, price_rsd,
        price_from, requires_consultation, combinable, active, is_sample, sort)
      values (${s.id}, ${s.department}, ${s.categoryId}, ${json(s.name)}, ${json(s.description)}, ${s.durationMin},
        ${s.bufferMin}, ${s.priceRsd}, ${s.priceFrom}, ${s.requiresConsultation}, ${s.combinable}, ${s.active},
        ${s.isSample}, ${s.sort})`);
  }
  for (const m of staff) {
    await q.query(sql`
      insert into staff (id, slug, display_name, role, department, bio, photo, active, is_sample, sort)
      values (${m.id}, ${m.slug}, ${json(m.displayName)}, ${json(m.role)}, ${m.department}, ${json(m.bio)}, ${m.photo},
        ${m.active}, ${m.isSample}, ${m.sort})`);
    for (const serviceId of m.serviceIds) {
      await q.query(sql`insert into staff_services (staff_id, service_id) values (${m.id}, ${serviceId})`);
    }
  }
  for (const h of workingHours) {
    await q.query(sql`
      insert into working_hours (staff_id, weekday, start_time, end_time, breaks)
      values (${h.staffId}, ${h.day}, ${h.start}, ${h.end}, ${json(h.breaks)})`);
  }
}

/** Fresh in-memory PGlite with schema + sample catalog (tests). */
export async function createTestDb(opts: { seed?: boolean } = {}): Promise<Db> {
  const db = await createPgliteDb();
  await migrate(db, opts);
  return db;
}

/** Open the configured database and run migrations. Returns null in "not connected" mode. */
export async function openDatabase(config: DbConfig = resolveDbConfig()): Promise<Db | null> {
  if (config.kind === "none") return null;
  const db = config.kind === "postgres" ? createPostgresDb(config.url) : await createPgliteDb(config.dataDir);
  await migrate(db);
  return db;
}
