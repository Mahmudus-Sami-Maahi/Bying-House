import "server-only";
import type { MediaOption } from "@/components/admin/fields";
import { api } from "@/lib/api/client";

/** Images for the pickers (newest first, up to 100; the full library screen comes in Phase 9). */
export async function mediaOptions(token: string | undefined): Promise<MediaOption[]> {
  const result = await api("get", "/api/v1/admin/media", { token, query: { pageSize: 100 } });
  if (!result.ok) return [];
  return result.data.items.map((m) => ({ id: m.id, url: m.url, alt: m.alt }));
}
