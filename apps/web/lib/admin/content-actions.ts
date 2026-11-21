"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { apiUntyped } from "@/lib/api/client";
import { collectionByKey } from "./content-config";
import { apiErrorToForm, parseFields } from "./content-forms";
import { formError, formSuccess, type AdminFormState } from "./form-state";
import { LOGIN_PATH, sessionToken } from "./session";

/*
 * Server Actions for content editing (Phase 7). Every action:
 * - sends the admin's session to the API, which checks the permission,
 *   validates, writes, audits and notifies the website (webhook);
 * - also calls updateTag() for the same cache tags, so the editor sees the
 *   change on the website immediately (design §10.5 "Admin immediacy").
 */

async function token(): Promise<string> {
  const t = await sessionToken();
  if (!t) redirect(LOGIN_PATH);
  return t;
}

// ---------------------------------------------------------------------------
// Generic collections
// ---------------------------------------------------------------------------

export async function saveCollectionItem(
  key: string,
  id: string | null,
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const def = collectionByKey(key);
  if (!def) return formError("Unknown collection.");
  const { body, values } = await parseFields(def.fields, formData, id ? "update" : "create");
  const status = formData.get("status");
  if (typeof status === "string" && status) body.status = status;
  values.status = typeof status === "string" ? status : "";

  const result = id
    ? await apiUntyped("patch", `/api/v1/admin/${key}/{id}`, { token: await token(), params: { id }, body })
    : await apiUntyped("post", `/api/v1/admin/${key}`, { token: await token(), body });
  if (!result.ok) return apiErrorToForm(result.error, values);

  updateTag(def.tag);
  if (!id) redirect(`/admin/content/${key}/${(result.data as { id: string }).id}?saved=created`);
  refresh();
  return formSuccess("Saved. The website shows the change now.");
}

export async function deleteCollectionItem(key: string, id: string): Promise<void> {
  const def = collectionByKey(key);
  if (!def) return;
  const result = await apiUntyped("delete", `/api/v1/admin/${key}/{id}`, { token: await token(), params: { id } });
  if (!result.ok && result.error.status !== 404) throw new Error(result.error.message);
  updateTag(def.tag);
  redirect(`/admin/content/${key}?deleted=1`);
}

export async function setCollectionStatus(key: string, id: string, status: string): Promise<void> {
  const def = collectionByKey(key);
  if (!def) return;
  const result = await apiUntyped("patch", `/api/v1/admin/${key}/{id}`, { token: await token(), params: { id }, body: { status } });
  if (!result.ok) throw new Error(result.error.message);
  updateTag(def.tag);
  refresh();
}

/** Moves one item up or down within its list (or its group, for scoped lists). */
export async function moveCollectionItem(key: string, id: string, direction: "up" | "down"): Promise<void> {
  const def = collectionByKey(key);
  if (!def) return;
  const t = await token();
  const list = await apiUntyped("get", `/api/v1/admin/${key}`, { token: t });
  if (!list.ok) throw new Error(list.error.message);

  const all = list.data as { id: string; [field: string]: unknown }[];
  const item = all.find((row) => row.id === id);
  if (!item) return;
  const scopeField = def.scope?.field;
  const siblings = scopeField ? all.filter((row) => row[scopeField] === item[scopeField]) : all;
  const ids = siblings.map((row) => row.id);
  const index = ids.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= ids.length) return;
  [ids[index], ids[target]] = [ids[target], ids[index]];

  const result = await apiUntyped("put", `/api/v1/admin/${key}/order`, {
    token: t,
    body: scopeField ? { ids, [scopeField]: item[scopeField] } : { ids },
  });
  if (!result.ok) throw new Error(result.error.message);
  updateTag(def.tag);
  refresh();
}

// ---------------------------------------------------------------------------
// Website cache
// ---------------------------------------------------------------------------

export async function refreshWebsiteCache(): Promise<void> {
  const result = await apiUntyped("post", "/api/v1/admin/revalidation", { token: await token() });
  if (!result.ok) throw new Error(result.error.message);
  for (const tag of ["settings", "navigation", "catalog", "services", "testimonials", "stats", "certifications", "markets", "process-steps", "quality-steps", "capabilities", "sustainability-pillars", "values", "team"]) {
    updateTag(tag);
  }
  refresh();
}
