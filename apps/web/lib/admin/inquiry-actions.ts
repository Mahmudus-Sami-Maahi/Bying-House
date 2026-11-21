"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { apiErrorToForm } from "./content-forms";
import { fields, formSuccess, type AdminFormState } from "./form-state";
import { LOGIN_PATH, sessionToken } from "./session";

/* Server Actions for the inquiry inbox (Phase 10). The API checks inquiries.manage. */

type Status = "NEW" | "IN_PROGRESS" | "QUOTED" | "CLOSED_WON" | "CLOSED_LOST" | "SPAM";

async function token(): Promise<string> {
  const t = await sessionToken();
  if (!t) redirect(LOGIN_PATH);
  return t;
}

export async function setInquiryStatus(id: string, status: Status): Promise<void> {
  const result = await api("patch", "/api/v1/admin/inquiries/{id}", { token: await token(), params: { id }, body: { status } });
  if (!result.ok) throw new Error(result.error.message);
  refresh();
}

export async function assignInquiry(id: string, handledById: string | null): Promise<void> {
  const result = await api("patch", "/api/v1/admin/inquiries/{id}", { token: await token(), params: { id }, body: { handledById } });
  if (!result.ok) throw new Error(result.error.message);
  refresh();
}

export async function addInquiryNote(id: string, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const values = fields(formData, ["body"] as const);
  const result = await api("post", "/api/v1/admin/inquiries/{id}/notes", { token: await token(), params: { id }, body: { body: values.body } });
  if (!result.ok) return apiErrorToForm(result.error, values);
  refresh();
  return formSuccess("Note added.");
}

export async function retryInquiryEmail(id: string, emailId: string): Promise<void> {
  const result = await api("post", "/api/v1/admin/inquiries/{id}/emails/{emailId}/retry", {
    token: await token(),
    params: { id, emailId },
  });
  if (!result.ok && result.error.status !== 404) throw new Error(result.error.message);
  refresh();
}

export async function deleteInquiry(id: string): Promise<void> {
  const result = await api("delete", "/api/v1/admin/inquiries/{id}", { token: await token(), params: { id } });
  if (!result.ok && result.error.status !== 404) throw new Error(result.error.message);
  redirect("/admin/inquiries?notice=deleted");
}
