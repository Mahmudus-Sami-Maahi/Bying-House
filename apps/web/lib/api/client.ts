import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { serverEnv } from "@/lib/env";

/** Route handler that clears a rejected cookie and shows the sign-in page (app/(admin)/admin/session-expired). */
export const SESSION_EXPIRED_PATH = "/admin/session-expired";
import { recallGood, rememberGood } from "./last-good";
import type { paths } from "./schema";

/*
 * Typed, server-only client for the MetaMax API (design D7, D9).
 * Types come from lib/api/schema.d.ts, generated from apps/api/openapi.json
 * (`npm run api:types`); CI fails when the two drift apart.
 *
 * Every call:
 * - runs on the Next.js server (never in the browser),
 * - carries a request ID (the API echoes it; both logs can be matched),
 * - forwards the visitor's IP and browser together with the internal key, so the
 *   API can rate-limit per visitor and record it on sessions and audit entries.
 */

type Paths = keyof paths;
type Method = "get" | "post" | "put" | "patch" | "delete";
type Op<P extends Paths, M extends Method> = M extends keyof paths[P] ? paths[P][M] : never;

type JsonBody<O> = O extends { requestBody: { content: { "application/json": infer B } } } ? B : never;
type PathParams<O> = O extends { parameters: { path: infer PP } } ? (PP extends object ? PP : never) : never;
type QueryParams<O> = O extends { parameters: { query?: infer Q } } ? (Q extends object ? Q : never) : never;
type SuccessBody<O> = O extends { responses: infer R }
  ? {
      [S in keyof R]: S extends 200 | 201 ? (R[S] extends { content: { "application/json": infer B } } ? B : never) : never;
    }[keyof R]
  : never;
/** `{ data: T }` → `T`, `{ data: T[], meta }` → unchanged. */
type Unwrap<B> = B extends { data: infer D; meta: infer M } ? { items: D; meta: M } : B extends { data: infer D } ? D : B;

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: { path?: string; message: string }[];
  requestId?: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
    this.name = "ApiError";
  }
  get code() {
    return this.body.code;
  }
  /** Field errors from a 422 as `{ field: message }`, for forms. */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const d of this.body.details ?? []) if (d.path && !out[d.path]) out[d.path] = d.message;
    return out;
  }
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

type PublicPaths = { [P in Paths]: P extends `/api/v1/public/${string}` ? ("get" extends keyof paths[P] ? P : never) : never }[Paths];

/**
 * GET a public endpoint, for cached loaders ("use cache"). Reads no request
 * headers (not allowed inside a cache scope) and THROWS on failure, so a
 * failed answer is never stored in the cache; the caller's error boundary or
 * the previous cached value is used instead.
 */
