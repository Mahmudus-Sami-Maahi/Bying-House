"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { apiErrorToForm } from "./content-forms";
import { fields, formError, formSuccess, type AdminFormState } from "./form-state";
import { isMediaFolder } from "./media-folders";
import { LOGIN_PATH, sessionToken } from "./session";

/*
 * Server Actions for the media library (Phase 9). Uploads go through the
 * streaming route handler (app/(admin)/admin/media/upload), not through here.
 * The API refreshes the website when a change is visible there (alt text of
 * an image in use, a copied image's new address).
 */

async function token(): Promise<string> {
  const t = await sessionToken();
  if (!t) redirect(LOGIN_PATH);
  return t;
}

/** The images of one admin section, newest first (the "Choose from … images" panel of ImageField). */
export async function sectionImages(folder: string, q: string): Promise<{ id: string; url: string; alt: string }[]> {
  if (!isMediaFolder(folder)) return [];
  const search = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const result = await api("get", "/api/v1/admin/media", { token: await token(), query: { folder, pageSize: 60, ...(search ? { q: search } : {}) } });
  if (!result.ok) return [];
  return result.data.items.map((m) => ({ id: m.id, url: m.url, alt: m.alt }));
}

/** Moves an image to another admin section (Media library → image page). */
export async function updateMediaFolder(id: string, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const folder = formData.get("folder");
  if (!isMediaFolder(folder)) return formError("Choose a section.", { folder: "Choose a section." });
  const result = await api("patch", "/api/v1/admin/media/{id}", { token: await token(), params: { id }, body: { folder } });
  if (!result.ok) return apiErrorToForm(result.error, { folder });
  refresh();
  return formSuccess("Moved. The editors of that section now offer this image.");
}

/** One image's preview (ImageField shows the current image even when the page did not load it). */
export async function imageById(id: string): Promise<{ id: string; url: string; alt: string } | null> {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const result = await api("get", "/api/v1/admin/media/{id}", { token: await token(), params: { id } });
  return result.ok ? { id: result.data.id, url: result.data.url, alt: result.data.alt } : null;
}

export async function updateMediaAlt(id: string, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const values = fields(formData, ["alt"] as const);
  const result = await api("patch", "/api/v1/admin/media/{id}", { token: await token(), params: { id }, body: { alt: values.alt } });
  if (!result.ok) return apiErrorToForm(result.error, values);
  refresh();
  return formSuccess("Saved.");
}

export async function deleteMedia(id: string): Promise<void> {
  const result = await api("delete", "/api/v1/admin/media/{id}", { token: await token(), params: { id } });
  // In use after all (someone added it meanwhile): show the page again with the current usage.
  if (!result.ok && result.error.status === 409) redirect(`/admin/media/${id}?notice=in-use`);
  if (!result.ok && result.error.status !== 404) throw new Error(result.error.message);
  redirect("/admin/media?notice=deleted");
}

/**
 * "Delete anyway": the API removes the image from every place it is used (those places are left
 * without it; page sections that need it are hidden), then deletes it (restorable for 7 days).
 */
export async function deleteMediaEverywhere(id: string): Promise<void> {
  const result = await api("post", "/api/v1/admin/media/{id}/delete-everywhere", { token: await token(), params: { id } });
  if (!result.ok) {
    if (result.error.status === 404) redirect("/admin/media?notice=deleted");
    const notice = result.error.code === "MEDIA_STYLE_PHOTO" ? "style-photo" : result.error.status === 403 ? "places-forbidden" : "delete-failed";
    redirect(`/admin/media/${id}?notice=${notice}`);
  }
  redirect(`/admin/media?notice=deleted-everywhere&removed=${result.data.removedFrom}&hidden=${result.data.hiddenSections}`);
}

const UUID = /^[0-9a-f-]{36}$/i;
const MAX_SELECTION = 100;
/** Kept (in use) images named in the notice after a bulk delete (media/page.tsx reads as many). */
const MAX_KEPT_LINKS = 12;

