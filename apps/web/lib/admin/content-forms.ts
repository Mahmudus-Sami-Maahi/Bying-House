import "server-only";
import type { ApiError } from "@/lib/api/client";
import type { FieldDef } from "./content-config";
import { formError, type AdminFormState } from "./form-state";

/* Helpers shared by the content Server Actions (kept out of the "use server" file). */

export function apiErrorToForm(error: ApiError, values?: Record<string, string>): AdminFormState {
  if (error.status === 403) return formError("You do not have permission to do this.", {}, values);
  if (error.status === 404) return formError("This item no longer exists. Reload the page.", {}, values);
  if (error.status === 409) return formError(error.message, {}, values);
  if (error.status === 422) {
    const errors = error.fieldErrors;
    return formError(Object.keys(errors).length > 0 ? "Please review the highlighted fields." : error.message, errors, values);
  }
  if (error.status >= 500) return formError("The service is temporarily unavailable. Please try again shortly.", {}, values);
  return formError(error.message, {}, values);
}

/** Converts submitted form fields to the API body, using the field definitions. */
export function parseFields(fields: FieldDef[], formData: FormData, mode: "create" | "update") {
  const body: Record<string, unknown> = {};
  const values: Record<string, string> = {};
  for (const field of fields) {
    const raw = formData.get(field.name);
    const value = typeof raw === "string" ? raw.trim() : "";
    values[field.name] = field.kind === "lines" ? (typeof raw === "string" ? raw : "") : value;

    switch (field.kind) {
      case "boolean":
        body[field.name] = raw === "on";
        values[field.name] = raw === "on" ? "on" : "";
        break;
      case "number":
        if (value !== "") body[field.name] = Number(value.replace(",", "."));
        else if (mode === "update") body[field.name] = Number.NaN; // the API reports "required"
        break;
      case "lines":
        body[field.name] = value
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        break;
      case "image":
      case "email":
        body[field.name] = value === "" ? null : value;
        break;
      default:
        // Optional text: "" means "clear it"; the API stores null.
        body[field.name] = value;
    }
  }
  return { body, values };
}

