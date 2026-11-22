import { expect, test } from "./fixtures";

/*
 * The inquiry form (Phase 13): checked in the browser first, then stored by the API. The test
 * database's API sends e-mail to files (MAIL_TRANSPORT=file), never to a real mailbox.
 */

test("refuses an incomplete inquiry and names the fields @mobile", async ({ page, errors }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Request a quotation" }).last().click();
  await expect(page.getByRole("status").filter({ hasText: /review the highlighted fields/ })).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveAttribute("aria-invalid", "true");
  expect(errors).toEqual([]);
});

test("sends a quotation request and thanks the visitor by name", async ({ page, errors }) => {
  await page.goto("/contact");
  await page.getByLabel("Full name").fill("Playwright Buyer");
  await page.getByLabel("Company / brand").fill("Browser Tests Ltd");
  await page.getByLabel("Business email").fill("buyer@example.com");
  await page.getByLabel("Country").fill("Germany");
  await page.getByLabel("Project details").fill("We need 3,000 cotton tees in two colours for spring delivery.");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Request a quotation" }).last().click();
  await expect(page.getByRole("status").filter({ hasText: "Thank you, Playwright." })).toBeVisible();
  expect(errors).toEqual([]);
});
