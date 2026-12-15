/**
 * Tiny tagged-template SQL builder shared by both drivers (postgres.js and PGlite).
 *
 *   sql`select * from staff where id = ${id}`   →  { text: "select * from staff where id = $1", values: [id] }
 *
 * Values are ALWAYS sent as bind parameters (never concatenated). Nested fragments are inlined with
 * renumbered parameters, so dynamic WHERE clauses can be composed safely:
 *
 *   const filter = staffId ? sql`and staff_id = ${staffId}` : sql``;
 *   sql`select * from appointments where starts_at >= ${from} ${filter}`
 *
 * Use json(value) for jsonb parameters — it is sent as text and cast, which behaves identically in
 * both drivers (postgres.js would otherwise JSON-encode strings twice).
 */

// Brands via Symbol.for (not instanceof): bundlers may instantiate this module more than once.
const FRAGMENT = Symbol.for("valentino.sql.fragment");
const JSON_PARAM = Symbol.for("valentino.sql.json");
const RAW = Symbol.for("valentino.sql.raw");

export class SqlFragment {
  readonly [FRAGMENT] = true;
  constructor(
    readonly strings: readonly string[],
    readonly values: readonly unknown[],
  ) {}
}

class JsonParam {
  readonly [JSON_PARAM] = true;
  constructor(readonly value: unknown) {}
}

class RawSql {
  readonly [RAW] = true;
  constructor(readonly text: string) {}
}

const is = (v: unknown, brand: symbol) => typeof v === "object" && v !== null && (v as Record<symbol, unknown>)[brand] === true;

export function sql(strings: TemplateStringsArray | readonly string[], ...values: unknown[]): SqlFragment {
  return new SqlFragment(strings, values);
}

/** jsonb parameter. */
export function json(value: unknown): JsonParam {
  return new JsonParam(value);
}

/** Trusted SQL text (identifiers / keywords chosen from a whitelist in code). NEVER pass user input. */
export function raw(text: string): RawSql {
  return new RawSql(text);
}

/** Join fragments with a separator, e.g. join(conditions, sql` and `). */
export function join(parts: SqlFragment[], separator: SqlFragment = sql`, `): SqlFragment {
  if (parts.length === 0) return sql``;
  const strings: string[] = [""];
  const values: unknown[] = [];
  parts.forEach((part, i) => {
    if (i > 0) {
      values.push(separator);
      strings.push("");
    }
    values.push(part);
    strings.push("");
  });
  return new SqlFragment(strings, values);
}

export interface BuiltQuery {
  text: string;
  values: unknown[];
}

export function build(fragment: SqlFragment): BuiltQuery {
  const values: unknown[] = [];
  const text = render(fragment, values);
  return { text, values };
}

function render(fragment: SqlFragment, values: unknown[]): string {
  let text = fragment.strings[0] ?? "";
  for (let i = 0; i < fragment.values.length; i++) {
    const value = fragment.values[i];
    if (is(value, FRAGMENT)) {
      text += render(value as SqlFragment, values);
    } else if (is(value, RAW)) {
      text += (value as RawSql).text;
    } else if (is(value, JSON_PARAM)) {
      values.push(JSON.stringify((value as JsonParam).value ?? null));
      text += `($${values.length}::text)::jsonb`;
    } else {
      if (value === undefined) throw new Error("sql: undefined value at parameter " + (values.length + 1));
      values.push(value);
      text += `$${values.length}`;
    }
    text += fragment.strings[i + 1] ?? "";
  }
  return text;
}

export type Row = Record<string, unknown>;

export interface Queryable {
  /** Run one statement and return all rows. */
  query<T = Row>(fragment: SqlFragment): Promise<T[]>;
}

export interface Db extends Queryable {
  readonly kind: "postgres" | "pglite";
  /** Run fn inside BEGIN/COMMIT; rolls back when fn throws. Use ONLY the tx object inside fn. */
  tx<T>(fn: (tx: TxQueryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface TxQueryable extends Queryable {
  /** Multi-statement SQL without parameters (migrations only). */
  execRaw(text: string): Promise<void>;
}

/** Postgres error code (SQLSTATE) for errors from either driver. */
export function pgErrorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

export function pgConstraint(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const e = error as { constraint?: unknown; constraint_name?: unknown };
  const c = e.constraint ?? e.constraint_name;
  return typeof c === "string" ? c : undefined;
}

export const PG_EXCLUSION_VIOLATION = "23P01";
export const PG_UNIQUE_VIOLATION = "23505";
