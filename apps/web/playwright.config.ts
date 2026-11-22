import { defineConfig, devices } from "@playwright/test";

/*
 * Browser tests (Phase 13): the real website and admin panel in a browser, against a running
 * stack (Next.js + API + a seeded test database). The servers are started separately — locally
 * by hand, in CI by .github/workflows/e2e.yml — so the same tests run against `next dev`,
 * `next start` or a Docker Compose stack.
 *
 *   E2E_BASE_URL        website address (default http://localhost:3000)
 *   E2E_ADMIN_EMAIL     an Owner account in the test database (admin tests are skipped without it)
 *   E2E_ADMIN_PASSWORD  its password
 *   PW_CHANNEL          use an installed browser, e.g. "chrome" (default: Playwright's Chromium)
 *
 * The tests change content (and change it back); never point them at production.
 */
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  // The admin tests edit shared content; one worker keeps them from racing each other.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Visitors who prefer reduced motion skip the intro screen and animations: steadier tests.
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel }, grep: /@mobile/ },
  ],
});
