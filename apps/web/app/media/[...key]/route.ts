import { serverEnv } from "@/lib/env";

/*
 * Uploaded media: /media/2026/11/<uuid>.webp.
 *
 * In production Nginx serves /media/* straight from the media volume (design
 * §11), so browsers never reach this route. It exists for next/image, whose
 * optimizer loads same-site images through the Next.js server, and for local
 * development without Nginx. It streams the file from the API.
 */

const KEY = /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.(webp|jpg|png|avif)$/;

export async function GET(_request: Request, { params }: RouteContext<"/media/[...key]">) {
  const key = (await params).key.join("/");
  if (!KEY.test(key)) return new Response("Not found", { status: 404 });

  let upstream: Response;
  try {
    upstream = await fetch(`${serverEnv().apiInternalUrl}/api/v1/public/media/${key}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return new Response("Media temporarily unavailable", { status: 503 });
  }
  if (!upstream.ok || !upstream.body) return new Response("Not found", { status: upstream.status === 404 ? 404 : 502 });

  const headers = new Headers({
    "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  const length = upstream.headers.get("content-length");
  if (length) headers.set("Content-Length", length);
  return new Response(upstream.body, { status: 200, headers });
}
