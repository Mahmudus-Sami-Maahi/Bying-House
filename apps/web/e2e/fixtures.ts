import { test as base, expect, type Page } from "@playwright/test";

/*
 * Shared setup for the browser tests: every page's uncaught errors and console errors are
 * collected and must be empty when the test ends, so a section that silently fails to render
 * ("… could not be shown and was left out") fails the test instead of passing unnoticed.
 */

/** Console messages that are expected and harmless. */
const IGNORED = [
  /Download the React DevTools/,
  // Next.js dev server: hot-reload socket and the dev overlay.
  /\[HMR\]|webpack-hmr|_next\/hmr|\[Fast Refresh\]/,
];

export const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = message.text();
      const where = message.location().url;
      if (!IGNORED.some((re) => re.test(text))) errors.push(`console: ${text}${where ? ` (${where})` : ""}`);
    });
    await provide(errors);
    expect(errors, "no errors in the browser").toEqual([]);
  },
});

export { expect };

export const admin = {
  email: process.env.E2E_ADMIN_EMAIL ?? "",
  password: process.env.E2E_ADMIN_PASSWORD ?? "",
};

/** Signs in through the real login form. */
export async function signIn(page: Page, next = "/admin"): Promise<void> {
  await page.goto(`/admin/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/admin/login"));
}
