/** Result of an admin form action, rendered by the form (shared by server and client code). */
export interface AdminFormState {
  status: "idle" | "success" | "error";
  message: string;
  errors: Record<string, string>;
  /** Submitted values echoed back so the form keeps them after a failed submit. */
  values?: Record<string, string>;
}

export const idleForm: AdminFormState = { status: "idle", message: "", errors: {} };

export function formError(message: string, errors: Record<string, string> = {}, values?: Record<string, string>): AdminFormState {
  return { status: "error", message, errors, values };
}

export function formSuccess(message: string): AdminFormState {
  return { status: "success", message, errors: {} };
}

/** Fields whose value is used exactly as typed: spaces are part of a password (Phase 12). */
const UNTRIMMED = /password/i;

/** Reads string fields from FormData (trimmed, except password fields). Missing fields become "". */
export function fields<K extends string>(formData: FormData, names: readonly K[]): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const name of names) {
    const raw = formData.get(name);
    out[name] = typeof raw === "string" ? (UNTRIMMED.test(name) ? raw : raw.trim()) : "";
  }
  return out;
}
