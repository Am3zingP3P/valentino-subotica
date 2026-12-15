/**
 * Message catalogue consistency across hu / sr / en (owned by the CONTENT/SEO agent).
 * - every messages/<locale>/<ns>.json has the same nested key set in all three locales
 * - no empty strings, and every message parses as ICU MessageFormat
 * - every ICU argument ({phone}, {count, plural, …}, rich-text tags <b>) used in one locale exists in the others
 * Empty namespaces ({}) are allowed only when they are empty in all locales.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";

const LOCALES = ["hu", "sr", "en"] as const;
const ROOT = path.resolve(__dirname, "../../messages");

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

function load(locale: string, ns: string): Json {
  return JSON.parse(readFileSync(path.join(ROOT, locale, `${ns}.json`), "utf8")) as Json;
}

function flatten(value: Json, prefix = "", out = new Map<string, Json>()): Map<string, Json> {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0 && prefix) out.set(prefix, value);
    for (const [k, v] of entries) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out));
  } else {
    out.set(prefix, value);
  }
  return out;
}

function argumentsOf(elements: MessageFormatElement[], out = new Set<string>()): Set<string> {
  for (const el of elements) {
    switch (el.type) {
      case TYPE.argument:
      case TYPE.number:
      case TYPE.date:
      case TYPE.time:
        out.add(el.value);
        break;
      case TYPE.plural:
      case TYPE.select:
        out.add(el.value);
        for (const opt of Object.values(el.options)) argumentsOf(opt.value, out);
        break;
      case TYPE.tag:
        out.add(`<${el.value}>`);
        argumentsOf(el.children, out);
        break;
      default:
        break;
    }
  }
  return out;
}

const namespaces = Array.from(
  new Set(LOCALES.flatMap((l) => readdirSync(path.join(ROOT, l)).filter((f) => f.endsWith(".json")))),
)
  .map((f) => f.replace(/\.json$/, ""))
  .sort();

describe("i18n message catalogues", () => {
  it("found namespaces", () => {
    expect(namespaces.length).toBeGreaterThan(0);
  });

  for (const ns of namespaces) {
    describe(`${ns}.json`, () => {
      it("exists in every locale", () => {
        for (const l of LOCALES) expect(existsSync(path.join(ROOT, l, `${ns}.json`)), `${l}/${ns}.json`).toBe(true);
      });

      const flat = Object.fromEntries(LOCALES.map((l) => [l, flatten(load(l, ns))])) as Record<
        (typeof LOCALES)[number],
        Map<string, Json>
      >;

      it("has identical key sets in hu, sr and en", () => {
        const base = [...flat.hu.keys()].sort();
        for (const l of ["sr", "en"] as const) {
          const keys = [...flat[l].keys()].sort();
          const missing = base.filter((k) => !flat[l].has(k));
          const extra = keys.filter((k) => !flat.hu.has(k));
          expect({ locale: l, missing, extra }).toEqual({ locale: l, missing: [], extra: [] });
        }
      });

      it("has no empty strings", () => {
        const empty: string[] = [];
        for (const l of LOCALES)
          for (const [k, v] of flat[l]) if (typeof v === "string" && v.trim() === "") empty.push(`${l}:${k}`);
        expect(empty).toEqual([]);
      });

      it("uses the same ICU arguments in every locale (and every message parses)", () => {
        const problems: string[] = [];
        for (const key of flat.hu.keys()) {
          const args: Partial<Record<string, string>> = {};
          for (const l of LOCALES) {
            const v = flat[l].get(key);
            if (typeof v !== "string") continue;
            try {
              args[l] = [...argumentsOf(parse(v))].sort().join(",");
            } catch (e) {
              problems.push(`${l}:${key} does not parse as ICU (${(e as Error).message})`);
            }
          }
          const distinct = new Set(Object.values(args));
          if (distinct.size > 1) problems.push(`${key}: ${JSON.stringify(args)}`);
        }
        expect(problems).toEqual([]);
      });
    });
  }
});
