import { NextResponse, type NextRequest } from "next/server";
import { apiRequestHeaders } from "@/lib/api/client";
import { serverEnv } from "@/lib/env";
import { sessionToken } from "@/lib/admin/session";

/*
 * Image upload (design §4 "Media upload"): the browser posts the multipart
 * form here, and this handler streams it unchanged to the API with the
 * admin's session. The file is never buffered or written by Next.js; the API
 * checks, re-encodes and stores it.
 */

function problem(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(request: NextRequest) {
  // Same-origin only. The session cookie is SameSite=Strict as well, so other
  // sites cannot upload on an admin's behalf.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return problem(403, "FORBIDDEN", "Uploads must come from the admin panel.");

  const token = await sessionToken();
  if (!token) return problem(401, "UNAUTHENTICATED", "Your session has ended. Please sign in again.");

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data") || !request.body) {
    return problem(415, "UNSUPPORTED_MEDIA_TYPE", "Send the image as a form upload.");
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${serverEnv().apiInternalUrl}/api/v1/admin/media`, {
      method: "POST",
      headers: {
        ...(await apiRequestHeaders(token)),
        accept: "application/json",
        "content-type": contentType,
        ...(request.headers.get("content-length") ? { "content-length": request.headers.get("content-length")! } : {}),
      },
      body: request.body,
      // Required by fetch to send a stream as the request body.
      duplex: "half",
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    } as RequestInit & { duplex: "half" });
  } catch {
    return problem(503, "API_UNREACHABLE", "The service is temporarily unavailable.");
  }

  const body = await upstream.text();
  return new NextResponse(body || "{}", { status: upstream.status, headers: { "content-type": "application/json" } });
}
