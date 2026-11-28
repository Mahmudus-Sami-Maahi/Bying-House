"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { api, apiUntyped } from "@/lib/api/client";
import { apiErrorToForm } from "./content-forms";
import { parseSectionData, toFormErrors } from "./section-forms";
import type { FieldDescriptor } from "./section-types";
import { fields, formError, formSuccess, type AdminFormState } from "./form-state";
import { LOGIN_PATH, sessionToken } from "./session";
import type { BlockKey } from "./site-block-sections";

/* Server Actions for settings, navigation and the catalog (Phase 7). */

async function token(): Promise<string> {
  const t = await sessionToken();
  if (!t) redirect(LOGIN_PATH);
  return t;
}

const nullIfEmpty = (value: string) => (value === "" ? null : value);
const lines = (value: string) =>
  value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const SETTINGS_TEXT = [
  "siteName",
  "shortName",
  "legalName",
  "tagline",
  "description",
  "primaryEmail",
  "secondaryEmail",
  "whatsappNumber",
  "addressLine1",
  "addressLine2",
  "city",
  "postalCode",
  "country",
  "countryCode",
  "mapQuery",
  "businessHours",
  "logoId",
] as const;

export async function updateSettings(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const v = fields(formData, SETTINGS_TEXT);
  const phones = [0, 1, 2]
    .map((i) => ({ display: String(formData.get(`phoneDisplay${i}`) ?? "").trim(), e164: String(formData.get(`phoneE164${i}`) ?? "").trim() }))
    .filter((p) => p.display || p.e164);
  const values: Record<string, string> = { ...v };
  phones.forEach((p, i) => {
    values[`phoneDisplay${i}`] = p.display;
    values[`phoneE164${i}`] = p.e164;
  });

  const result = await api("patch", "/api/v1/admin/settings", {
    token: await token(),
    body: {
      siteName: v.siteName,
      shortName: v.shortName,
      legalName: v.legalName,
      tagline: v.tagline,
      description: v.description,
      primaryEmail: v.primaryEmail,
      secondaryEmail: nullIfEmpty(v.secondaryEmail),
      whatsappNumber: nullIfEmpty(v.whatsappNumber.replace(/[\s+()-]/g, "")),
      addressLine1: v.addressLine1,
      addressLine2: v.addressLine2,
      city: v.city,
      postalCode: v.postalCode,
      country: v.country,
      countryCode: v.countryCode,
      mapQuery: v.mapQuery,
      businessHours: v.businessHours,
      logoId: nullIfEmpty(v.logoId),
      phones,
    },
  });
  if (!result.ok) {
    // "phones.1.e164" → show it on the right row.
    const state = apiErrorToForm(result.error, values);
    for (const [path, message] of Object.entries(state.errors)) {
      const match = /^phones\.(\d)\.(display|e164)$/.exec(path);
      if (match) state.errors[`phone${match[2] === "e164" ? "E164" : "Display"}${match[1]}`] = message;
    }
    return state;
  }
  updateTag("settings");
  refresh();
  return formSuccess("Settings saved. The website shows the change now.");
}

const SEO_DEFAULTS_TEXT = ["defaultSeoTitle", "defaultSeoDescription", "seoKeywords", "defaultOgImageId"] as const;

