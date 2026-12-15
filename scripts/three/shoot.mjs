#!/usr/bin/env node
/**
 * Visual + perf check for the 3D scenes (3D agent tool).
 *
 *   node scripts/three/shoot.mjs <url> <outPrefix> [--pointer] [--scroll=px] [--wait=ms] [--sizes=390x844,1440x900]
 *
 * - Forces the capability gate (window.__VALENTINO_3D__ = "force") because headless GPUs are
 *   software rasterisers that real visitors would be screened out for.
 * - Waits for the canvas wrapper to reach data-3d-stage="ready", lets the fade finish, screenshots.
 * - Prints console errors/warnings and a rough frame time (rAF cadence over 3 s).
 */
import { chromium } from "@playwright/test";

const [url, outPrefix = "/tmp/valentino-3d/shot", ...rest] = process.argv.slice(2);
if (!url) {
  console.error("usage: node scripts/three/shoot.mjs <url> <outPrefix> [--pointer] [--scroll=px] [--wait=ms]");
  process.exit(1);
}
const flags = Object.fromEntries(
  rest.map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  }),
);
const sizes = String(flags.sizes ?? "390x844,1440x900")
  .split(",")
  .map((s) => s.split("x").map(Number));

const executablePath = process.env.V3D_CHROME ?? "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
const browser = await chromium.launch({ executablePath, args: ["--ignore-gpu-blocklist", "--enable-webgl"] });
let failed = false;
for (const [width, height] of sizes) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: width < 768 ? 2 : 1,
    hasTouch: width < 768,
    isMobile: width < 768,
    reducedMotion: flags.reduced ? "reduce" : "no-preference",
  });
  if (!flags.noforce) await context.addInitScript(() => (window.__VALENTINO_3D__ = "force"));
  // count WebGL draw calls (per rAF frame) for the perf notes
  await context.addInitScript(() => {
    const w = window;
    w.__v3dCalls = 0;
    const P = WebGL2RenderingContext.prototype;
    for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
      const orig = P[name];
      P[name] = function (...args) {
        w.__v3dCalls++;
        return orig.apply(this, args);
      };
    }
  });
  const page = await context.newPage();
  const logs = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") logs.push(`[${m.type()}] ${m.text()}`);
  });
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
  const t0 = Date.now();
  await page.goto(url, { waitUntil: "load", timeout: 120000 });
  let stage = "none";
  try {
    await page.waitForSelector('[data-3d-stage="ready"]', { timeout: Number(flags.timeout ?? 90000) });
    stage = "ready";
  } catch {
    stage = await page.evaluate(() => document.querySelector("[data-3d-stage]")?.getAttribute("data-3d-stage") ?? "none");
  }
  const readyMs = Date.now() - t0;
  if (flags.scroll) {
    await page.mouse.wheel(0, Number(flags.scroll));
  }
  if (flags.pointer && width >= 768) {
    await page.mouse.move(width * 0.85, height * 0.2, { steps: 8 });
  }
  if (flags.hover && width >= 768) {
    await page.mouse.move(width * 0.5, height * 0.5, { steps: 8 });
  }
  await page.waitForTimeout(Number(flags.wait ?? 2200));
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let n = 0;
        window.__v3dCalls = 0;
        const start = performance.now();
        const tick = () => {
          n++;
          if (performance.now() - start < 3000) requestAnimationFrame(tick);
          else resolve({ frames: n, ms: performance.now() - start, calls: window.__v3dCalls });
        };
        requestAnimationFrame(tick);
      }),
  );
  const renderer = await page.evaluate(() => {
    const c = document.createElement("canvas").getContext("webgl2");
    const ext = c?.getExtension("WEBGL_debug_renderer_info");
    return ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "n/a";
  });
  const canvases = await page.evaluate(() => document.querySelectorAll("canvas").length);
  if (flags.reduced) console.log(`   canvases in DOM: ${canvases}`);
  const file = `${outPrefix}-${width}x${height}.png`;
  await page.screenshot({ path: file });
  const frameMs = (fps.ms / fps.frames).toFixed(1);
  console.log(`${width}x${height}: stage=${stage} ready=${readyMs}ms frame≈${frameMs}ms drawCalls/frame≈${(fps.calls / Math.max(fps.frames, 1)).toFixed(1)} (${renderer}) → ${file}`);
  logs.forEach((l) => console.log("   ", l.slice(0, 400)));
  if (stage !== "ready") failed = true;
  await context.close();
}
await browser.close();
process.exit(failed ? 2 : 0);
