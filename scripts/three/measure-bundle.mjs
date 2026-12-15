#!/usr/bin/env node
/**
 * Rough size of the lazily loaded 3D JavaScript (3D agent tool).
 *   node scripts/three/measure-bundle.mjs
 * Bundles each scene module with esbuild (minified, production, code-split so three + R3F are a
 * shared chunk), keeps react / react-dom / next external (already on every page), and prints
 * raw + gzip sizes. Next's own bundler output will differ slightly but stays in the same range.
 */
import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(new URL("../..", import.meta.url).pathname);
const outdir = mkdtempSync(join(tmpdir(), "v3d-bundle-"));
await build({
  entryPoints: {
    hero: join(root, "src/components/three/scenes/HeroMirrorCanvas.tsx"),
    arches: join(root, "src/components/three/scenes/ArchesCanvas.tsx"),
    boombox: join(root, "src/components/three/scenes/BoomboxCanvas.tsx"),
    wrappers: join(root, "src/components/three/index.ts"),
  },
  bundle: true,
  splitting: true,
  format: "esm",
  minify: true,
  treeShaking: true,
  outdir,
  platform: "browser",
  target: "es2020",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  external: ["react", "react-dom", "react/jsx-runtime", "next", "next/*", "scheduler"],
  logLevel: "error",
  alias: { "@": join(root, "src") },
});

let total = 0;
let totalGz = 0;
const rows = [];
for (const f of readdirSync(outdir)) {
  const buf = readFileSync(join(outdir, f));
  const gz = gzipSync(buf, { level: 9 }).length;
  rows.push([f, statSync(join(outdir, f)).size, gz]);
  if (!f.startsWith("wrappers")) {
    total += buf.length;
    totalGz += gz;
  }
}
rows.sort((a, b) => b[2] - a[2]);
for (const [f, raw, gz] of rows) console.log(`${f.padEnd(28)} ${(raw / 1024).toFixed(1).padStart(8)} KB  ${(gz / 1024).toFixed(1).padStart(7)} KB gz`);
console.log(`\nLazy 3D total (all scenes, excl. wrappers): ${(total / 1024).toFixed(1)} KB raw, ${(totalGz / 1024).toFixed(1)} KB gz`);
