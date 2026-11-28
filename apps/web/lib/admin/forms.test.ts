import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));

const { ApiError } = await import("@/lib/api/client");
const { apiErrorToForm, parseFields } = await import("./content-forms");
const { fields } = await import("./form-state");
const { safeNextPath } = await import("./session");

const form = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(entries)) data.set(k, v);
  return data;
};

describe("admin form helpers", () => {
  it("map API errors to a form message and per-field errors", () => {
    const values = { title: "x" };
    const invalid = new ApiError(422, { code: "VALIDATION_FAILED", message: "Invalid.", details: [{ path: "title", message: "Required." }] });
    expect(apiErrorToForm(invalid, values)).toEqual({ status: "error", message: "Please review the highlighted fields.", errors: { title: "Required." }, values });
    expect(apiErrorToForm(new ApiError(403, { code: "FORBIDDEN", message: "No." })).message).toBe("You do not have permission to do this.");
    expect(apiErrorToForm(new ApiError(404, { code: "NOT_FOUND", message: "No." })).message).toMatch(/no longer exists/);
    expect(apiErrorToForm(new ApiError(409, { code: "ORDER_MISMATCH", message: "The list changed." })).message).toBe("The list changed.");
    // Server errors never show the API's own text.
    expect(apiErrorToForm(new ApiError(503, { code: "API_UNREACHABLE", message: "connect ECONNREFUSED 10.0.0.2" })).message).toMatch(/temporarily unavailable/);
  });

  it("convert submitted fields to an API body by kind", () => {
    const { body, values } = parseFields(
      [
        { name: "title", label: "Title", kind: "text" },
        { name: "points", label: "Points", kind: "lines" },
        { name: "featured", label: "Featured", kind: "boolean" },
        { name: "value", label: "Value", kind: "number" },
        { name: "imageId", label: "Image", kind: "image" },
        { name: "email", label: "E-mail", kind: "email", optional: true },
      ],
      form({ title: "  Testing labs ", points: "ISO 17025\r\n\r\n  OEKO-TEX \n", featured: "on", value: "98,5", imageId: "", email: "" }),
      "create",
    );
    expect(body).toEqual({ title: "Testing labs", points: ["ISO 17025", "OEKO-TEX"], featured: true, value: 98.5, imageId: null, email: null });
    expect(values.points).toBe("ISO 17025\r\n\r\n  OEKO-TEX \n");
  });

  it("send an emptied number on update so the API can say it is required", () => {
    const update = parseFields([{ name: "value", label: "Value", kind: "number" }], form({ value: "" }), "update");
    expect(Number.isNaN(update.body.value)).toBe(true);
    expect(parseFields([{ name: "value", label: "Value", kind: "number" }], form({ value: "" }), "create").body).toEqual({});
  });

  it("trim text fields but keep spaces in passwords", () => {
    expect(fields(form({ name: "  Anna ", newPassword: "  spaced out  " }), ["name", "newPassword", "missing"] as const)).toEqual({
      name: "Anna",
      newPassword: "  spaced out  ",
      missing: "",
    });
  });
});

describe("safeNextPath (where to go after sign-in)", () => {
  it.each([
    ["/admin", "/admin"],
    ["/admin/pages/123?tab=seo", "/admin/pages/123?tab=seo"],
    ["/admin?x=1", "/admin?x=1"],
    ["/admin/site-blocks/footer", "/admin/site-blocks/footer"],
  ])("keeps %s", (input, expected) => expect(safeNextPath(input)).toBe(expected));

  it.each([
    [null],
    [""],
    ["https://evil.example/admin"],
    ["//evil.example"],
    ["/admin//evil.example"],
    ["/admin/\\evil.example"],
    ["/administrator"],
    ["/admin\\@evil.example"],
    ["/admin/login"],
    ["/admin/login?next=/admin"],
    ["/contact"],
  ])("refuses %s (goes to /admin)", (input) => expect(safeNextPath(input)).toBe("/admin"));

  it("opens the first section of Site blocks and SEO for their bare address (it has no page of its own)", () => {
    expect(safeNextPath("/admin/site-blocks")).toBe("/admin/site-blocks/header");
    expect(safeNextPath("/admin/site-blocks/?a=1")).toBe("/admin/site-blocks/header?a=1");
    expect(safeNextPath("/admin/seo")).toBe("/admin/seo/check");
    expect(safeNextPath("/admin/pages")).toBe("/admin/pages");
  });
});
