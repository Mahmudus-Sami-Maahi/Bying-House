import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * The server-side API client (lib/api/client.ts): how it calls the API, what it forwards, how it
 * reports failures, and the last-good-copy fallback of public reads (Phase 11).
 */

const requestHeaders = new Headers();
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT ${path}`);
});
vi.mock("next/navigation", () => ({ redirect: (path: string) => redirect(path) }));

process.env.API_INTERNAL_URL = "http://api.test:4000/";
process.env.INTERNAL_API_KEY = "internal-key-for-unit-tests-000000000000";

const { api, ApiError, publicGet, publicGetResilient } = await import("./client");

let snapshots: string;
beforeAll(async () => {
  snapshots = await mkdtemp(join(tmpdir(), "mmf-web-snapshots-"));
  process.env.API_SNAPSHOT_DIR = snapshots;
});
afterAll(() => rm(snapshots, { recursive: true, force: true }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  redirect.mockClear();
  for (const key of [...requestHeaders.keys()]) requestHeaders.delete(key);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
/** Every following call answers with a fresh copy of this response. */
const answer = (response: Response) => fetchMock.mockImplementation(async () => response.clone());
const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  return { url: String(url), init: init!, headers: init!.headers as Record<string, string> };
};

describe("api()", () => {
  it("builds the URL from path parameters (encoded) and the query (empty values dropped)", async () => {
    answer(json(200, { data: { id: "x" } }));
    await api("get", "/api/v1/admin/pages/{id}", { token: "t", params: { id: "a b/c" } });
    expect(lastCall().url).toBe("http://api.test:4000/api/v1/admin/pages/a%20b%2Fc");

    answer(json(200, { data: [], meta: { page: 1 } }));
    await api("get", "/api/v1/admin/media", { token: "t", query: { q: "", source: "EXTERNAL", pageSize: 10 } });
    expect(lastCall().url).toBe("http://api.test:4000/api/v1/admin/media?source=EXTERNAL&pageSize=10");
  });

  it("unwraps { data }, keeps paging as { items, meta }, and treats 204 as success", async () => {
    answer(json(200, { data: { name: "One" } }));
    expect(await api("get", "/api/v1/admin/settings", { token: "t" })).toEqual({ ok: true, data: { name: "One" } });

    answer(json(200, { data: [{ id: 1 }], meta: { total: 1 } }));
    expect(await api("get", "/api/v1/admin/media", { token: "t" })).toEqual({ ok: true, data: { items: [{ id: 1 }], meta: { total: 1 } } });

    answer(new Response(null, { status: 204 }));
    expect(await api("delete", "/api/v1/admin/media/{id}", { token: "t", params: { id: "x" } })).toEqual({ ok: true, data: undefined });
  });

  it("sends the session token, the JSON body and the internal key with the visitor's IP and browser", async () => {
    requestHeaders.set("x-forwarded-for", "203.0.113.9, 198.51.100.7");
    requestHeaders.set("user-agent", "UnitTest/1.0");
    answer(json(200, { data: {} }));
    await api("patch", "/api/v1/admin/settings", { token: "secret-token", body: { tagline: "Hi" } });
    const { init, headers } = lastCall();
    expect(init.method).toBe("PATCH");
    expect(init.body).toBe(JSON.stringify({ tagline: "Hi" }));
    expect(headers).toMatchObject({
      authorization: "Bearer secret-token",
      "content-type": "application/json",
      "x-internal-key": "internal-key-for-unit-tests-000000000000",
      // Only the last X-Forwarded-For entry (added by our own proxy) is trusted (Phase 12).
      "x-client-ip": "198.51.100.7",
      "x-client-user-agent": "UnitTest/1.0",
    });
  });

  it("prefers X-Real-IP and ignores values that are not IP addresses", async () => {
    answer(json(200, { data: {} }));
    requestHeaders.set("x-real-ip", "192.0.2.4");
    requestHeaders.set("x-forwarded-for", "198.51.100.7");
    await api("get", "/api/v1/admin/settings", { token: "t" });
    expect(lastCall().headers["x-client-ip"]).toBe("192.0.2.4");

    requestHeaders.set("x-real-ip", "evil.example");
    requestHeaders.set("x-forwarded-for", "not-an-ip");
    await api("get", "/api/v1/admin/settings", { token: "t" });
    expect(lastCall().headers).not.toHaveProperty("x-client-ip");
  });

  it("returns API errors with their code, field errors and request ID", async () => {
    answer(
      json(
        422,
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Invalid.",
            details: [
              { path: "slug", message: "Use lowercase." },
              { path: "slug", message: "Second message is ignored." },
              { message: "No path." },
            ],
          },
        },
        { "x-request-id": "req-1" },
      ),
    );
    const result = await api("patch", "/api/v1/admin/settings", { token: "t", body: {} });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBeInstanceOf(ApiError);
    expect(result.error).toMatchObject({ status: 422, code: "VALIDATION_FAILED" });
    expect(result.error.fieldErrors).toEqual({ slug: "Use lowercase." });
    expect(result.error.body.requestId).toBe("req-1");
  });

  it("turns an unreachable API or a non-JSON answer into an error, never an exception", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const down = await api("get", "/api/v1/admin/settings", { token: "t" });
    expect(down).toMatchObject({ ok: false, error: { status: 503, code: "API_UNREACHABLE" } });

    answer(new Response("<html>Bad gateway</html>", { status: 502 }));
    const html = await api("get", "/api/v1/admin/settings", { token: "t" });
    expect(html).toMatchObject({ ok: false, error: { status: 502, code: "API_ERROR" } });
  });

  it("sends an admin whose session ended to the sign-in flow, unless the caller handles 401", async () => {
    answer(json(401, { error: { code: "UNAUTHENTICATED", message: "Sign in." } }));
    await expect(api("get", "/api/v1/admin/settings", { token: "expired" })).rejects.toThrow("NEXT_REDIRECT /admin/session-expired");

    const handled = await api("get", "/api/v1/admin/auth/me", { token: "expired", allowUnauthenticated: true });
    expect(handled).toMatchObject({ ok: false, error: { status: 401 } });
    // Without a token (e.g. a wrong password at sign-in) a 401 is an ordinary answer.
    expect(await api("post", "/api/v1/admin/auth/login", { body: { email: "a@b.c", password: "x" } })).toMatchObject({ ok: false });
    expect(redirect).toHaveBeenCalledTimes(1);
  });
});

describe("public reads", () => {
  it("publicGet sends no visitor data and throws on failure (so failures are never cached)", async () => {
    answer(json(200, { data: { siteName: "MetaMax" } }));
    expect(await publicGet("/api/v1/public/site")).toEqual({ siteName: "MetaMax" });
    expect(lastCall().init.headers).toEqual({ accept: "application/json" });

    answer(json(404, { error: { code: "NOT_FOUND", message: "No such page." } }));
    await expect(publicGet("/api/v1/public/pages/{slug}", { params: { slug: "nope" } })).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("publicGetResilient serves the last good copy when the API is down, marked stale", async () => {
    answer(json(200, { data: [{ name: "Japan" }] }));
    expect(await publicGetResilient("/api/v1/public/markets")).toEqual({ data: [{ name: "Japan" }], stale: false });

    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect(await publicGetResilient("/api/v1/public/markets")).toEqual({ data: [{ name: "Japan" }], stale: true });

    answer(json(500, { error: { code: "INTERNAL", message: "Oops." } }));
    expect((await publicGetResilient("/api/v1/public/markets")).stale).toBe(true);
  });

  it("never replaces a real answer such as 404, and fails when there is no copy yet", async () => {
    answer(json(200, { data: { slug: "about" } }));
    await publicGetResilient("/api/v1/public/pages/{slug}", { params: { slug: "about" } });
    answer(json(404, { error: { code: "NOT_FOUND", message: "Gone." } }));
    await expect(publicGetResilient("/api/v1/public/pages/{slug}", { params: { slug: "about" } })).rejects.toMatchObject({ status: 404 });

    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(publicGetResilient("/api/v1/public/testimonials")).rejects.toMatchObject({ status: 503, code: "API_UNREACHABLE" });
  });

  it("keeps a copy per path and parameters", async () => {
    answer(json(200, { data: [{ label: "headline" }] }));
    await publicGetResilient("/api/v1/public/stats", { query: { group: "HEADLINE" } });
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(publicGetResilient("/api/v1/public/stats", { query: { group: "CAPACITY" } })).rejects.toBeInstanceOf(ApiError);
    expect((await publicGetResilient("/api/v1/public/stats", { query: { group: "HEADLINE" } })).data).toEqual([{ label: "headline" }]);
  });
});