/** The ticked image ids of a library form (`id` fields), and where to go back to afterwards. */
function selection(formData: FormData): { ids: string[]; back: string } {
  const ids = [...new Set(formData.getAll("id").filter((v): v is string => typeof v === "string" && UUID.test(v)))].slice(0, MAX_SELECTION);
  const raw = formData.get("back");
  // Only back into the media library (never an outside address).
  const back = typeof raw === "string" && /^\/admin\/media(\?[\w=&%.+-]*)?$/.test(raw) ? raw : "/admin/media";
  return { ids, back };
}

function withNotice(back: string, params: Record<string, string | number>): string {
  const url = new URL(back, "http://local");
  for (const key of ["notice", "deleted", "kept", "keptIds", "restored", "failed"]) url.searchParams.delete(key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  return `${url.pathname}${url.search}`;
}

/**
 * Deletes the selected images (one or many, from the library grid). Images still used on the website
 * are refused by the API (409) and kept; the notice says how many. Deleted images can be restored
 * for 7 days.
 */
export async function deleteMediaSelection(formData: FormData): Promise<void> {
  const { ids, back } = selection(formData);
  const t = await token();
  let deleted = 0;
  const kept: string[] = [];
  let failed = 0;
  for (const id of ids) {
    const result = await api("delete", "/api/v1/admin/media/{id}", { token: t, params: { id } });
    if (result.ok || result.error.status === 404) deleted++;
    else if (result.error.status === 409) kept.push(id);
    else failed++;
  }
  // Only one image, and it is in use: open it, so the places it is used are listed right away.
  if (ids.length === 1 && kept.length === 1) redirect(`/admin/media/${kept[0]}?notice=in-use`);
  // Several: the notice links to the kept ones (the first few, to keep the address short).
  redirect(
    withNotice(back, {
      notice: "bulk-deleted",
      deleted,
      kept: kept.length,
      failed,
      ...(kept.length ? { keptIds: kept.slice(0, MAX_KEPT_LINKS).join(",") } : {}),
    }),
  );
}

/** Restores the selected images from "Recently deleted". */
export async function restoreMediaSelection(formData: FormData): Promise<void> {
  const { ids, back } = selection(formData);
  const t = await token();
  let restored = 0;
  let failed = 0;
  for (const id of ids) {
    const result = await api("post", "/api/v1/admin/media/{id}/restore", { token: t, params: { id } });
    if (result.ok) restored++;
    else failed++;
  }
  redirect(withNotice(back, { notice: "bulk-restored", restored, failed }));
}

export async function restoreMedia(id: string): Promise<void> {
  const result = await api("post", "/api/v1/admin/media/{id}/restore", { token: await token(), params: { id } });
  if (!result.ok) throw new Error(result.error.message);
  redirect(`/admin/media/${id}?notice=restored`);
}

export async function copyMediaToServer(id: string): Promise<void> {
  const result = await api("post", "/api/v1/admin/media/{id}/copy", { token: await token(), params: { id } });
  if (!result.ok) redirect(`/admin/media/${id}?notice=copy-failed&reason=${encodeURIComponent(result.error.code)}`);
  redirect(`/admin/media/${id}?notice=copied`);
}

/** Copies a batch of up to `count` external (Unsplash) images onto our server. */
export async function copyExternalBatch(count: number): Promise<void> {
  const t = await token();
  // The count arrives with the request: keep it to a small batch (Phase 12).
  const size = Math.min(10, Math.max(1, Math.trunc(Number(count)) || 1));
  const list = await api("get", "/api/v1/admin/media", { token: t, query: { source: "EXTERNAL", pageSize: size } });
  if (!list.ok) throw new Error(list.error.message);
  let copied = 0;
  let failed = 0;
  // One at a time: image work is kept gentle on the server.
  for (const item of list.data.items) {
    const result = await api("post", "/api/v1/admin/media/{id}/copy", { token: t, params: { id: item.id } });
    if (result.ok) copied += 1;
    else failed += 1;
  }
  redirect(`/admin/media?filter=external&notice=batch&copied=${copied}&failed=${failed}`);
}
