import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";

/*
 * Receives "content changed" webhooks from the API (design §10.5).
 *
 *   POST /api/revalidate
 *   X-Revalidate-Signature: sha256=<HMAC-SHA256(REVALIDATE_SECRET, raw body)>
 *   { "tags": ["services", "category:denim-jeans"], "issuedAt": "<ISO time>" }
 *
 * The signature proves the call came from the API; `issuedAt` older than five
 * minutes is refused, so a captured request cannot be replayed later. Each tag
 * is marked stale with the "max" profile: the next visitor triggers a
 * background refresh, and later visitors see the new content.
 */

const MAX_AGE_MS = 5 * 60 * 1000;
const MAX_BODY_BYTES = 16 * 1024;
const TAG_PATTERN = /^[a-z0-9][a-z0-9:_-]{0,199}$/;

export async function POST(request: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || secret.length < 32) {
    console.error("[revalidate] REVALIDATE_SECRET is not configured; webhook refused");
    return NextResponse.json({ error: { code: "NOT_CONFIGURED", message: "Revalidation is not configured." } }, { status: 503 });
  }

  // Refuse oversized bodies before reading them, and never buffer more than the cap (Phase 12).
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return problem(413, "PAYLOAD_TOO_LARGE", "Body too large.");
  const raw = await readCapped(request, MAX_BODY_BYTES);
  if (raw === null) return problem(413, "PAYLOAD_TOO_LARGE", "Body too large.");

  const presented = request.headers.get("x-revalidate-signature") ?? "";
  const expected = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  if (!safeEqual(presented, expected)) return problem(401, "BAD_SIGNATURE", "Invalid signature.");

  let body: { tags?: unknown; issuedAt?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return problem(400, "BAD_REQUEST", "Body must be JSON.");
  }

  const issuedAt = typeof body.issuedAt === "string" ? Date.parse(body.issuedAt) : Number.NaN;
  if (!Number.isFinite(issuedAt) || Math.abs(Date.now() - issuedAt) > MAX_AGE_MS) {
    return problem(401, "STALE_REQUEST", "Request too old or from the future.");
  }

  const tags = Array.isArray(body.tags) ? body.tags.filter((t): t is string => typeof t === "string" && TAG_PATTERN.test(t)) : [];
  if (tags.length === 0 || tags.length > 100) return problem(422, "VALIDATION_FAILED", "Send 1–100 valid tags.");

  for (const tag of tags) revalidateTag(tag, "max");
  console.info("[revalidate]", { tags, requestId: request.headers.get("x-request-id") ?? undefined });
  return NextResponse.json({ data: { revalidated: tags } });
}

/** The request body as text, or null once it exceeds `max` bytes (reading stops there). */
async function readCapped(request: NextRequest, max: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function problem(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}
