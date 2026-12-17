/**
 * Shared helpers for the booking/admin end-to-end specs.
 * Run against any server: BASE_URL=http://localhost:3202 npx playwright test tests/e2e/booking.spec.ts
 */
import { expect, type BrowserContext, type Page } from "@playwright/test";
import huBooking from "../../messages/hu/booking.json";
import srBooking from "../../messages/sr/booking.json";
import enBooking from "../../messages/en/booking.json";
import huAdmin from "../../messages/hu/admin.json";
import srAdmin from "../../messages/sr/admin.json";
import enAdmin from "../../messages/en/admin.json";

export type Loc = "hu" | "sr" | "en";
export const LOCALES: Loc[] = ["hu", "sr", "en"];
export const BOOKING = { hu: huBooking, sr: srBooking, en: enBooking };
export const ADMIN = { hu: huAdmin, sr: srAdmin, en: enAdmin };
export const BOOK_PATH: Record<Loc, string> = { hu: "/hu/foglalas", sr: "/sr/zakazivanje", en: "/en/book" };
export const SALON_PHONE_DISPLAY = "024 554 992";

/** Plain text of an ICU message with simple {arg} placeholders filled (no plural support needed here). */
export function msg(template: string, args: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(args[k] ?? `{${k}}`));
}

/** Escape a literal for use in a RegExp. */
export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Random documentation-range IP per browser context so IP rate limits of one test never affect another. */
export async function isolateIp(context: BrowserContext) {
  const ip = `198.18.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`;
  await context.setExtraHTTPHeaders({ "x-forwarded-for": ip });
  return ip;
}

/** Unique Serbian mobile number in national format (per-phone rate limit is 6/day). */
export function uniquePhone(format: "national" | "intl" = "national") {
  const n = String(Math.floor(1_000_000 + Math.random() * 8_999_999));
  return format === "national" ? `064 ${n.slice(0, 3)} ${n.slice(3)}` : `+381 64 ${n.slice(0, 3)} ${n.slice(3)}`;
}

/** The current step heading (focus target with data-step). */
export const stepHeading = (page: Page) => page.locator("h2.bk-h2[data-step]");

export async function expectStep(page: Page, step: string) {
  await expect(stepHeading(page)).toHaveAttribute("data-step", step, { timeout: 15_000 });
}

/** Pick an available day (random among the first `spread`) and a random slot. Returns the chosen date/time. */
export async function pickSlot(page: Page, opts: { spread?: number; dayIndex?: number; slotIndex?: number } = {}) {
  await expectStep(page, "datetime");
  const days = page.locator('button.bk-day[aria-disabled="false"]');
  await expect(days.first()).toBeVisible({ timeout: 20_000 });
  let count = await days.count();
  if (count === 0) {
    await page.locator(".bk-cal-head button").last().click();
    await expect(days.first()).toBeVisible({ timeout: 20_000 });
    count = await days.count();
  }
  const di = opts.dayIndex ?? Math.floor(Math.random() * Math.min(count, opts.spread ?? count));
  const day = days.nth(Math.min(di, count - 1));
  const date = (await day.getAttribute("data-date"))!;
  await day.click();
  const slots = page.locator("button.bk-slot");
  await expect(slots.first()).toBeVisible({ timeout: 20_000 });
  const n = await slots.count();
  const si = opts.slotIndex ?? Math.floor(Math.random() * n);
  const slot = slots.nth(Math.min(si, n - 1));
  const time = (await slot.textContent())!.trim();
  await slot.click();
  await expect(slot).toHaveAttribute("aria-pressed", "true");
  return { date, time };
}

export async function clickContinue(page: Page, loc: Loc) {
  await page.locator(".bk-foot-actions .bk-btn--primary", { hasText: BOOKING[loc].nav.continue }).click();
}

export async function fillDetails(page: Page, d: { name: string; phone: string; email?: string; note?: string }) {
  await page.locator("#bk-name").fill(d.name);
  await page.locator("#bk-phone").fill(d.phone);
  if (d.email) await page.locator("#bk-email").fill(d.email);
  if (d.note) await page.locator("#bk-note").fill(d.note);
}

/** From the services step onward: choose staff, a slot, details, and land on review. */
export async function completeToReview(
  page: Page,
  loc: Loc,
  o: { staff?: "any" | string; slot?: { dayIndex?: number; slotIndex?: number; spread?: number }; name?: string; phone?: string; email?: string },
) {
  const t = BOOKING[loc];
  await expectStep(page, "staff");
  if (!o.staff || o.staff === "any") await page.getByRole("button", { name: new RegExp(esc(t.staff.any)) }).click();
  else await page.locator("button.bk-option", { hasText: o.staff }).click();
  const chosen = await pickSlot(page, o.slot ?? { spread: 25 });
  await clickContinue(page, loc);
  await expectStep(page, "details");
  const phone = o.phone ?? uniquePhone();
  await fillDetails(page, { name: o.name ?? "Teszt Elek", phone, email: o.email });
  await clickContinue(page, loc);
  await expectStep(page, "review");
  return { ...chosen, phone };
}

