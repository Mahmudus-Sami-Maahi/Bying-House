"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { api, type ApiError } from "@/lib/api/client";
import { fields, formError, formSuccess, type AdminFormState } from "./form-state";
import {
  clearSessionCookie,
  LOGIN_PATH,
  requireAdmin,
  safeNextPath,
  sessionToken,
  setSessionCookie,
} from "./session";

/*
 * Server Actions of the admin panel. Each one re-checks the session (the API
 * verifies the Bearer token on every call) and maps API errors onto the form.
 * Nothing here trusts the browser: the API is the authority (design §7.4).
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_PASSWORD = 12;

/** Turns an API failure into form state. 401 means the session ended: back to sign-in. */
function fromApiError(error: ApiError, values?: Record<string, string>): AdminFormState {
  if (error.status === 401) redirect(LOGIN_PATH);
  if (error.status === 403) return formError("You do not have permission to do this.", {}, values);
  if (error.status === 422) {
    const errors = error.fieldErrors;
    const message = Object.keys(errors).length > 0 ? "Please review the highlighted fields." : error.message;
    return formError(message, errors, values);
  }
  if (error.status === 429) return formError("Too many attempts. Please wait a few minutes and try again.", {}, values);
  if (error.status >= 500) return formError("The service is temporarily unavailable. Please try again shortly.", {}, values);
  return formError(error.message, {}, values);
}

async function token(): Promise<string> {
  const t = await sessionToken();
  if (!t) redirect(LOGIN_PATH);
  return t;
}

// ---------------------------------------------------------------------------
// Sign in / sign out
// ---------------------------------------------------------------------------

export async function login(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { email, password, next } = fields(formData, ["email", "password", "next"] as const);
  const values = { email, next };
  const errors: Record<string, string> = {};
  if (!EMAIL.test(email)) errors.email = "Enter a valid email address.";
  if (!password) errors.password = "Enter your password.";
  if (Object.keys(errors).length > 0) return formError("Please check your details.", errors, values);

  const result = await api("post", "/api/v1/admin/auth/login", { body: { email: email.toLowerCase(), password } });
  if (!result.ok) {
    if (result.error.status === 401) return formError(result.error.message, {}, values);
    return fromApiError(result.error, values);
  }

  await setSessionCookie(result.data.token, new Date(result.data.expiresAt));
  redirect(safeNextPath(next));
}

export async function logout(): Promise<void> {
  const t = await sessionToken();
  if (t) {
    // Best effort: the cookie is removed even if the API cannot be reached; the
    // session then ends at its idle timeout.
    await api("post", "/api/v1/admin/auth/logout", { token: t, allowUnauthenticated: true });
  }
  await clearSessionCookie();
  redirect(LOGIN_PATH);
}

// ---------------------------------------------------------------------------
// Own account
// ---------------------------------------------------------------------------

export async function changePassword(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { currentPassword, newPassword, confirmPassword } = fields(formData, [
    "currentPassword",
    "newPassword",
    "confirmPassword",
  ] as const);
  const errors: Record<string, string> = {};
  if (!currentPassword) errors.currentPassword = "Enter your current password.";
  if (newPassword.length < MIN_PASSWORD) errors.newPassword = `Use at least ${MIN_PASSWORD} characters.`;
  if (newPassword !== confirmPassword) errors.confirmPassword = "The passwords do not match.";
  if (Object.keys(errors).length > 0) return formError("Please check your details.", errors);

  const result = await api("post", "/api/v1/admin/auth/change-password", {
    token: await token(),
    body: { currentPassword, newPassword },
  });
  if (!result.ok) return fromApiError(result.error);
  return formSuccess("Your password has been changed. Your other devices have been signed out.");
}

export async function revokeSession(sessionId: string): Promise<void> {
  const result = await api("delete", "/api/v1/admin/auth/sessions/{id}", {
    token: await token(),
    params: { id: sessionId },
  });
  if (!result.ok && result.error.status === 401) redirect(LOGIN_PATH);
  refresh();
}

// ---------------------------------------------------------------------------
// Admin users (users.manage)
// ---------------------------------------------------------------------------

export async function createUser(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { email, name, roleKey, password, confirmPassword } = fields(formData, [
    "email",
    "name",
    "roleKey",
    "password",
    "confirmPassword",
  ] as const);
  const values = { email, name, roleKey };
  const errors: Record<string, string> = {};
  if (!EMAIL.test(email)) errors.email = "Enter a valid email address.";
  if (!name) errors.name = "Enter a name.";
  if (!roleKey) errors.roleKey = "Choose a role.";
  if (password.length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters.`;
  if (password !== confirmPassword) errors.confirmPassword = "The passwords do not match.";
  if (Object.keys(errors).length > 0) return formError("Please check your details.", errors, values);

  const result = await api("post", "/api/v1/admin/users", {
    token: await token(),
    body: { email: email.toLowerCase(), name, roleKey, password },
  });
  if (!result.ok) return fromApiError(result.error, values);
  redirect(`/admin/users/${result.data.id}?created=1`);
}

export async function updateUser(id: string, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { name, roleKey, isActive } = fields(formData, ["name", "roleKey", "isActive"] as const);
  const values = { name, roleKey, isActive };
  const errors: Record<string, string> = {};
  if (!name) errors.name = "Enter a name.";
  if (!roleKey) errors.roleKey = "Choose a role.";
  if (Object.keys(errors).length > 0) return formError("Please check your details.", errors, values);

  const admin = await requireAdmin();
  const self = admin.id === id;
  const result = await api("patch", "/api/v1/admin/users/{id}", {
    token: await token(),
    params: { id },
    // Own role and active state cannot be changed here (the API refuses too).
    body: self ? { name } : { name, roleKey, isActive: isActive === "on" },
  });
  if (!result.ok) return fromApiError(result.error, values);
  refresh();
  return formSuccess("Saved.");
}

export async function resetUserPassword(id: string, _prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { password, confirmPassword } = fields(formData, ["password", "confirmPassword"] as const);
  const errors: Record<string, string> = {};
  if (password.length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters.`;
  if (password !== confirmPassword) errors.confirmPassword = "The passwords do not match.";
  if (Object.keys(errors).length > 0) return formError("Please check your details.", errors);

  const result = await api("post", "/api/v1/admin/users/{id}/reset-password", {
    token: await token(),
    params: { id },
    body: { password },
  });
  if (!result.ok) return fromApiError(result.error);
  refresh();
  return formSuccess("The password has been set. The account is unlocked and signed out everywhere; share the new password securely.");
}

export async function deleteUser(id: string, _prev: AdminFormState, _formData: FormData): Promise<AdminFormState> {
  const result = await api("delete", "/api/v1/admin/users/{id}", { token: await token(), params: { id } });
  if (!result.ok) return fromApiError(result.error);
  redirect("/admin/users?deleted=1");
}
