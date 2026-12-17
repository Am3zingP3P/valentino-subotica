/**
 * Staff admin, end to end (real server + database). Serial: later tests use data created by earlier ones.
 *
 *   BASE_URL=http://localhost:3202 ADMIN_SETUP_TOKEN=qa-setup-token npx playwright test tests/e2e/admin.spec.ts \
 *     --project=desktop-1440 --project=tablet-768 --project=phone-390 --project=phone-320
 *
 * Env: ADMIN_SETUP_TOKEN (the server's), ADMIN_EMAIL / ADMIN_PASSWORD (owner; created through /admin/setup on a
 * fresh database, otherwise must already exist). Each project creates its own reception + stylist users, so the
 * per-e-mail login rate limit (8 / 15 min) is only touched once per project for the owner.
 * Demo mode (BOOKING_DB=demo / production without DATABASE_URL): set E2E_DEMO=1 — the owner is the seeded demo
 * account (demo@example.com / valentino-demo), /admin/setup is closed and the cron route is a no-op.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  ADMIN,
  BOOKING,
  belgradeToday,
  bookOnline,
  findFreeSlot,
  freeTimes,
  isolateIp,
  uniquePhone,
} from "./helpers";

const A = ADMIN.hu;
const SETUP_TOKEN = process.env.ADMIN_SETUP_TOKEN ?? "qa-setup-token";
const DEMO = process.env.E2E_DEMO === "1";
const OWNER = {
  email: process.env.ADMIN_EMAIL ?? (DEMO ? "demo@example.com" : "owner@valentino.test"),
  password: process.env.ADMIN_PASSWORD ?? (DEMO ? "valentino-demo" : "owner-password-123"),
  name: "QA Owner",
};
const run = Math.random().toString(36).slice(2, 8);

test.describe.configure({ mode: "serial" });

let owner: { context: BrowserContext; page: Page };
const users = {
  reception: { email: `reception-${run}@valentino.test`, password: "reception-pass-123", name: "QA Recepció" },
  stylist: { email: `stylist-${run}@valentino.test`, password: "stylist-pass-1234", name: "QA Fodrász", staffId: "sample-barber-1" },
};

async function newIsolatedContext(browser: Browser) {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  await isolateIp(context);
  return context;
}

async function login(page: Page, email: string, password: string) {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  await page.locator("form:has(input[name=password]) button[type=submit]").click();
}

async function openAppointment(page: Page, date: string, name: string) {
  await page.goto(`/admin?view=day&date=${date}&staff=`);
  const appt = page.locator(".adm-appt", { hasText: name });
  await expect(appt).toBeVisible({ timeout: 15_000 });
  await appt.click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  return drawer;
}

test.afterAll(async () => {
  await owner?.context.close();
});

// ---------------------------------------------------------------------------------------------
test("signed out: /admin redirects to the login page; admin routes refuse", async ({ page, request }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await page.goto("/admin/services");
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect((await request.get(`/api/admin/export?from=${belgradeToday()}&to=${belgradeToday(7)}`)).status()).toBe(401);
  if (DEMO) {
    // Demo mode: the reminder cron is a no-op (no secret needed, nothing is ever sent).
    const cron = await request.get("/api/cron/reminders");
    expect(cron.status()).toBe(200);
    expect(await cron.json()).toMatchObject({ skipped: "demo mode", sent: 0 });
  } else {
    expect((await request.get("/api/cron/reminders")).status()).toBe(401);
    expect((await request.get("/api/cron/reminders", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  }
});

test("demo mode: login shows the demo access panel; one click enters the admin with the demo ribbon", async ({ browser }) => {
  test.skip(!DEMO, "demo mode only");
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  await page.goto("/admin/login");
  await expect(page.getByTestId("demo-notice")).toBeVisible();
  await expect(page.getByText("demo@example.com")).toBeVisible();
  await page.getByTestId("enter-demo").click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId("demo-notice")).toContainText(A.demo.label);
  await expect(page.locator(".adm-appt").first()).toBeVisible({ timeout: 15_000 });
  await context.close();
});

test("setup: wrong token refused; right token creates the owner once, then the page is closed", async ({ browser }) => {
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  const fill = async (token: string) => {
    await page.goto("/admin/setup");
    await page.locator("input[name=token]").fill(token);
    await page.locator("input[name=name]").fill(OWNER.name);
    await page.locator("input[name=email]").fill(OWNER.email);
    await page.locator("input[name=password]").fill(OWNER.password);
    await page.locator("form:has(input[name=password]) button[type=submit]").click();
  };
  await page.goto("/admin/setup");
  const closed = page.getByText(A.setup.alreadyDone);
  if (!(await closed.isVisible())) {
    await fill("definitely-wrong-token");
    await expect(page.getByText(A.setup.invalidToken)).toBeVisible();
    await fill(SETUP_TOKEN);
    await expect(page.getByText(A.setup.done)).toBeVisible();
    await page.goto("/admin/setup");
  }
  // Once an owner exists the form is gone (and the server action refuses anyway).
  await expect(closed).toBeVisible();
  await expect(page.locator("input[name=token]")).toHaveCount(0);
  await context.close();
});

test("owner signs in; session cookie is httpOnly + SameSite=Lax", async ({ browser }) => {
  // Reuse a still-valid owner session from an earlier run/project (the login limit is 8 per e-mail per 15 min).
  const stateFile = path.join(os.tmpdir(), `valentino-e2e-owner-${createHash("sha256").update(String(test.info().project.use.baseURL)).digest("hex").slice(0, 12)}.json`);
  let context = await browser.newContext({ baseURL: test.info().project.use.baseURL, ...(fs.existsSync(stateFile) ? { storageState: stateFile } : {}) });
  await isolateIp(context);
  let page = await context.newPage();
  await page.goto("/admin");
  if (!/\/admin$/.test(page.url())) {
    await context.close();
    context = await newIsolatedContext(browser);
    page = await context.newPage();
    await login(page, OWNER.email, OWNER.password);
  }
  await expect(page).toHaveURL(/\/admin$/);
  await context.storageState({ path: stateFile });
  await expect(page.locator(".adm-nav")).toContainText(A.nav.services);
  const cookie = (await context.cookies()).find((c) => c.name === "vlt_admin")!;
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.sameSite).toBe("Lax");
  page.on("dialog", (d) => d.accept().catch(() => {}));
  owner = { context, page };
});

test("owner creates reception and stylist users", async () => {
  const { page } = owner;
  await page.goto("/admin/users");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: A.users.create }) });
  for (const [role, u] of Object.entries(users) as [keyof typeof users, (typeof users)[keyof typeof users]][]) {
    await form.getByLabel(A.users.name).fill(u.name);
    await form.getByLabel(A.users.email).fill(u.email);
    await form.getByLabel(A.users.role).selectOption(role);
    if ("staffId" in u) await form.getByLabel(A.users.staff).selectOption(u.staffId);
    await form.getByLabel(A.users.password).fill(u.password);
    await form.getByRole("button", { name: A.users.create }).click();
    await expect(form.getByText(A.common.saved)).toBeVisible();
  }
  await page.reload();
  await expect(page.locator("main")).toContainText(users.reception.email);
  await expect(page.locator("main")).toContainText(users.stylist.email);
});

test("login: wrong password refused, right password works; rate limit per e-mail", async ({ browser }) => {
  const context = await newIsolatedContext(browser);
  const page = await context.newPage();
  await login(page, users.reception.email, "wrong-password-1");
  await expect(page.getByText(A.login.invalid)).toBeVisible();
  await login(page, users.reception.email, users.reception.password);
  await expect(page).toHaveURL(/\/admin$/);
  await context.close();

  const c2 = await newIsolatedContext(browser);
  const p2 = await c2.newPage();
  const victim = `nobody-${run}@valentino.test`;
  for (let i = 0; i < 8; i++) {
    await login(p2, victim, `wrong-${i}-password`);
    await expect(p2.getByText(A.login.invalid)).toBeVisible();
  }
  await login(p2, victim, "wrong-9-password");
  await expect(p2.getByText(A.errors.rate_limited)).toBeVisible();
  await c2.close();
});

// ---------------------------------------------------------------------------------------------
test("online bookings appear in day/week/month; status changes persist and free the slot", async ({ browser, request }) => {
  const { page } = owner;
  const pub = await newIsolatedContext(browser);
  const pp = await pub.newPage();
  const staffId = "sample-barber-2";
  const slot = await findFreeSlot(request, { services: ["men-haircut"], staff: staffId, fromOffset: 5 });
  const name = `Naptár Teszt ${run}`;
  await bookOnline(pp, { dept: "men", services: ["men-haircut"], staffId, date: slot.date, time: slot.time, name });
  expect(await freeTimes(request, ["men-haircut"], staffId, slot.date)).not.toContain(slot.time);

  // Day view.
  const drawer = await openAppointment(page, slot.date, name);
  await expect(drawer).toContainText(A.drawer.sourceOnline);
  // Arrived → completed (persisted).
  await drawer.getByRole("button", { name: A.statusAction.arrived }).click();
  await expect(drawer.getByText(A.drawer.updated)).toBeVisible();
  await page.reload();
  const d2 = await openAppointment(page, slot.date, name);
  await expect(d2).toContainText(A.status.arrived);
  await d2.getByRole("button", { name: A.statusAction.completed }).click();
  await expect(d2.getByText(A.drawer.updated)).toBeVisible();
  // Completed still blocks the chair.
  expect(await freeTimes(request, ["men-haircut"], staffId, slot.date)).not.toContain(slot.time);

  // Week and month views.
  await page.goto(`/admin?view=week&date=${slot.date}`);
  await expect(page.locator(".adm-week-item", { hasText: name })).toBeVisible();
  await page.goto(`/admin?view=month&date=${slot.date}`);
  await expect(page.locator(`.adm-month a[href*='date=${slot.date}']`)).toContainText(/\d+ foglalás/);

  // No-show and cancel free the slot.
  for (const status of ["no_show", "cancelled"] as const) {
    const s2 = await findFreeSlot(request, { services: ["men-haircut"], staff: staffId, fromOffset: 8 });
    const n2 = `Státusz ${status} ${run}`;
    await bookOnline(pp, { dept: "men", services: ["men-haircut"], staffId, date: s2.date, time: s2.time, name: n2 });
    expect(await freeTimes(request, ["men-haircut"], staffId, s2.date)).not.toContain(s2.time);
    const d = await openAppointment(page, s2.date, n2);
    await d.getByRole("button", { name: A.statusAction[status] }).click();
    await expect(d.getByText(A.drawer.updated)).toBeVisible();
    await expect.poll(() => freeTimes(request, ["men-haircut"], staffId, s2.date)).toContain(s2.time);
  }
  await pub.close();
});

test("manual phone booking with conflict detection", async ({ request }) => {
  const { page } = owner;
  const staffId = "sample-barber-1";
  const slot = await findFreeSlot(request, { services: ["men-buzz"], staff: staffId, fromOffset: 10 });
  const fillForm = async (name: string, time: string) => {
    await page.goto(`/admin/new?date=${slot.date}`);
    await page.getByRole("button", { name: /Férfi/ }).first().click();
    await page.locator(".adm-chip", { hasText: "Gépi" }).first().click();
    await page.getByLabel(A.newBooking.staff).selectOption(staffId);
    await page.getByLabel(A.newBooking.date).fill(slot.date);
    await page.getByLabel(A.newBooking.customTime).fill(time);
    await page.getByLabel(A.newBooking.phone).fill(uniquePhone());
    await page.getByLabel(A.newBooking.name).fill(name);
    await page.getByRole("button", { name: A.newBooking.submit }).click();
  };
  await fillForm(`Telefonos ${run}`, slot.time);
  await expect(page.getByText(A.newBooking.success)).toBeVisible();
  expect(await freeTimes(request, ["men-buzz"], staffId, slot.date)).not.toContain(slot.time);
  await fillForm(`Ütköző ${run}`, slot.time);
  await expect(page.getByText(A.errors.conflict)).toBeVisible();
  // Customers + history.
  await page.goto(`/admin/customers?q=${encodeURIComponent(`Telefonos ${run}`)}`);
  await page.getByRole("link", { name: `Telefonos ${run}` }).first().click();
  await expect(page.locator("main")).toContainText(A.customers.history);
  await expect(page.locator("main")).toContainText(/Gépi/);
});

test("services: create in 3 languages, change price/duration, deactivate → gone from public booking", async ({ browser }) => {
  const { page } = owner;
  const names = { hu: `QA hajmosás ${run}`, sr: `QA pranje ${run}`, en: `QA wash ${run}` };
  await page.goto("/admin/services");
  await page.getByRole("link", { name: A.services.new }).click();
  const langs = page.locator("fieldset").filter({ hasText: A.services.name }).first();
  await expect(async () => {
    for (const l of ["hu", "sr", "en"] as const) await langs.getByLabel(A.services.lang[l]).fill(names[l]);
    for (const l of ["hu", "sr", "en"] as const) await expect(langs.getByLabel(A.services.lang[l])).toHaveValue(names[l], { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await page.getByLabel(A.services.duration).fill("25");
  await page.getByLabel(A.services.price, { exact: false }).first().fill("900");
  await page.locator("label.adm-check", { hasText: "Barber 1" }).or(page.locator("label.adm-check").filter({ hasText: /1$/ })).first().check();
  await page.getByRole("button", { name: A.common.save }).click();
  await expect(page).toHaveURL(/\/admin\/services\/men-/, { timeout: 15_000 });

  const pub = await newIsolatedContext(browser);
  const pp = await pub.newPage();
  const check = async (loc: "hu" | "sr" | "en", text: RegExp | null) => {
    await pp.goto(`/${loc}/${loc === "hu" ? "foglalas" : loc === "sr" ? "zakazivanje" : "book"}?dept=men`);
    const item = pp.locator("button.bk-option", { hasText: names[loc] });
    if (text) await expect(item).toContainText(text);
    else await expect(item).toHaveCount(0);
  };
  await check("hu", /900\sRSD/);
  await check("sr", /900\sRSD/);
  await check("en", /25\smin/);

  await page.getByLabel(A.services.price, { exact: false }).first().fill("1100");
  await page.getByLabel(A.services.duration).fill("35");
  await page.getByRole("button", { name: A.common.save }).click();
  await expect(page.getByText(A.common.saved)).toBeVisible();
  await check("en", /1,100\sRSD/);
  await check("hu", /35\sperc/);

  await page.locator("label.adm-check", { hasText: A.services.active }).locator("input").uncheck();
  await page.getByRole("button", { name: A.common.save }).click();
  await expect(page.getByText(A.common.saved)).toBeVisible();
  await check("hu", null);
  await check("en", null);
  await pub.close();
});

test("staff time off and weekly hours change availability", async ({ request }) => {
  const { page } = owner;
  const staffId = "sample-barber-2";
  const date = (await findFreeSlot(request, { services: ["men-haircut"], staff: staffId, fromOffset: 15, pick: "first" })).date;
  await page.goto(`/admin/staff/${staffId}`);
  const card = page.locator(".adm-card").filter({ hasText: A.staff.addTimeOff });
  await card.getByLabel(A.staff.from, { exact: true }).first().fill(date);
  await card.locator("input[type=time]").first().fill("00:00");
  await card.getByLabel(A.staff.to, { exact: true }).first().fill(date);
  await card.locator("input[type=time]").nth(1).fill("23:55");
  await card.getByRole("button", { name: A.staff.addTimeOff }).click();
  await expect(card.getByText(A.common.saved)).toBeVisible();
  await expect.poll(() => freeTimes(request, ["men-haircut"], staffId, date)).toEqual([]);
  // Ours is the latest upcoming entry (demo mode seeds an earlier one for this barber).
  await card.getByRole("button", { name: A.common.delete }).last().click();
  await expect.poll(async () => (await freeTimes(request, ["men-haircut"], staffId, date)).length).toBeGreaterThan(0);

  // Weekly hours: Saturday off for this barber, then back on.
  const sat = (() => {
    for (let i = 3; i < 14; i++) {
      const d = belgradeToday(i);
      if (new Date(d + "T12:00:00Z").getUTCDay() === 6) return d;
    }
    return belgradeToday(7);
  })();
  const hours = page.locator("form").filter({ has: page.getByRole("button", { name: A.staff.saveHours }) });
  const satBox = hours.locator("fieldset").nth(5).locator("label.adm-check input");
  await satBox.uncheck();
  await hours.getByRole("button", { name: A.staff.saveHours }).click();
  await expect(hours.getByText(A.common.saved)).toBeVisible();
  await expect.poll(() => freeTimes(request, ["men-haircut"], staffId, sat)).toEqual([]);
  await page.reload();
  await page.locator("form").filter({ has: page.getByRole("button", { name: A.staff.saveHours }) }).locator("fieldset").nth(5).locator("label.adm-check input").check();
  await page.getByRole("button", { name: A.staff.saveHours }).click();
  await expect.poll(async () => (await freeTimes(request, ["men-haircut"], staffId, sat)).length).toBeGreaterThan(0);
});

test("closures and special hours override the weekly hours", async ({ request }) => {
  const { page } = owner;
  const date = belgradeToday(40);
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: A.closures.add }) });
  await page.goto("/admin/closures");
  await form.getByLabel(A.closures.date).fill(date);
  await form.getByLabel(A.closures.type).selectOption("special");
  await form.getByLabel(A.closures.open).fill("10:00");
  await form.getByLabel(A.closures.close).fill("12:00");
  await form.getByRole("button", { name: A.closures.add }).click();
  await expect(form.getByText(A.common.saved)).toBeVisible();
  const times = await freeTimes(request, ["men-haircut"], "any", date);
  if (times.length) {
    expect(times[0] >= "10:00").toBe(true);
    expect(times[times.length - 1] <= "11:30").toBe(true);
  }
  await page.reload();
  await form.getByLabel(A.closures.date).fill(date);
  await form.getByLabel(A.closures.type).selectOption("closed");
  await form.getByRole("button", { name: A.closures.add }).click();
  await expect(form.getByText(A.common.saved)).toBeVisible();
  await expect.poll(() => freeTimes(request, ["men-haircut"], "any", date)).toEqual([]);
  await page.reload();
  const label = new Intl.DateTimeFormat("hu-HU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z"));
  await page.locator("tr", { hasText: label }).getByRole("button", { name: A.common.delete }).click();
  await expect(page.locator("tr", { hasText: label })).toHaveCount(0);
  await expect.poll(async () => (await freeTimes(request, ["men-haircut"], "any", date)).length).toBeGreaterThan(0);
});

test("CSV export escapes formula injection; audit log records changes", async ({ browser, request }) => {
  const { page, context } = owner;
  const pub = await newIsolatedContext(browser);
  const pp = await pub.newPage();
  const slot = await findFreeSlot(request, { services: ["men-beard"], staff: "sample-barber-1", fromOffset: 20 });
  const evil = `=HYPERLINK("http://x.test","QA${run}")`;
  await bookOnline(pp, { dept: "men", services: ["men-beard"], staffId: "sample-barber-1", date: slot.date, time: slot.time, name: evil });
  await pub.close();
  const res = await context.request.get(`/api/admin/export?from=${slot.date}&to=${slot.date}`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const csv = await res.text();
  expect(csv).toContain(`"'=HYPERLINK(""http://x.test"",""QA${run}"")"`);
  expect(csv).not.toMatch(/(^|,)=HYPERLINK/m);
  await page.goto("/admin/audit");
  for (const action of ["export.csv", "appointment.create", "appointment.status", "service.update", "auth.login", "user.create"]) {
    await expect(page.locator("main")).toContainText(action);
  }
});

test("roles: stylist and reception are limited on the server, not only in the menu", async ({ browser }) => {
  // Record a real Server Action request from the owner (saveService) to replay with weaker sessions.
  const { page } = owner;
  await page.goto("/admin/services");
  await page.locator("a[href^='/admin/services/men-']").first().click();
  const reqPromise = page.waitForRequest((r) => r.method() === "POST" && !!r.headers()["next-action"]);
  await page.getByRole("button", { name: A.common.save }).click();
  const recorded = await reqPromise;
  const actionUrl = recorded.url();
  const actionHeaders = { "next-action": recorded.headers()["next-action"], "content-type": recorded.headers()["content-type"] ?? "text/plain;charset=UTF-8", accept: "text/x-component", origin: new URL(actionUrl).origin };
  const actionBody = recorded.postData() ?? "";

  for (const role of ["stylist", "reception"] as const) {
    const u = users[role];
    const context = await newIsolatedContext(browser);
    const p = await context.newPage();
    await login(p, u.email, u.password);
    await expect(p).toHaveURL(/\/admin$/);
    const nav = p.locator(".adm-nav");
    await expect(nav).not.toContainText(A.nav.services);
    await expect(nav).not.toContainText(A.nav.users);
    await p.goto("/admin/services");
    await expect(p).toHaveURL(/denied=1/);
    await expect(p.getByText(A.calendar.denied)).toBeVisible();
    await p.goto("/admin/users");
    await expect(p).toHaveURL(/denied=1/);
    const exp = await context.request.get(`/api/admin/export?from=${belgradeToday()}&to=${belgradeToday(7)}`);
    expect(exp.status()).toBe(role === "stylist" ? 403 : 200);
    const replay = await context.request.post(actionUrl, { headers: actionHeaders, data: actionBody });
    expect(await replay.text()).toContain("forbidden");
    if (role === "stylist") {
      await p.goto("/admin/customers");
      await expect(p).toHaveURL(/denied=1/);
      await p.goto("/admin/staff/sample-barber-2");
      await expect(p).toHaveURL(/denied=1/);
    }
    await context.close();
  }
  // Same replay without any session: unauthenticated.
  const anon = await newIsolatedContext(browser);
  const r = await anon.request.post(actionUrl, { headers: actionHeaders, data: actionBody });
  expect(await r.text()).toContain("unauthenticated");
  await anon.close();
});

test("cancellation window: a booking moved to within 12 h can no longer be changed online", async ({ browser, request }) => {
  const { page } = owner;
  const pub = await newIsolatedContext(browser);
  const pp = await pub.newPage();
  const staffId = "sample-barber-2";
  const slot = await findFreeSlot(request, { services: ["men-buzz"], staff: staffId, fromOffset: 25 });
  const name = `Ablak Teszt ${run}`;
  const { managePath } = await bookOnline(pp, { dept: "men", services: ["men-buzz"], staffId, date: slot.date, time: slot.time, name });
  // Staff move it to ~3 hours from now (admin moves ignore working hours, but never overlap).
  const fmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  let time = "";
  let dateOpened = slot.date;
  for (let attempt = 0; attempt < 6 && !time; attempt++) {
    const [d, hm] = fmt.format(new Date(Date.now() + (3 * 60 + attempt * 25) * 60_000)).split(" ");
    const candidate = `${hm.slice(0, 2)}:${String(Math.floor(Number(hm.slice(3)) / 5) * 5).padStart(2, "0")}`;
    const drawer = await openAppointment(page, dateOpened, name);
    await drawer.getByLabel(A.drawer.date).fill(d);
    await drawer.getByLabel(A.drawer.time).fill(candidate);
    await drawer.getByRole("button", { name: A.drawer.move }).click();
    // The drawer closes when the appointment leaves the shown day; a conflict keeps it open with an error.
    const conflict = drawer.getByText(A.errors.conflict);
    const moved = await conflict.waitFor({ timeout: 2500 }).then(() => false, () => true);
    if (moved) {
      time = candidate;
      dateOpened = d;
    }
  }
  expect(time).not.toBe("");
  await pp.goto(managePath);
  await expect(pp.locator("main")).toContainText(time);
  await expect(pp.getByText(BOOKING.hu.manage.tooLate.split("{hours}")[0].trim()).first()).toBeVisible();
  await expect(pp.getByRole("button", { name: BOOKING.hu.manage.cancel })).toHaveCount(0);
  await expect(pp.getByRole("button", { name: BOOKING.hu.manage.reschedule })).toHaveCount(0);
  await expect(pp.locator(".bk-alert a[href='tel:+38124554992']")).toBeVisible();
  await pub.close();
});

test("admin language switch HU → SR → EN → HU", async () => {
  const { page } = owner;
  await page.goto("/admin");
  for (const [loc, label] of [["sr", ADMIN.sr.nav.calendar], ["en", ADMIN.en.nav.calendar], ["hu", ADMIN.hu.nav.calendar]] as const) {
    await page.locator("#adm-lang").selectOption(loc);
    await expect(page.locator(".adm-nav")).toContainText(label);
    await expect(page.locator("html")).toHaveAttribute("lang", loc === "sr" ? /sr/ : loc);
  }
});

test("password change signs out other sessions; logout ends the session", async ({ browser }) => {
  const u = users.reception;
  const c1 = await newIsolatedContext(browser);
  const c2 = await newIsolatedContext(browser);
  const p1 = await c1.newPage();
  const p2 = await c2.newPage();
  await login(p1, u.email, u.password);
  await login(p2, u.email, u.password);
  await expect(p2).toHaveURL(/\/admin$/);
  await p1.goto("/admin/account");
  const newPw = "reception-new-pass-456";
  await p1.getByLabel(A.account.newPassword).fill(newPw);
  await p1.getByRole("button", { name: A.common.save }).click();
  await expect(p1.getByText(A.account.saved)).toBeVisible();
  await p2.goto("/admin");
  await expect(p2).toHaveURL(/\/admin\/login$/);
  await p1.goto("/admin");
  await expect(p1).toHaveURL(/\/admin$/);
  // Tampered cookie → signed out.
  const cookies = await c1.cookies();
  const session = cookies.find((c) => c.name === "vlt_admin")!;
  await c2.addCookies([{ ...session, value: session.value.slice(0, -3) + "abc" }]);
  await p2.goto("/admin");
  await expect(p2).toHaveURL(/\/admin\/login$/);
  // Logout revokes the session on the server: the old cookie no longer works anywhere.
  const before = (await c1.cookies()).find((c) => c.name === "vlt_admin")!;
  await p1.getByRole("button", { name: A.nav.logout }).click();
  await expect(p1).toHaveURL(/\/admin\/login$/);
  await p1.goto("/admin");
  await expect(p1).toHaveURL(/\/admin\/login$/);
  await c2.addCookies([before]);
  await p2.goto("/admin");
  await expect(p2).toHaveURL(/\/admin\/login$/);
  users.reception.password = newPw;
  await c1.close();
  await c2.close();
});
