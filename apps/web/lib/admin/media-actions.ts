"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { apiErrorToForm } from "./content-forms";
import { fields, formSuccess, type AdminFormState } from "./form-state";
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
  const list = await api("get", "/api/v1/admin/media", { token: t, query: { source: "EXTERNAL", pageSize: count } });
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
