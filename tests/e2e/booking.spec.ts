/**
 * Public booking flow, end to end (real server + database).
 *
 *   BASE_URL=http://localhost:3202 npx playwright test tests/e2e/booking.spec.ts \
 *     --project=phone-390 --project=phone-320 --project=tablet-768 --project=desktop-1440
 *
 * Optional: NODB_BASE_URL=http://localhost:3203 (a second server started with BOOKING_DB=none) enables the
 * "not connected" test. Each test isolates its client IP (x-forwarded-for) and uses a unique phone number,
 * so the server's rate limits do not interfere. Slots are picked at random to avoid collisions between runs.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  BOOK_PATH,
  BOOKING,
  LOCALES,
  SALON_PHONE_DISPLAY,
  belgradeToUtcStamp,
  clickContinue,
  completeToReview,
  esc,
  expectNoOverflow,
  expectStep,
  fillDetails,
  isolateIp,
  msg,
  parseIcs,
  pickSlot,
  stepHeading,
  submitAndExpectSuccess,
  uniquePhone,
  type Loc,
} from "./helpers";

test.beforeEach(async ({ context }) => {
  await isolateIp(context);
});

const consoleErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/THREE\.|WebGL|favicon/i.test(m.text())) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
};

// ---------------------------------------------------------------------------------------------
// 1. Full flow per language: men, single service, specific barber → success → .ics → manage →
//    reschedule → cancel.
// ---------------------------------------------------------------------------------------------
for (const loc of LOCALES) {
  test(`${loc}: men single service with a chosen barber → stored → .ics → reschedule → cancel`, async ({ page, request }) => {
    const t = BOOKING[loc];
    const errors = consoleErrors(page);
    await page.goto(BOOK_PATH[loc]);
    await expectStep(page, "department");
    await page.locator("button.bk-dept").first().click(); // men
    await expectStep(page, "services");
    await page.locator("button.bk-option").first().click(); // men-haircut
    await expect(page.locator("button.bk-option").first()).toHaveAttribute("aria-pressed", "true");
    await clickContinue(page, loc);
    await expectStep(page, "staff");
    const barber = (await page.locator("button.bk-option .bk-option-title").nth(1).textContent())!.trim();
    const chosen = await completeToReview(page, loc, { staff: barber, slot: { dayIndex: 2 }, name: "Kovács Anna", email: "qa@example.com" });
    await expect(page.locator(".bk-review")).toContainText(barber);
    await expect(page.locator(".bk-review")).toContainText(chosen.time);
    await expect(page.getByText(msg(t.review.payment))).toBeVisible();
    await expectNoOverflow(page);

    const { managePath } = await submitAndExpectSuccess(page, loc);
    await expect(page.locator("[data-step='outcome']")).toContainText("Kovács");
    if (process.env.E2E_DEMO === "1") {
      // Demo mode: the outcome must say it is a demo (no real appointment, no e-mail).
      await expect(page.getByTestId("demo-outcome")).toHaveText(t.demo.successBody);
      await expect(page.getByTestId("demo-notice")).toBeVisible();
    } else {
      await expect(page.getByText(msg(t.success.emailSent, { email: "qa@example.com" }))).toBeVisible();
    }
    await page.screenshot({ path: `/home/claude/valentino-shots/qa-b/success-${loc}-${test.info().project.name}.png`, fullPage: true });

    // .ics: valid, correct UTC times for Europe/Belgrade.
    const icsHref = (await page.locator("a[href^='/api/booking/ics/']").first().getAttribute("href"))!;
    const ics = await request.get(icsHref);
    expect(ics.status()).toBe(200);
    expect(ics.headers()["content-type"]).toContain("text/calendar");
    const ev = parseIcs(await ics.text());
    expect(ev.DTSTART).toBe(belgradeToUtcStamp(chosen.date, chosen.time));
    const end = new Date(Date.parse(ev.DTSTART.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, "$1-$2-$3T$4:$5:$6Z")) + 30 * 60_000);
    expect(ev.DTEND).toBe(end.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""));
    expect(ev.UID).toBeTruthy();
    expect(ev.STATUS).toBe("CONFIRMED");

    // Manage page: the booking was really stored on the server.
    await page.goto(managePath);
    await expect(page.getByTestId("manage-status")).toHaveText(t.manage.status.booked);
    await expect(page.locator("main")).toContainText(chosen.time);

    // Reschedule to another free time.
    await page.getByRole("button", { name: t.manage.reschedule }).click();
    const moved = await (async () => {
      const days = page.locator('button.bk-day[aria-disabled="false"]');
      await expect(days.first()).toBeVisible({ timeout: 20_000 });
      const day = days.nth(Math.min(3, (await days.count()) - 1));
      const date = (await day.getAttribute("data-date"))!;
      await day.click();
      const slots = page.locator("button.bk-slot");
      await expect(slots.first()).toBeVisible();
      const slot = slots.nth(Math.floor(Math.random() * (await slots.count())));
      const time = (await slot.textContent())!.trim();
      await slot.click();
      return { date, time };
    })();
    await page.locator(".bk-actions .bk-btn--primary").first().click();
    await expect(page.getByText(t.manage.rescheduled)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("main")).toContainText(moved.time);
    const ics2 = parseIcs(await (await request.get(icsHref)).text());
    expect(ics2.DTSTART).toBe(belgradeToUtcStamp(moved.date, moved.time));

    // Cancel (confirmation dialog).
    await page.getByRole("button", { name: t.manage.cancel }).click();
    await page.getByRole("dialog").getByRole("button", { name: t.manage.cancelConfirm }).click();
    await expect(page.getByText(t.manage.cancelled)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("manage-status")).toHaveText(t.manage.status.cancelled);
    await page.reload();
    await expect(page.getByTestId("manage-status")).toHaveText(t.manage.status.cancelled);
    await expect(page.getByRole("button", { name: t.manage.cancel })).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------
// 2. Women: multi-service combination, totals update live; non-combinable replaces; consultation.
// ---------------------------------------------------------------------------------------------
test("hu: women multi-service combination updates total time and price; first available", async ({ page }) => {
  const t = BOOKING.hu;
  await page.goto(`${BOOK_PATH.hu}?dept=women`);
  await expectStep(page, "services");
  const option = (name: string) => page.locator("button.bk-option", { hasText: name });
  await option("Vágás és beszárítás").click(); // 60 min, 2 500 RSD-től
  const total = page.locator(".bk-summary-total");
  await expect(total).toContainText(/2\s?500/);
  await expect(total).toContainText("60 perc");
  await option("Hajápoló kezelés").click(); // + 30 min, 1 500 RSD-től
  await expect(total).toContainText(/4\s?000/);
  await expect(total).toContainText("90 perc");
  await expect(total).toContainText("-től");
  await expect(page.locator(".bk-summary li")).toHaveCount(2);
  // A service that cannot be combined replaces the selection.
  await option("Melír").click();
  await expect(page.locator(".bk-summary li")).toHaveCount(1);
  await expect(total).toContainText(/6\s?500/);
  // Back to the combination and book it with "first available".
  await option("Melír").click();
  await option("Vágás és beszárítás").click();
  await option("Hajápoló kezelés").click();
  await clickContinue(page, "hu");
  await completeToReview(page, "hu", { staff: "any" });
  await expect(page.locator(".bk-review")).toContainText(t.staff.any);
  await submitAndExpectSuccess(page, "hu");
  await expect(page.locator(".bk-review")).toContainText("90 perc");
});

test("sr: consultation-only service is not bookable online (UI, deep link and API)", async ({ page, request }) => {
  const t = BOOKING.sr;
  await page.goto(`${BOOK_PATH.sr}?dept=women`);
  await expectStep(page, "services");
  const item = page.locator(".bk-option[aria-disabled='true']", { hasText: "Korekcija boje" });
  await expect(item).toBeVisible();
  await expect(item.locator("button")).toHaveCount(0);
  await expect(item.getByText(t.services.consultation)).toBeVisible();
  await expect(item.locator("a[href^='tel:']")).toBeVisible();
  // Deep link straight to it: it is ignored, the user stays on the service step.
  await page.goto(`${BOOK_PATH.sr}?dept=women&service=women-colour-correction&staff=any`);
  await expectStep(page, "services");
  await expect(page.locator(".bk-summary li")).toHaveCount(0);
  const api = await request.get("/api/booking/availability?services=women-colour-correction&staff=any&from=2027-01-04&to=2027-01-10");
  expect(api.status()).toBe(400);
  expect((await api.json()).error).toBe("unavailable_selection");
});

// ---------------------------------------------------------------------------------------------
// 3. Deep links from the real site buttons.
// ---------------------------------------------------------------------------------------------
test("deep links: Book buttons on /hu/ferfi-fodraszat, /sr/zenski-salon and a staff deep link", async ({ page }) => {
  await page.goto("/hu/ferfi-fodraszat");
  await page.locator("a[href='/hu/foglalas?dept=men&service=men-fade']").first().click();
  await page.waitForURL(/\/hu\/foglalas\?dept=men&service=men-fade/);
  await expectStep(page, "staff");
  await expect(page.locator(".bk-summary")).toContainText("Fade");

  await page.goto("/sr/zenski-salon");
  await page.locator("a[href='/sr/zakazivanje?dept=women&service=women-roots']").first().click();
  await page.waitForURL(/\/sr\/zakazivanje\?dept=women&service=women-roots/);
  await expectStep(page, "staff");
  await expect(page.locator(".bk-summary")).toContainText(BOOKING.sr.review.department);

  // v2: the team page is hidden until names/consent exist, so it has no "Book with …" links; the staff deep link
  // itself must keep working.
  await page.goto("/en/book?staff=sample-stylist-1&dept=women");
  await expectStep(page, "services");
  await page.locator("button.bk-option").first().click();
  await clickContinue(page, "en");
  await expectStep(page, "staff");
  // The stylist from the team page stays preselected.
  await expect(page.locator("button.bk-option[aria-pressed='true']")).toHaveCount(1);
  await expect(page.locator("button.bk-option[aria-pressed='true']")).not.toContainText(BOOKING.en.staff.any);
});

// ---------------------------------------------------------------------------------------------
// 4. Browser history, refresh, calendar keyboard, slot list.
// ---------------------------------------------------------------------------------------------
test("en: browser back/forward between steps and refresh mid-flow", async ({ page }) => {
  await page.goto(BOOK_PATH.en);
  await page.locator("button.bk-dept").first().click();
  await expectStep(page, "services");
  await page.locator("button.bk-option").first().click();
  await clickContinue(page, "en");
  await expectStep(page, "staff");
  await page.goBack();
  await expectStep(page, "services");
  await expect(page.locator("button.bk-option").first()).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expectStep(page, "staff");
  await page.getByRole("button", { name: new RegExp(esc(BOOKING.en.staff.any)) }).click();
  const chosen = await pickSlot(page, { spread: 10 });
  await page.reload();
  await expectStep(page, "datetime");
  await expect(page.locator(`button.bk-day[data-date='${chosen.date}']`)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("button.bk-slot[aria-pressed='true']")).toHaveText(chosen.time);
  await clickContinue(page, "en");
  await fillDetails(page, { name: "Refresh Test", phone: uniquePhone() });
  await clickContinue(page, "en");
  await expectStep(page, "review");
  // Personal details are deliberately kept in memory only: a refresh returns to the details step.
  await page.reload();
  await expectStep(page, "details");
  await expect(page.locator("#bk-name")).toHaveValue("");
});

test("hu: calendar keyboard navigation and slot list updates", async ({ page }) => {
  await page.goto(`${BOOK_PATH.hu}?dept=men&service=men-haircut&staff=any&step=datetime`);
  await expectStep(page, "datetime");
  const first = page.locator('button.bk-day[aria-disabled="false"]').first();
  await expect(first).toBeVisible({ timeout: 20_000 });
  const d0 = (await first.getAttribute("data-date"))!;
  await first.focus();
  const active = () => page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.date ?? null);
  const plus = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
  await page.keyboard.press("ArrowRight");
  await expect.poll(active).toBe(plus(d0, 1));
  await page.keyboard.press("ArrowDown");
  await expect.poll(active).toBe(plus(d0, 8));
  await page.keyboard.press("ArrowUp");
  await expect.poll(active).toBe(plus(d0, 1));
  await page.keyboard.press("ArrowLeft");
  await expect.poll(active).toBe(d0);
  await page.keyboard.press("Enter");
  await expect(first).toHaveAttribute("aria-pressed", "true");
  const title = page.locator(".bk-slots-title");
  const t0 = await title.textContent();
  const second = page.locator('button.bk-day[aria-disabled="false"]').nth(1);
  await second.click();
  await expect(title).not.toHaveText(t0!);
  await expect(page.locator("button.bk-slot").first()).toBeVisible();
});

// ---------------------------------------------------------------------------------------------
// 5. Validation messages in every language.
// ---------------------------------------------------------------------------------------------
for (const loc of LOCALES) {
  test(`${loc}: details validation (empty name, phone formats)`, async ({ page }) => {
    const t = BOOKING[loc];
    await page.goto(`${BOOK_PATH[loc]}?dept=men&service=men-buzz&staff=any&step=datetime`);
    await pickSlot(page, { spread: 20 });
    await clickContinue(page, loc);
    await expectStep(page, "details");
    await clickContinue(page, loc);
    await expect(page.locator("#bk-name-err")).toHaveText(t.errors.required);
    await expect(page.locator("#bk-phone-err")).toHaveText(t.errors.required);
    await expect(page.locator("#bk-name")).toBeFocused();
    await page.locator("#bk-name").fill("A");
    await page.locator("#bk-phone").fill("abc 123");
    await clickContinue(page, loc);
    await expect(page.locator("#bk-name-err")).toHaveText(t.errors.too_short);
    await expect(page.locator("#bk-phone-err")).toHaveText(t.errors.invalid_phone);
    for (const bad of ["12", "064 12", "+381 64", "0641234567890123"]) {
      await page.locator("#bk-phone").fill(bad);
      await clickContinue(page, loc);
      await expect(page.locator("#bk-phone-err")).toHaveText(t.errors.invalid_phone);
    }
    await page.locator("#bk-email").fill("not-an-email");
    await clickContinue(page, loc);
    await expect(page.locator("#bk-email-err")).toHaveText(t.errors.invalid_email);
    await page.locator("#bk-email").fill("");
    await page.locator("#bk-name").fill("Petar Petrović");
    for (const good of ["+381 64 123 4567", "064 123 4567", "+36 30 123 4567", "06 30 123 4567", "00381641234567"]) {
      await page.locator("#bk-phone").fill(good);
      await expect(page.locator("#bk-phone-err")).toHaveCount(0);
    }
    await clickContinue(page, loc);
    await expectStep(page, "review");
    await expectNoOverflow(page);
  });
}

// ---------------------------------------------------------------------------------------------
// 6. Concurrency: two browsers, same slot → exactly one success; the other gets alternatives.
//    Double click → one booking.
// ---------------------------------------------------------------------------------------------
test("two clients submit the same slot at once → exactly one success, the other sees 'just taken'", async ({ browser }) => {
  const t = BOOKING.hu;
  const [ca, cb] = [await browser.newContext(), await browser.newContext()];
  await isolateIp(ca);
  await isolateIp(cb);
  const [pa, pb] = [await ca.newPage(), await cb.newPage()];
  await pa.goto(`${BOOK_PATH.hu}?dept=men&service=men-fade`);
  await expectStep(pa, "staff");
  const barber = (await pa.locator("button.bk-option .bk-option-title").nth(1).textContent())!.trim();
  const slot = await completeToReview(pa, "hu", { staff: barber, slot: { spread: 30 } });
  // Second client: same staff/date/time via the URL, then its own details.
  const staffId = new URL(pa.url()).searchParams.get("staff")!;
  await pb.goto(`${BOOK_PATH.hu}?dept=men&service=men-fade&staff=${staffId}&date=${slot.date}&time=${slot.time}&step=details`);
  await expectStep(pb, "details");
  await fillDetails(pb, { name: "Második Vendég", phone: uniquePhone() });
  await clickContinue(pb, "hu");
  await expectStep(pb, "review");

  await Promise.all([pa.getByRole("button", { name: t.review.submit }).click(), pb.getByRole("button", { name: t.review.submit }).click()]);
  const outcome = async (p: Page) => {
    const ok = p.getByTestId("booking-success");
    const taken = p.getByText(t.errors.slot_taken);
    await expect(ok.or(taken)).toBeVisible({ timeout: 20_000 });
    return (await ok.count()) > 0 ? "ok" : "taken";
  };
  const results = [await outcome(pa), await outcome(pb)].sort();
  expect(results).toEqual(["ok", "taken"]);
  const loser = (await pa.getByTestId("booking-success").count()) ? pb : pa;
  await expectStep(loser, "datetime");
  const chips = loser.locator(".bk-alert--error .bk-chip");
  expect(await chips.count()).toBeGreaterThan(0);
  await expect(chips.filter({ hasText: slot.time }).filter({ hasText: String(Number(slot.date.slice(8))) })).toHaveCount(0);
  // Picking an alternative and confirming works.
  await chips.first().click();
  await clickContinue(loser, "hu");
  await clickContinue(loser, "hu");
  await submitAndExpectSuccess(loser, "hu");
  await ca.close();
  await cb.close();
});

test("double click on submit creates one booking", async ({ page, request }) => {
  // A time when both barbers are free: one booking leaves it free for "first available", two would not.
  const from = new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10);
  const to = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const get = async (staff: string) =>
    ((await (await request.get(`/api/booking/availability?services=men-haircut&staff=${staff}&from=${from}&to=${to}`)).json()).days ?? []) as { date: string; times: string[] }[];
  const [b1, b2] = [await get("sample-barber-1"), await get("sample-barber-2")];
  const both = b1.flatMap((d) => d.times.filter((t) => b2.find((x) => x.date === d.date)?.times.includes(t)).map((t) => ({ date: d.date, time: t })));
  expect(both.length).toBeGreaterThan(0);
  const slot = both[Math.floor(Math.random() * both.length)];
  await page.goto(`${BOOK_PATH.en}?dept=men&service=men-haircut&staff=any&date=${slot.date}&time=${slot.time}&step=details`);
  await fillDetails(page, { name: "Double Click", phone: uniquePhone() });
  await clickContinue(page, "en");
  await expectStep(page, "review");
  await page.getByRole("button", { name: BOOKING.en.review.submit }).dblclick();
  await expect(page.getByTestId("booking-success")).toBeVisible({ timeout: 20_000 });
  const res = await request.get(`/api/booking/availability?services=men-haircut&staff=any&from=${slot.date}&to=${slot.date}`);
  const body = await res.json();
  expect(body.days.find((d: { date: string }) => d.date === slot.date)?.times ?? []).toContain(slot.time);
  // The public endpoint never exposes customer data.
  expect(JSON.stringify(body)).not.toMatch(/Double|\+381|phone|name|email/i);
});

// ---------------------------------------------------------------------------------------------
// 7. Not-connected mode (second server with BOOKING_DB=none).
// ---------------------------------------------------------------------------------------------
test("no database: the flow ends with the honest 'please call' notice, never a success", async ({ browser }) => {
  const base = process.env.NODB_BASE_URL;
  test.skip(!base, "NODB_BASE_URL not set");
  for (const loc of LOCALES) {
    const ctx = await browser.newContext({ baseURL: base });
    const page = await ctx.newPage();
    await page.goto(`${BOOK_PATH[loc]}?dept=men&service=men-haircut`);
    await completeToReview(page, loc, { staff: "any", slot: { spread: 10 } });
    await page.getByRole("button", { name: BOOKING[loc].review.submit }).click();
    await expect(page.getByTestId("booking-not-connected")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("booking-success")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(BOOKING[loc].notConnected.title);
    await expect(page.locator("a[href='tel:+38124554992']").first()).toContainText(SALON_PHONE_DISPLAY);
    await page.screenshot({ path: `/home/claude/valentino-shots/qa-b/not-connected-${loc}-${test.info().project.name}.png`, fullPage: true });
    await ctx.close();
  }
});

test("steps are announced and headings receive focus", async ({ page }) => {
  await page.goto(BOOK_PATH.hu);
  await page.locator("button.bk-dept").nth(1).click();
  await expectStep(page, "services");
  await expect(stepHeading(page)).toBeFocused();
  await expect(page.locator("[aria-current='step']")).toHaveCount(1);
});

// ---------------------------------------------------------------------------------------------
// Demo mode across instances: DEMO_B_URL = a second server (same build, separate process = separate in-memory
// PGlite). The presenter's booking travels in the signed vlt_demo_journal cookie and is replayed there.
// ---------------------------------------------------------------------------------------------
test("demo mode: a booking made on one instance is visible on a fresh instance (manage page, .ics, admin)", async ({ page, request }) => {
  const B = process.env.DEMO_B_URL;
  test.skip(process.env.E2E_DEMO !== "1" || !B, "needs E2E_DEMO=1 and DEMO_B_URL (second demo server)");
  const loc = "hu" as const;
  await page.goto(BOOK_PATH[loc]);
  await page.locator("button.bk-dept").first().click();
  await expectStep(page, "services");
  await page.locator("button.bk-option").first().click();
  await clickContinue(page, loc);
  const name = `Demo Útvonal ${Math.random().toString(36).slice(2, 6)}`;
  const chosen = await completeToReview(page, loc, { staff: "any", slot: { dayIndex: 2 }, name });
  const { managePath } = await submitAndExpectSuccess(page, loc);
  const journal = (await page.context().cookies()).find((c) => c.name === "vlt_demo_journal");
  expect(journal?.httpOnly).toBe(true);

  // Fresh instance: manage page by token.
  await page.goto(B + managePath);
  await expect(page.getByTestId("manage-status")).toHaveText(BOOKING[loc].manage.status.booked);
  await expect(page.locator("main")).toContainText(chosen.time);
  const token = managePath.split("/").pop()!;
  const ics = await page.request.get(`${B}/api/booking/ics/${token}`);
  expect(ics.status()).toBe(200);
  expect(parseIcs(await ics.text()).DTSTART).toBe(belgradeToUtcStamp(chosen.date, chosen.time));
  // Without the cookie the other instance does not know it (proves the journal did the work).
  const anon = await request.get(B + managePath, { headers: { cookie: "" } });
  expect(await anon.text()).toContain(BOOKING[loc].manage.notFoundTitle);

  // Fresh instance: admin day view shows it after one-click demo login.
  await page.goto(B + "/admin/login");
  await page.getByTestId("enter-demo").click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(`${B}/admin?view=day&date=${chosen.date}&staff=`);
  await expect(page.locator(".adm-appt", { hasText: name })).toBeVisible({ timeout: 15_000 });
});

export type { Loc };
