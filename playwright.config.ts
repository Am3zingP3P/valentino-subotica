import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.BASE_URL || "http://localhost:3000";
// Sandbox: a preinstalled Chromium can be used instead of Playwright's pinned build (PW_CHROMIUM_PATH=/path/to/chrome).
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure", launchOptions: executablePath ? { executablePath } : {} },
  projects: [
    { name: "desktop-1440", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "desktop-1920", use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } } },
    { name: "laptop-1280", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "tablet-1024", use: { ...devices["Desktop Chrome"], viewport: { width: 1024, height: 768 }, hasTouch: true } },
    { name: "tablet-768", use: { ...devices["iPad Mini"], browserName: "chromium" } },
    { name: "phone-430", use: { ...devices["iPhone 15 Pro Max"], browserName: "chromium" } },
    { name: "phone-390", use: { ...devices["iPhone 13"], browserName: "chromium" } },
    { name: "phone-360", use: { ...devices["Galaxy S9+"], browserName: "chromium" } },
    { name: "phone-320", use: { ...devices["iPhone SE"], browserName: "chromium", viewport: { width: 320, height: 568 } } },
  ],
});
