/*
 * Shape of the section-type descriptions served by GET /admin/section-types
 * (apps/api …/pages/section-fields.ts). The editor form is drawn from them, so
 * the admin never needs a code change when a field is added to a type.
 */

export type ScalarKind = "text" | "paragraphs" | "lines" | "href" | "image" | "icon" | "select" | "boolean" | "number" | "color";

export interface FieldDescriptor {
  kind: ScalarKind | "list";
  name: string;
  label: string;
  hint?: string;
  optional?: boolean;
  multiline?: boolean;
  max?: number;
  maxItems?: number;
  min?: number;
  options?: { value: string; label: string }[];
  default?: string | boolean;
  itemLabel?: string;
  fields?: FieldDescriptor[];
}

export interface SectionTypeDescriptor {
  type: string;
  name: string;
  description: string;
  fields: FieldDescriptor[];
}

/** Form field names: "d.title", "d.items.0.title". */
export const fieldName = (name: string, list?: { name: string; index: number }) =>
  list ? `d.${list.name}.${list.index}.${name}` : `d.${name}`;

/** Short description of a section for lists ("Who we are — A global sourcing partner…"). */
export function sectionSummary(data: Record<string, unknown>): string {
  for (const key of ["title", "headline", "label", "eyebrow", "intro"]) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}