export async function publicGet<P extends PublicPaths>(
  path: P,
  options: { params?: PathParams<Op<P, "get">>; query?: QueryParams<Op<P, "get">> } = {},
): Promise<Unwrap<SuccessBody<Op<P, "get">>>> {
  let url = String(path);
  for (const [key, value] of Object.entries((options.params ?? {}) as Record<string, string>)) {
    url = url.replace(`{${key}}`, encodeURIComponent(value));
  }
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries((options.query ?? {}) as Record<string, unknown>)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  let response: Response;
  try {
    response = await fetch(`${serverEnv().apiInternalUrl}${url}${qs ? `?${qs}` : ""}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (cause) {
    throw new ApiError(503, { code: "API_UNREACHABLE", message: `Public API ${path} unreachable: ${String(cause)}` });
  }
  const body = (await response.json().catch(() => undefined)) as { data?: unknown; error?: ApiErrorBody } | undefined;
  if (!response.ok) {
    throw new ApiError(response.status, body?.error ?? { code: "API_ERROR", message: `Public API ${path} answered ${response.status}` });
  }
  return body?.data as Unwrap<SuccessBody<Op<P, "get">>>;
}

/** A public read, and whether it came from the last good copy because the API failed. */
export interface Fetched<T> {
  data: T;
  stale: boolean;
}

/**
 * publicGet with a safety net (Phase 11): a successful answer is remembered;
 * when the API is down or answers with a server error, the last good answer
 * is returned instead (marked stale), so the website keeps showing content.
 * "Not found" and other 4xx answers are real answers and are never replaced.
 */
export async function publicGetResilient<P extends PublicPaths>(
  path: P,
  options: { params?: PathParams<Op<P, "get">>; query?: QueryParams<Op<P, "get">> } = {},
): Promise<Fetched<Unwrap<SuccessBody<Op<P, "get">>>>> {
  const key = `${path}|${JSON.stringify(options.params ?? {})}|${JSON.stringify(options.query ?? {})}`;
  try {
    const data = await publicGet(path, options);
    await rememberGood(key, data);
    return { data, stale: false };
  } catch (error) {
    if (!(error instanceof ApiError) || error.status < 500) throw error;
    const copy = await recallGood(key);
    if (!copy) throw error;
    console.warn("[api] API unavailable; serving the last good copy", { path, savedAt: copy.savedAt, code: error.body.code });
    return { data: copy.data as Unwrap<SuccessBody<Op<P, "get">>>, stale: true };
  }
}

interface CallOptions<O> {
  token?: string;
  body?: JsonBody<O>;
  params?: PathParams<O>;
  query?: QueryParams<O>;
  /**
   * By default a 401 for a request that carried a token means the session has
   * ended, and the caller is redirected to the sign-in flow (cookie cleared).
   * Set this to handle the 401 yourself instead.
   */
  allowUnauthenticated?: boolean;
  /** Extra request headers, e.g. Idempotency-Key. */
  headers?: Record<string, string>;
}

type OptionsFor<O> = Pick<CallOptions<O>, "token" | "allowUnauthenticated" | "headers"> &
  ([JsonBody<O>] extends [never] ? { body?: never } : { body: JsonBody<O> }) &
  ([PathParams<O>] extends [never] ? { params?: never } : { params: PathParams<O> }) &
  ([QueryParams<O>] extends [never] ? { query?: never } : { query?: QueryParams<O> });

/**
 * Calls one API operation and returns `{ ok, data }` or `{ ok: false, error }`.
 * Network failures and non-JSON answers become a 503-style ApiError, so callers
 * never need try/catch for the API being down.
 */
export async function api<P extends Paths, M extends Method & keyof paths[P]>(
  method: M,
  path: P,
  options: OptionsFor<Op<P, M>>,
): Promise<ApiResult<Unwrap<SuccessBody<Op<P, M>>>>> {
  const env = serverEnv();
  const { token, body, params, query, allowUnauthenticated, headers: extraHeaders } = options as CallOptions<Op<P, M>>;

  let url = String(path);
  for (const [key, value] of Object.entries((params ?? {}) as Record<string, string>)) {
    url = url.replace(`{${key}}`, encodeURIComponent(value));
  }
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries((query ?? {}) as Record<string, unknown>)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();

  // No request ID is generated here: random values are not allowed while Next.js
  // prerenders (Cache Components). The API creates one and echoes it in
  // X-Request-Id; it is logged below so both sides' logs can be matched.
  const requestHeaders: Record<string, string> = {
    accept: "application/json",
    ...(await forwardedClientHeaders(env.internalApiKey)),
    ...extraHeaders,
  };
  if (token) requestHeaders.authorization = `Bearer ${token}`;
  if (body !== undefined) requestHeaders["content-type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(`${env.apiInternalUrl}${url}${qs ? `?${qs}` : ""}`, {
      method: method.toUpperCase(),
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (cause) {
    // An AbortError also happens when Next.js cancels a speculative (prerender) render; that is not an outage.
    if (!(cause instanceof Error && cause.name === "AbortError")) console.error("[api] unreachable", { path, cause: String(cause) });
    return { ok: false, error: new ApiError(503, { code: "API_UNREACHABLE", message: "The service is temporarily unavailable." }) };
  }
  const requestId = response.headers.get("x-request-id") ?? undefined;

  if (response.status === 204) return { ok: true, data: undefined as Unwrap<SuccessBody<Op<P, M>>> };

  const text = await response.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }

  if (!response.ok) {
    const error: ApiErrorBody = {
      requestId,
      ...((json as { error?: ApiErrorBody } | undefined)?.error ?? {
        code: "API_ERROR",
        message: "The service returned an unexpected answer.",
      }),
    };
    if (response.status >= 500) console.error("[api] server error", { path, status: response.status, requestId: error.requestId });
    // The session cookie is no longer accepted (expired, revoked, account disabled):
    // leave the page and clear the cookie, rather than rendering half a screen.
    if (response.status === 401 && token && !allowUnauthenticated) redirect(SESSION_EXPIRED_PATH);
    return { ok: false, error: new ApiError(response.status, error) };
  }

  const envelope = json as { data?: unknown; meta?: unknown } | undefined;
  const data = envelope && "meta" in envelope ? { items: envelope.data, meta: envelope.meta } : envelope?.data;
  return { ok: true, data: data as Unwrap<SuccessBody<Op<P, M>>> };
}

/**
 * The same call without compile-time path typing, for screens generated from
 * configuration (the admin's generic collection editor). Prefer `api()`.
 */
export const apiUntyped = api as unknown as (
  method: Method,
  path: string,
  options: {
    token?: string;
    body?: unknown;
    params?: Record<string, string>;
    query?: Record<string, unknown>;
    allowUnauthenticated?: boolean;
  },
) => Promise<ApiResult<any>>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Headers the API trusts only together with the internal key (design §8.2). */
/**
 * Headers for a hand-built API request (streamed uploads): the internal key,
 * the visitor's IP and browser, and the session token.
 */
export async function apiRequestHeaders(token?: string): Promise<Record<string, string>> {
  const out = await forwardedClientHeaders(serverEnv().internalApiKey);
  if (token) out.authorization = `Bearer ${token}`;
  return out;
}

async function forwardedClientHeaders(internalApiKey: string): Promise<Record<string, string>> {
  const h = await headers();
  if (!internalApiKey) return {};
  const out: Record<string, string> = { "x-internal-key": internalApiKey };
  const ip = clientIpFrom(h);
  if (ip) out["x-client-ip"] = ip;
  const ua = h.get("user-agent");
  if (ua) out["x-client-user-agent"] = ua.slice(0, 512);
  return out;
}

/** An IPv4 or IPv6 address (no ports, no names): anything else is ignored. */
const IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:.]{2,45})$/i;

/**
 * The visitor's IP, used by the API for per-visitor limits (sign-in, inquiries).
 * Nginx overwrites X-Real-IP with the connecting address, so it cannot be forged. Without it,
 * only the LAST X-Forwarded-For entry is used — the one our own proxy appended; earlier entries
 * are whatever the client sent (Phase 12). Requires that port 3000 is never published directly.
 */
function clientIpFrom(h: Headers): string | undefined {
  const real = h.get("x-real-ip")?.trim();
  if (real && IP.test(real)) return real;
  const forwarded = h.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return forwarded && IP.test(forwarded) ? forwarded : undefined;
}
