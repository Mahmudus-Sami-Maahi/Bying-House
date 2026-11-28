"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { apiErrorToForm } from "./content-forms";
import { fields, formError, formSuccess, type AdminFormState } from "./form-state";
import { parseSectionData, toFormErrors } from "./section-forms";
import type { SectionTypeDescriptor } from "./section-types";
import { LOGIN_PATH, sessionToken } from "./session";

/*
 * Server Actions for pages and their sections (Phase 8). The API checks the
 * permission, validates the section data against its type, audits and
 * notifies the website; updateTag() makes the change visible to the editor
 * at once (design §10.5).
 */

async function token(): Promise<string> {
  const t = await sessionToken();
  if (!t) redirect(LOGIN_PATH);
  return t;
}

const pageTag = (slug: string) => `page:${slug}`;

// --- Page --------------------------------------------------------------------------------

export async function updatePageSeo(pageId: string, slug: string, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const values = fields(formData, ["title", "seoTitle", "seoDescription", "ogImageId"] as const);
  const result = await api("patch", "/api/v1/admin/pages/{id}", {
    token: await token(),
    params: { id: pageId },
    body: {
      title: values.title,
      seoTitle: values.seoTitle,
      seoDescription: values.seoDescription,
      ogImageId: values.ogImageId || null,
      noIndex: formData.get("noIndex") === "on",
    },
  });
  if (!result.ok) return apiErrorToForm(result.error, values);
  updateTag(pageTag(slug));
  // The sitemap lists the pages search engines may show.
  updateTag("sitemap");
  refresh();
  return formSuccess("Saved.");
}

export async function setPagePublished(pageId: string, slug: string, published: boolean): Promise<void> {
  const path = published ? "/api/v1/admin/pages/{id}/publish" : "/api/v1/admin/pages/{id}/unpublish";
  const result = await api("post", path, { token: await token(), params: { id: pageId } });
  if (!result.ok) throw new Error(result.error.message);
  updateTag(pageTag(slug));
  updateTag("sitemap");
  refresh();
}

// --- Sections ------------------------------------------------------------------------------

async function sectionType(type: string, t: string): Promise<SectionTypeDescriptor | null> {
  const result = await api("get", "/api/v1/admin/section-types", { token: t });
  if (!result.ok) return null;
  return (result.data as SectionTypeDescriptor[]).find((d) => d.type === type) ?? null;
}

/** Creates (sectionId null) or updates a section from the generated editor form. */
export async function saveSection(
  pageId: string,
  slug: string,
  sectionId: string | null,
  type: string,
  afterId: string | null,
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const t = await token();
  const definition = await sectionType(type, t);
  if (!definition) return formError("This section type is not supported any more.");
  const { data, values } = parseSectionData(definition.fields, formData);
  const meta = fields(formData, ["key"] as const);
  const isVisible = formData.get("isVisible") === "on";
  values.key = meta.key;
  values.isVisible = isVisible ? "on" : "";

  const result = sectionId
    ? await api("patch", "/api/v1/admin/sections/{id}", {
        token: t,
        params: { id: sectionId },
        body: { data, isVisible, ...(meta.key ? { key: meta.key } : {}) },
      })
    : await api("post", "/api/v1/admin/pages/{id}/sections", {
        token: t,
        params: { id: pageId },
        // The API rejects unknown types (422); the type list comes from the API itself.
        body: { type: type as never, data, isVisible, ...(meta.key ? { key: meta.key } : {}), ...(afterId ? { afterId } : {}) },
      });
  if (!result.ok) {
    const state = apiErrorToForm(result.error, values);
    return { ...state, errors: toFormErrors(state.errors) };
  }

  updateTag(pageTag(slug));
  if (!sectionId) redirect(`/admin/pages/${pageId}?saved=section-created`);
  refresh();
  return formSuccess(isVisible ? "Saved. The website shows the change now." : "Saved. This section is hidden on the website.");
}

export async function deleteSection(pageId: string, slug: string, sectionId: string): Promise<void> {
  const result = await api("delete", "/api/v1/admin/sections/{id}", { token: await token(), params: { id: sectionId } });
  if (!result.ok && result.error.status !== 404) throw new Error(result.error.message);
  updateTag(pageTag(slug));
  redirect(`/admin/pages/${pageId}?saved=section-deleted`);
}

export async function setSectionVisible(slug: string, sectionId: string, isVisible: boolean): Promise<void> {
  const result = await api("patch", "/api/v1/admin/sections/{id}", {
    token: await token(),
    params: { id: sectionId },
    body: { isVisible },
  });
  if (!result.ok) throw new Error(result.error.message);
  updateTag(pageTag(slug));
  refresh();
}

/** Moves a section one place up or down; `ids` is the order the editor saw. */
export async function moveSection(pageId: string, slug: string, ids: string[], sectionId: string, direction: "up" | "down"): Promise<void> {
  const index = ids.indexOf(sectionId);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return;
  const order = [...ids];
  [order[index], order[target]] = [order[target], order[index]];
  const result = await api("put", "/api/v1/admin/pages/{id}/sections/order", {
    token: await token(),
    params: { id: pageId },
    body: { ids: order },
  });
  // 409: someone else changed the page meanwhile; the refreshed page shows the current order.
  if (!result.ok && result.error.status !== 409) throw new Error(result.error.message);
  updateTag(pageTag(slug));
  refresh();
}
