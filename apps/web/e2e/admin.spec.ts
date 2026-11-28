import { admin, expect, signIn, test } from "./fixtures";

/*
 * The admin panel in a browser (Phase 13): sign-in, the protected area, and an edit that must
 * reach the public website (admin → API → revalidation webhook → Next.js cache). Needs an
 * Owner account in the test database (E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD).
 */

test.describe("signed out", () => {
  test("the admin panel sends visitors to the sign-in page, and back afterwards", async ({ page }) => {
    await page.goto("/admin/site-blocks/footer");
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fsite-blocks%2Ffooter/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("a wrong password gets the same answer as an unknown account", async ({ page, errors }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill("nobody@metamax.test");
    await page.getByLabel("Password").fill("not the password at all");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Email or password is incorrect" })).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
    expect(errors).toEqual([]);
  });
});

test.describe("signed in", () => {
  test.skip(!admin.email || !admin.password, "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to run the admin tests");

  test("signs in, returns to the requested page and signs out", async ({ page, errors }) => {
    await signIn(page, "/admin/media");
    await expect(page).toHaveURL(/\/admin\/media$/);
    await expect(page.getByRole("heading", { name: "Media library" })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
    expect(errors).toEqual([]);
  });

  test("site blocks: one page per section, kept in the address", async ({ page, errors }) => {
    await signIn(page, "/admin/site-blocks");
    await expect(page).toHaveURL(/\/admin\/site-blocks\/header$/);
    const nav = page.getByRole("navigation", { name: "Site blocks" });
    await nav.getByRole("link", { name: /Footer/ }).click();
    await expect(page).toHaveURL(/\/admin\/site-blocks\/footer$/);
    await expect(nav.getByRole("link", { name: /Footer/ })).toHaveAttribute("aria-current", "page");
    await page.reload();
    await expect(page.getByRole("button", { name: "Save footer" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("an edited header button text appears on the website, and is put back", async ({ page, errors }) => {
    const label = `Talk to us ${Date.now() % 100000}`;
    await signIn(page, "/admin/site-blocks/header");
    const field = page.getByLabel("Header button text");
    const original = await field.inputValue();

    try {
      await field.fill(label);
      await expect(page.getByText("Unsaved changes")).toBeVisible();
      await page.getByRole("button", { name: "Save header" }).click();
      await expect(page.getByText("Unsaved changes")).toBeHidden();

      // The API tells the website to refresh; the public header shows the new text.
      await expect(async () => {
        await page.goto("/about");
        await expect(page.getByRole("banner").getByRole("link", { name: label })).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
    } finally {
      await page.goto("/admin/site-blocks/header");
      await page.getByLabel("Header button text").fill(original);
      await page.getByRole("button", { name: "Save header" }).click();
      await expect(page.getByText("Unsaved changes")).toBeHidden();
    }
    expect(errors).toEqual([]);
  });

  test("an image still in use offers “Delete anyway” at the top of its page", async ({ page, errors }) => {
    await signIn(page, "/admin/media");
    // Deleting a used image from its page is refused and explained; nothing is deleted here.
    const usedImage = page.locator('a[href^="/admin/media/0"]').first();
    await usedImage.click();
    await page.waitForURL(/\/admin\/media\/[0-9a-f-]{36}$/);
    const uses = page.getByRole("heading", { name: "Where it is used" });
    await expect(uses).toBeVisible();
    test.skip(await page.getByText("Nowhere on the website at the moment.").isVisible(), "the first image is not in use");

    await page.goto(`${page.url()}?notice=in-use`);
    const banner = page.getByRole("status").filter({ hasText: "Not deleted yet" });
    await expect(banner).toBeVisible();
    const isStylePhoto = await banner.getByText("a style always needs a photo").isVisible();
    if (!isStylePhoto) await expect(banner.getByRole("button", { name: "Delete anyway" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("image fields offer only their own section, and upload straight into it", async ({ page, errors }) => {
    // A small blue PNG (64 × 48), generated for the test.
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAfUlEQVRoge2SAQkAURSDlsRgl86oF2M8/sAAOhY+T5O6AQuwviK7kHdJ3YAFWF+RXci7pG7AAqyvyC7kXVI3YAHWV2QX8i6pG7AA6yuyC3mX1A1YgPUV2YW8S+oGLMD6iuxC3iV1AxZgfUV2Ie+SugELsL4iu5B3Sd2AxwN+9s4gxNMK+yQAAAAASUVORK5CYII=",
      "base64",
    );
    const description = `Test portrait ${Date.now()}`;

    await signIn(page, "/admin/content/team");
    await page.getByRole("link", { name: "Edit" }).first().click();
    await page.waitForURL(/\/admin\/content\/team\/[0-9a-f-]{36}$/);
    const portrait = page.getByRole("group", { name: /Portrait/ });

    // Upload in place: the new image is shown as the chosen one (not saved yet).
    await portrait.getByRole("button", { name: "Upload new image" }).click();
    await portrait.getByLabel("Image file").setInputFiles({ name: "portrait.png", mimeType: "image/png", buffer: png });
    await portrait.getByLabel("What the image shows").fill(description);
    await portrait.getByRole("button", { name: "Upload and use" }).click();
    await expect(portrait.getByText(description)).toBeVisible();

    // The Team chooser offers it…
    await portrait.getByRole("button", { name: "Choose from Team images" }).click();
    await expect(portrait.getByRole("button", { name: description })).toBeVisible();

    // …and the catalog never does: a new category's banner offers Catalog images only.
    await page.goto("/admin/catalog/new");
    const banner = page.getByRole("group", { name: /Banner image/ });
    await banner.getByRole("button", { name: "Choose from Catalog images" }).click();
    await banner.getByRole("searchbox").fill(description);
    await expect(banner.getByText("No image matches this search.")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("SEO: the check lists every page, and a page hidden from search engines gets noindex, then is shown again", async ({ page, request, errors }) => {
    await signIn(page, "/admin/seo");
    await expect(page).toHaveURL(/\/admin\/seo\/check$/);
    await expect(page.getByText("Listed by search engines")).toBeVisible();
    const about = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "About Us" }) });
    await about.getByRole("link", { name: /Edit page/ }).click();
    await page.waitForURL(/\/admin\/pages\/[0-9a-f-]{36}$/);

    const hide = page.getByLabel("Hide this page from search engines");
    const robots = async () => (await request.get("/about")).text().then((html) => /<meta name="robots" content="([^"]+)"/.exec(html)?.[1]);
    const inSitemap = async () => (await (await request.get("/sitemap.xml")).text()).includes("/about</loc>");
    const save = async () => {
      await hide.locator("xpath=ancestor::form").getByRole("button", { name: "Save" }).click();
      await expect(page.getByText("Saved.")).toBeVisible();
    };

    try {
      await hide.check();
      await save();
      await expect.poll(robots, { timeout: 30_000 }).toBe("noindex, follow");
      await expect.poll(inSitemap, { timeout: 30_000 }).toBe(false);
    } finally {
      await hide.uncheck();
      await save();
    }
    await expect.poll(robots, { timeout: 30_000 }).toBe("index, follow");
    await expect.poll(inSitemap, { timeout: 30_000 }).toBe(true);
    expect(errors).toEqual([]);
  });
});
