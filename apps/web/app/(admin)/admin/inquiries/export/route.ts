import { NextResponse, type NextRequest } from "next/server";
import { apiRequestHeaders } from "@/lib/api/client";
import { serverEnv } from "@/lib/env";
import { sessionToken } from "@/lib/admin/session";

/*
 * CSV download of the (filtered) inquiries. Streams the API's file to the
 * browser with the admin's session; the API checks inquiries.manage and
 * records the export in the audit log.
 */

const ALLOWED = ["status", "type", "q", "from", "to"];

export async function GET(request: NextRequest) {
  const token = await sessionToken();
  if (!token) return NextResponse.redirect(new URL("/admin/login?next=/admin/inquiries", request.url));

  const query = new URLSearchParams();
  for (const key of ALLOWED) {
    const value = request.nextUrl.searchParams.get(key);
    if (value) query.set(key, value.slice(0, 100));
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${serverEnv().apiInternalUrl}/api/v1/admin/inquiries/export.csv?${query}`, {
      headers: { ...(await apiRequestHeaders(token)), accept: "text/csv" },
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    return new NextResponse("The service is temporarily unavailable.", { status: 503 });
  }
  if (!upstream.ok) {
    const message = upstream.status === 403 ? "You do not have permission to export inquiries." : "The export failed.";
    return new NextResponse(message, { status: upstream.status, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": upstream.headers.get("content-disposition") ?? 'attachment; filename="inquiries.csv"',
      "cache-control": "no-store",
    },
  });
}