/** Admin → SEO → General: the site-wide title, description, keywords and sharing image (stored with the site settings). */
export async function updateSeoDefaults(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const v = fields(formData, SEO_DEFAULTS_TEXT);
  const result = await api("patch", "/api/v1/admin/settings", {
    token: await token(),
    body: {
      defaultSeoTitle: v.defaultSeoTitle,
      defaultSeoDescription: v.defaultSeoDescription,
      seoKeywords: lines(v.seoKeywords),
      // No option checked in the picker sends no value: keep the current image.
      ...(formData.has("defaultOgImageId") ? { defaultOgImageId: nullIfEmpty(v.defaultOgImageId) } : {}),
    },
  });
  if (!result.ok) return apiErrorToForm(result.error, v);
  updateTag("settings");
  refresh();
  return formSuccess("Saved. Search engines pick up the change the next time they visit.");
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

export async function saveNavItem(menuKey: string, id: string | null, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const v = fields(formData, ["label", "href", "description", "parentId"] as const);
  const isVisible = formData.get("isVisible") === "on";
  const body = {
    label: v.label,
    href: nullIfEmpty(v.href),
    description: v.description,
    parentId: nullIfEmpty(v.parentId),
    isVisible,
  };
  const t = await token();
  const result = id
    ? await api("patch", "/api/v1/admin/navigation/items/{id}", { token: t, params: { id }, body })
    : await api("post", "/api/v1/admin/navigation/{menuKey}/items", { token: t, params: { menuKey }, body });
  if (!result.ok) return apiErrorToForm(result.error, { ...v, isVisible: isVisible ? "on" : "" });
  updateTag("navigation");
  refresh();
  return formSuccess(id ? "Saved." : "Added.");
}

export async function deleteNavItem(id: string): Promise<void> {
  const result = await api("delete", "/api/v1/admin/navigation/items/{id}", { token: await token(), params: { id } });
  if (!result.ok && result.error.status !== 404) throw new Error(result.error.message);
  updateTag("navigation");
  refresh();
}

export async function toggleNavItem(id: string, isVisible: boolean): Promise<void> {
  const result = await api("patch", "/api/v1/admin/navigation/items/{id}", { token: await token(), params: { id }, body: { isVisible } });
  if (!result.ok) throw new Error(result.error.message);
  updateTag("navigation");
  refresh();
}

/** Moves an item within its siblings (top level, or the children of one item). */
export async function moveNavItem(menuKey: string, parentId: string | null, siblingIds: string[], id: string, direction: "up" | "down"): Promise<void> {
  const ids = [...siblingIds];
  const index = ids.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return;
  [ids[index], ids[target]] = [ids[target], ids[index]];
  const result = await api("put", "/api/v1/admin/navigation/{menuKey}/order", { token: await token(), params: { menuKey }, body: { ids, parentId } });
  if (!result.ok) throw new Error(result.error.message);
  updateTag("navigation");
  refresh();
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

const CATEGORY_TEXT = [
  "name",
  "slug",
  "shortName",
  "tagline",
  "description",
  "coverId",
  "fabrics",
  "finishes",
  "moq",
  "leadTime",
  "sizes",
  "seoTitle",
  "seoDescription",
  "status",
] as const;

function categoryBody(v: Record<(typeof CATEGORY_TEXT)[number], string>) {
  return {
    name: v.name,
    slug: v.slug,
    shortName: v.shortName,
    tagline: v.tagline,
    description: v.description,
    // "No image" in the picker sends an empty value: the category then has no banner.
    coverId: v.coverId || null,
    fabrics: lines(v.fabrics),
    finishes: lines(v.finishes),
    moq: v.moq,
    leadTime: v.leadTime,
    sizes: v.sizes,
    seoTitle: v.seoTitle,
    seoDescription: v.seoDescription,
    status: v.status as "DRAFT" | "PUBLISHED" | "ARCHIVED",
  };
}

export async function saveCategory(id: string | null, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const v = fields(formData, CATEGORY_TEXT);
  const t = await token();
  // No option checked in the banner picker sends no value at all: keep the current banner rather than removing it.
  const noIndex = formData.get("noIndex") === "on";
  const { coverId, ...rest } = categoryBody(v);
  const updateBody = formData.has("coverId") ? { ...rest, coverId, noIndex } : { ...rest, noIndex };
  const result = id
    ? await api("patch", "/api/v1/admin/catalog/categories/{id}", { token: t, params: { id }, body: updateBody })
    : await api("post", "/api/v1/admin/catalog/categories", { token: t, body: { ...categoryBody(v), noIndex, galleryIds: [] } });
  if (!result.ok) return apiErrorToForm(result.error, v);
  updateTag("catalog");
  updateTag(`category:${result.data.slug}`);
  updateTag("sitemap");
  if (!id) redirect(`/admin/catalog/${result.data.id}?saved=created`);
  refresh();
  return formSuccess("Saved. The website shows the change now.");
}

/**
 * Sets (an image id) or removes (null) the category's banner image. Used by the banner card after an upload,
 * and by "Remove banner". The image itself stays in the media library.
 */
export async function setCategoryCover(id: string, slug: string, mediaId: string | null): Promise<{ ok: true } | { ok: false; message: string }> {
  const result = await api("patch", "/api/v1/admin/catalog/categories/{id}", { token: await token(), params: { id }, body: { coverId: mediaId } });
  if (!result.ok) return { ok: false, message: result.error.message };
  updateTag("catalog");
  updateTag(`category:${slug}`);
  refresh();
  return { ok: true };
}

export async function removeCategoryCover(id: string, slug: string): Promise<void> {
  const result = await setCategoryCover(id, slug, null);
  if (!result.ok) throw new Error(result.message);
}

export async function deleteCategory(id: string, slug: string): Promise<void> {
  const result = await api("delete", "/api/v1/admin/catalog/categories/{id}", { token: await token(), params: { id } });
  if (!result.ok && result.error.status !== 404) throw new Error(result.error.message);
  updateTag("catalog");
  updateTag(`category:${slug}`);
  redirect("/admin/catalog?deleted=1");
}

export async function moveCategory(ids: string[], id: string, direction: "up" | "down"): Promise<void> {
  const order = [...ids];
  const index = order.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= order.length) return;
  [order[index], order[target]] = [order[target], order[index]];
  const result = await api("put", "/api/v1/admin/catalog/categories/order", { token: await token(), body: { ids: order } });
  if (!result.ok) throw new Error(result.error.message);
  updateTag("catalog");
  refresh();
}

export async function setCategoryStatus(id: string, slug: string, status: "DRAFT" | "PUBLISHED"): Promise<void> {
  const result = await api("patch", "/api/v1/admin/catalog/categories/{id}", { token: await token(), params: { id }, body: { status } });
  if (!result.ok) throw new Error(result.error.message);
  updateTag("catalog");
  updateTag(`category:${slug}`);
  refresh();
}

/** Replaces the gallery; `mediaIds` is the full new list in order. */
export async function setGallery(id: string, slug: string, mediaIds: string[]): Promise<void> {
  const result = await api("put", "/api/v1/admin/catalog/categories/{id}/gallery", { token: await token(), params: { id }, body: { mediaIds } });
  if (!result.ok) throw new Error(result.error.message);
  updateTag("catalog");
  updateTag(`category:${slug}`);
  refresh();
}

/** Adds the images ticked in the "add to gallery" form. */
export async function addToGallery(id: string, slug: string, current: string[], formData: FormData): Promise<void> {
  const picked = formData.getAll("add").filter((v): v is string => typeof v === "string" && !current.includes(v));
  if (picked.length === 0) return;
  await setGallery(id, slug, [...current, ...picked].slice(0, 20));
}

/**
 * Appends freshly uploaded images to a category's gallery (from the gallery's upload area).
 * Reads the current gallery first, so images added meanwhile are kept; the gallery holds at most 20.
 */
export async function addUploadsToGallery(id: string, slug: string, mediaIds: string[]): Promise<{ ok: true; added: number } | { ok: false; message: string }> {
  const t = await token();
  const current = await api("get", "/api/v1/admin/catalog/categories/{id}", { token: t, params: { id } });
  if (!current.ok) return { ok: false, message: current.error.message };
  const existing = current.data.gallery.map((g) => g.id);
  const fresh = mediaIds.filter((m) => /^[0-9a-f-]{36}$/i.test(m) && !existing.includes(m));
  const next = [...existing, ...fresh].slice(0, 20);
  const result = await api("put", "/api/v1/admin/catalog/categories/{id}/gallery", { token: t, params: { id }, body: { mediaIds: next } });
  if (!result.ok) return { ok: false, message: result.error.message };
  updateTag("catalog");
  updateTag(`category:${slug}`);
  refresh();
  return { ok: true, added: next.length - existing.length };
}

export async function saveStyle(categoryId: string, slug: string, styleId: string | null, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const v = fields(formData, ["name", "imageId", "fabric", "detail", "status"] as const);
  if (!v.imageId) return formError("Please review the highlighted fields.", { imageId: "Choose an image." }, v);
  const body = { name: v.name, imageId: v.imageId, fabric: v.fabric, detail: v.detail, status: v.status as "DRAFT" | "PUBLISHED" | "ARCHIVED" };
  const t = await token();
  const result = styleId
    ? await api("patch", "/api/v1/admin/catalog/styles/{id}", { token: t, params: { id: styleId }, body })
    : await api("post", "/api/v1/admin/catalog/categories/{id}/styles", { token: t, params: { id: categoryId }, body });
  if (!result.ok) return apiErrorToForm(result.error, v);
  updateTag("catalog");
  updateTag(`category:${slug}`);
  redirect(`/admin/catalog/${categoryId}?saved=style`);
}

export async function deleteStyle(categoryId: string, slug: string, styleId: string): Promise<void> {
  const result = await api("delete", "/api/v1/admin/catalog/styles/{id}", { token: await token(), params: { id: styleId } });
  if (!result.ok && result.error.status !== 404) throw new Error(result.error.message);
  updateTag("catalog");
  updateTag(`category:${slug}`);
  redirect(`/admin/catalog/${categoryId}?saved=deleted-style`);
}

export async function moveStyle(categoryId: string, slug: string, ids: string[], id: string, direction: "up" | "down"): Promise<void> {
  const order = [...ids];
  const index = order.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= order.length) return;
  [order[index], order[target]] = [order[target], order[index]];
  const result = await api("put", "/api/v1/admin/catalog/categories/{id}/styles/order", { token: await token(), params: { id: categoryId }, body: { ids: order } });
  if (!result.ok) throw new Error(result.error.message);
  updateTag("catalog");
  updateTag(`category:${slug}`);
  refresh();
}