export async function submitAndExpectSuccess(page: Page, loc: Loc) {
  const t = BOOKING[loc];
  await page.getByRole("button", { name: t.review.submit }).click();
  await expect(page.locator("[data-step='outcome']")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(t.success.eyebrow)).toBeVisible();
  const manage = await page.locator("a[href*='/manage/'], a[href*='/kezeles/'], a[href*='/upravljanje/']").first().getAttribute("href");
  expect(manage).toBeTruthy();
  return { managePath: manage!.replace(/^https?:\/\/[^/]+/, "") };
}

/** Parse an iCalendar file into its VEVENT properties (unfolded). */
export function parseIcs(text: string): Record<string, string> {
  expect(text.startsWith("BEGIN:VCALENDAR")).toBe(true);
  expect(text.includes("\r\n")).toBe(true);
  const unfolded = text.replace(/\r\n[ \t]/g, "");
  const ev = unfolded.split("BEGIN:VEVENT")[1]?.split("END:VEVENT")[0] ?? "";
  const out: Record<string, string> = {};
  for (const line of ev.split("\r\n")) {
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i).split(";")[0]] = line.slice(i + 1);
  }
  return out;
}

/** Wall time in Europe/Belgrade → UTC "YYYYMMDDTHHMMSSZ". */
export function belgradeToUtcStamp(date: string, hm: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = hm.split(":").map(Number);
  // Find the offset by formatting a UTC guess in the zone.
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Belgrade", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess));
  const get = (k: string) => Number(parts.find((p) => p.type === k)!.value);
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  const utc = new Date(guess - (asLocal - guess));
  return utc.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** No horizontal overflow on the current page. */
export async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

/** Today's date in Europe/Belgrade (YYYY-MM-DD). */
export function belgradeToday(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Belgrade" }).format(d);
}

/** Find a free slot through the public API (hint) for one stylist or "any". */
export async function findFreeSlot(
  request: import("@playwright/test").APIRequestContext,
  o: { services: string[]; staff: string; fromOffset?: number; pick?: "first" | "random"; date?: string },
) {
  const from = o.date ?? belgradeToday(o.fromOffset ?? 3);
  const to = o.date ?? belgradeToday((o.fromOffset ?? 3) + 20);
  const res = await request.get(`/api/booking/availability?services=${o.services.join(",")}&staff=${o.staff}&from=${from}&to=${to}`);
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { days: { date: string; times: string[] }[] };
  const days = body.days.filter((d) => d.times.length);
  expect(days.length).toBeGreaterThan(0);
  const day = o.pick === "first" ? days[0] : days[Math.floor(Math.random() * days.length)];
  const time = o.pick === "first" ? day.times[0] : day.times[Math.floor(Math.random() * day.times.length)];
  return { date: day.date, time, times: day.times };
}

/** Free times of one stylist on one date (public API). */
export async function freeTimes(request: import("@playwright/test").APIRequestContext, services: string[], staff: string, date: string) {
  const res = await request.get(`/api/booking/availability?services=${services.join(",")}&staff=${staff}&from=${date}&to=${date}`);
  const body = (await res.json()) as { days?: { date: string; times: string[] }[] };
  return body.days?.find((d) => d.date === date)?.times ?? [];
}

/** Book online through the real UI (deep link to the details step). Returns the stored slot and manage path. */
export async function bookOnline(
  page: Page,
  o: { loc?: Loc; dept: "men" | "women"; services: string[]; staffId: string; date: string; time: string; name: string; phone?: string; email?: string },
) {
  const loc = o.loc ?? "hu";
  const qs = new URLSearchParams({ dept: o.dept });
  o.services.forEach((s) => qs.append("service", s));
  qs.set("staff", o.staffId);
  qs.set("date", o.date);
  qs.set("time", o.time);
  qs.set("step", "details");
  await page.goto(`${BOOK_PATH[loc]}?${qs}`);
  await expectStep(page, "details");
  await fillDetails(page, { name: o.name, phone: o.phone ?? uniquePhone(), email: o.email });
  await clickContinue(page, loc);
  await expectStep(page, "review");
  return submitAndExpectSuccess(page, loc);
}
