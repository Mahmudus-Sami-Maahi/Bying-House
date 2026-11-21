import "server-only";
import type { FieldDescriptor } from "./section-types";

/*
 * Turns the section editor's form fields back into section `data` using the
 * type's field descriptions. Paths match the API's error paths with "data."
 * replaced by "d.", so validation messages land on the right input.
 */

function scalar(field: FieldDescriptor, raw: FormDataEntryValue | null): unknown {
  const text = typeof raw === "string" ? raw : "";
  switch (field.kind) {
    case "boolean":
      return raw === "on";
    case "paragraphs":
      return text
        .split(/\r?\n\s*\r?\n/)
        .map((p) => p.replace(/\s*\r?\n\s*/g, " ").trim())
        .filter(Boolean);
    case "lines":
      return text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    case "image":
      return text.trim() === "" ? null : text.trim();
    case "number": {
      const value = text.trim();
      if (value === "") return null;
      const n = Number(value);
      return Number.isFinite(n) ? n : value; // the API reports "expected number"
    }
    default:
      return text.trim();
  }
}

export function parseSectionData(fields: FieldDescriptor[], formData: FormData) {
  const data: Record<string, unknown> = {};
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) if (key.startsWith("d.") && typeof value === "string") values[key] = value;

  for (const field of fields) {
    if (field.kind !== "list") {
      data[field.name] = scalar(field, formData.get(`d.${field.name}`));
      continue;
    }
    // List rows are named d.<list>.<index>.<field>; indices follow the order on screen.
    const prefix = `d.${field.name}.`;
    const indices = new Set<number>();
    for (const key of formData.keys()) {
      if (!key.startsWith(prefix)) continue;
      const index = Number(key.slice(prefix.length).split(".")[0]);
      if (Number.isInteger(index) && index >= 0) indices.add(index);
    }
    data[field.name] = [...indices]
      .sort((a, b) => a - b)
      .map((index) =>
        Object.fromEntries(
          (field.fields ?? []).map((sub) => [sub.name, scalar(sub, formData.get(`${prefix}${index}.${sub.name}`))]),
        ),
      );
  }
  return { data, values };
}

/** API error paths ("data.items.0.title") → form field names ("d.items.0.title"). */
export function toFormErrors(errors: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(errors).map(([path, message]) => [path.replace(/^data\./, "d."), message]));
}