export async function setStyleStatus(categoryId: string, slug: string, styleId: string, status: "DRAFT" | "PUBLISHED"): Promise<void> {
  const result = await apiUntyped("patch", "/api/v1/admin/catalog/styles/{id}", { token: await token(), params: { id: styleId }, body: { status } });
  if (!result.ok) throw new Error(result.error.message);
  updateTag("catalog");
  updateTag(`category:${slug}`);
  refresh();
}

// ------------------------------------------------------------- header / footer / intro blocks

/**
 * Saves one site block (Admin → Site blocks). The field list comes from the API, so the form,
 * the parsing here and the API's validation always agree. Empty texts fall back to the original
 * wording on the website.
 */
export async function saveSiteBlock(key: BlockKey, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const t = await token();
  const block = await api("get", "/api/v1/admin/site-blocks/{key}", { token: t, params: { key } });
  if (!block.ok) return formError(block.error.message);
  const { data, values } = parseSectionData(block.data.fields as FieldDescriptor[], formData);
  const result = await api("put", "/api/v1/admin/site-blocks/{key}", { token: t, params: { key }, body: { data } });
  if (!result.ok) {
    const state = apiErrorToForm(result.error, values);
    return { ...state, errors: toFormErrors(state.errors) };
  }
  updateTag("settings");
  refresh();
  return formSuccess("Saved. The website shows the change now.");
}
