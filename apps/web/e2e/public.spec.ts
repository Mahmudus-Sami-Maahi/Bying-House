import { expect, test } from "./fixtures";

/*
 * The public website (Phase 13): every main page renders from the CMS with its heading and
 * without browser errors; unknown addresses get a real 404; security headers are sent.
 */

const PAGES = [
  { path: "/", heading: /./ },
  { path: "/about", heading: /trust/i },
  { path: "/services", heading: /./ },
  { path: "/products", heading: /./ },
  { path: "/manufacturing", heading: /./ },
  { path: "/sustainability", heading: /./ },
  { path: "/custom-design", heading: /./ },
  { path: "/partnerships", heading: /./ },
  { path: "/managing-director", heading: /./ },
  { path: "/contact", heading: /./ },
];

for (const { path, heading } of PAGES) {
  test(`${path} renders with its heading, header and footer`, async ({ page, errors }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText(heading);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeAttached();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page).toHaveTitle(/MetaMax/);
    expect(errors).toEqual([]);
  });
}

test("a product category page lists its styles", async ({ page, errors }) => {
  await page.goto("/products");
  const first = page.locator('a[href^="/products/"]').first();
  const href = await first.getAttribute("href");
  expect(href).toMatch(/^\/products\/[a-z0-9-]+$/);
  const response = await page.goto(href!);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("unknown addresses answer 404 with the not-found page", async ({ page }) => {
  for (const path of ["/no-such-page", "/products/no-such-category"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  }
});

test("pages are sent with the security headers", async ({ request }) => {
  const response = await request.get("/about");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers).not.toHaveProperty("x-powered-by");
});

test("the mobile menu opens, lists the pages and closes with Escape @mobile", async ({ page, errors }) => {
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Open menu" });
  test.skip(!(await toggle.isVisible()), "desktop layout: the menu is always visible");
  await toggle.click();
  const menu = page.getByRole("navigation", { name: "Mobile" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("link", { name: /about/i }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  expect(errors).toEqual([]);
});
