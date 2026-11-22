import { z } from 'zod';
import { isSafeHref } from '../../common/content/href.js';
import { iconKeyField } from '../../common/content/schemas.js';

/*
 * A tiny field language for page sections (design §10.3).
 *
 * Each section type lists its fields once. From that list the API builds the
 * Zod schema that validates `PageSection.data`, and `GET /admin/section-types`
 * returns the same list so the admin panel can draw the editing form. One
 * source of truth: a field cannot be validated one way and edited another.
 */

interface FieldBase {
  name: string;
  label: string;
  hint?: string;
}

export interface TextField extends FieldBase {
  kind: 'text';
  max: number;
  optional?: boolean;
  /** Drawn as a textarea. */
  multiline?: boolean;
}

/** Several paragraphs; edited in one textarea, separated by a blank line. */
export interface ParagraphsField extends FieldBase {
  kind: 'paragraphs';
  max: number;
  maxItems: number;
  optional?: boolean;
}

/** A list of short texts; edited one per line. */
export interface LinesField extends FieldBase {
  kind: 'lines';
  max: number;
  maxItems: number;
  optional?: boolean;
}

/** A site path or https link. */
export interface LinkField extends FieldBase {
  kind: 'href';
  optional?: boolean;
}

export interface ImageField extends FieldBase {
  kind: 'image';
  optional?: boolean;
}

export interface IconField extends FieldBase {
  kind: 'icon';
}

export interface SelectField extends FieldBase {
  kind: 'select';
  options: readonly { value: string; label: string }[];
  default: string;
}

export interface BooleanField extends FieldBase {
  kind: 'boolean';
  default: boolean;
}

export interface NumberField extends FieldBase {
  kind: 'number';
  min: number;
  max: number;
  optional?: boolean;
}

export interface ColorField extends FieldBase {
  kind: 'color';
  /** Used when the value is missing (site theme colours); section colours stay required. */
  default?: string;
}

/** A repeatable group of fields (cards, steps, slides…). Items cannot nest further. */
export interface ListField extends FieldBase {
  kind: 'list';
  itemLabel: string;
  min: number;
  max: number;
  fields: readonly ScalarField[];
}

export type ScalarField =
  | TextField
  | ParagraphsField
  | LinesField
  | LinkField
  | ImageField
  | IconField
  | SelectField
  | BooleanField
  | NumberField
  | ColorField;

export type SectionField = ScalarField | ListField;

// --- Field helpers (keep the type definitions short and readable) -------------

export const f = {
  text: (name: string, label: string, max: number, extra: Partial<TextField> = {}): TextField => ({
    kind: 'text',
    name,
    label,
    max,
    ...extra,
  }),
  textarea: (name: string, label: string, max: number, extra: Partial<TextField> = {}): TextField => ({
    kind: 'text',
    name,
    label,
    max,
    multiline: true,
    ...extra,
  }),
  paragraphs: (name: string, label: string, extra: Partial<ParagraphsField> = {}): ParagraphsField => ({
    kind: 'paragraphs',
    name,
    label,
    max: 2000,
    maxItems: 12,
    hint: 'Separate paragraphs with a blank line.',
    ...extra,
  }),
  lines: (name: string, label: string, extra: Partial<LinesField> = {}): LinesField => ({
    kind: 'lines',
    name,
    label,
    max: 200,
    maxItems: 40,
    hint: 'One per line.',
    ...extra,
  }),
  href: (name: string, label: string, extra: Partial<LinkField> = {}): LinkField => ({
    kind: 'href',
    name,
    label,
    hint: 'A page of this site, e.g. /contact?type=sample, or an https:// link.',
    ...extra,
  }),
  image: (name: string, label: string, extra: Partial<ImageField> = {}): ImageField => ({
    kind: 'image',
    name,
    label,
    ...extra,
  }),
  icon: (name = 'icon', label = 'Icon'): IconField => ({ kind: 'icon', name, label }),
  select: (
    name: string,
    label: string,
    options: readonly { value: string; label: string }[],
    defaultValue: string,
    extra: Partial<SelectField> = {},
  ): SelectField => ({ kind: 'select', name, label, options, default: defaultValue, ...extra }),
  boolean: (name: string, label: string, defaultValue: boolean, extra: Partial<BooleanField> = {}): BooleanField => ({
    kind: 'boolean',
    name,
    label,
    default: defaultValue,
    ...extra,
  }),
  number: (name: string, label: string, min: number, max: number, extra: Partial<NumberField> = {}): NumberField => ({
    kind: 'number',
    name,
    label,
    min,
    max,
    ...extra,
  }),
  color: (name: string, label: string, extra: Partial<ColorField> = {}): ColorField => ({ kind: 'color', name, label, ...extra }),
  list: (
    name: string,
    label: string,
    itemLabel: string,
    fields: readonly ScalarField[],
    limits: { min?: number; max: number; hint?: string },
  ): ListField => ({
    kind: 'list',
    name,
    label,
    itemLabel,
    fields,
    min: limits.min ?? 0,
    max: limits.max,
    ...(limits.hint ? { hint: limits.hint } : {}),
  }),
};

// --- Field → Zod ------------------------------------------------------------------

/** Site path ("/about", "/contact?type=sample", "#overview"), https link, mailto: or tel: (rules in common/content/href.ts). */
const HREF_MESSAGE = 'Use a site path such as /about or an https:// link.';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const optionalString = (max: number) => z.string().trim().max(max, `At most ${max} characters.`).default('');
const requiredString = (max: number) => z.string().trim().min(1, 'Required.').max(max, `At most ${max} characters.`);

function scalarSchema(field: ScalarField): z.ZodType {
  switch (field.kind) {
    case 'text':
      return field.optional ? optionalString(field.max) : requiredString(field.max);
    case 'paragraphs':
    case 'lines': {
      const list = z
        .array(requiredString(field.max))
        .max(field.maxItems, `At most ${field.maxItems} entries.`);
      return field.optional ? list.default([]) : list.min(1, 'Add at least one entry.');
    }
    case 'href': {
      const href = z.string().trim().max(500).refine((value) => isSafeHref(value), HREF_MESSAGE);
      return field.optional ? z.union([z.literal(''), href]).default('') : href;
    }
    case 'image':
      return field.optional ? z.uuid('Choose an image.').nullable().default(null) : z.uuid('Choose an image.');
    case 'icon':
      return iconKeyField;
    case 'select': {
      const values = field.options.map((option) => option.value) as [string, ...string[]];
      return z.enum(values).default(field.default);
    }
    case 'boolean':
      return z.boolean().default(field.default);
    case 'number': {
      const number = z.number().int().min(field.min).max(field.max);
      return field.optional ? number.nullable().default(null) : number;
    }
    case 'color': {
      const color = z.string().trim().regex(HEX_COLOR, 'Use a colour code such as #2e3a5c.').toLowerCase();
      return field.default ? color.default(field.default) : color;
    }
  }
}

function fieldSchema(field: SectionField): z.ZodType {
  if (field.kind !== 'list') return scalarSchema(field);
  const item = z.object(Object.fromEntries(field.fields.map((sub) => [sub.name, scalarSchema(sub)])));
  let list = z.array(item).max(field.max, `At most ${field.max} entries.`);
  if (field.min > 0) list = list.min(field.min, `Add at least ${field.min}.`);
  return list.default([]);
}

/** Zod schema for a section's `data`. Unknown keys are dropped. */
export function dataSchemaFor(fields: readonly SectionField[]): z.ZodObject {
  return z.object(Object.fromEntries(fields.map((field) => [field.name, fieldSchema(field)])));
}

/**
 * Every image id inside `data` with its path ("image", "slides.0.image"), so
 * the service can check they exist and the public endpoint can resolve them.
 */
export function imageRefs(fields: readonly SectionField[], data: Record<string, unknown>): { path: string; id: string }[] {
  const refs: { path: string; id: string }[] = [];
  for (const field of fields) {
    if (field.kind === 'image') {
      const id = data[field.name];
      if (typeof id === 'string') refs.push({ path: field.name, id });
    } else if (field.kind === 'list') {
      const items = Array.isArray(data[field.name]) ? (data[field.name] as Record<string, unknown>[]) : [];
      for (const [index, item] of items.entries()) {
        for (const sub of field.fields) {
          const id = sub.kind === 'image' ? item[sub.name] : undefined;
          if (typeof id === 'string') refs.push({ path: `${field.name}.${index}.${sub.name}`, id });
        }
      }
    }
  }
  return refs;
}

/** Returns a copy of `data` with each image id replaced by `resolve(id)`. */
export function mapImages<T>(
  fields: readonly SectionField[],
  data: Record<string, unknown>,
  resolve: (id: string) => T,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  for (const field of fields) {
    if (field.kind === 'image') {
      const id = data[field.name];
      out[field.name] = typeof id === 'string' ? resolve(id) : null;
    } else if (field.kind === 'list' && field.fields.some((sub) => sub.kind === 'image')) {
      const items = Array.isArray(data[field.name]) ? (data[field.name] as Record<string, unknown>[]) : [];
      out[field.name] = items.map((item) => {
        const copy: Record<string, unknown> = { ...item };
        for (const sub of field.fields) {
          if (sub.kind === 'image') copy[sub.name] = typeof item[sub.name] === 'string' ? resolve(item[sub.name] as string) : null;
        }
        return copy;
      });
    }
  }
  return out;
}

/**
 * Returns a copy of `data` without the image `id` ("delete anyway" in the media library):
 * an image field holding it is emptied (null); a list item whose required image it was is
 * dropped. The result may no longer be valid (a required image is now empty, a list is below
 * its minimum); the caller checks that and hides the section.
 */
export function withoutImage(fields: readonly SectionField[], data: Record<string, unknown>, id: string): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  for (const field of fields) {
    if (field.kind === 'image') {
      if (data[field.name] === id) out[field.name] = null;
    } else if (field.kind === 'list' && field.fields.some((sub) => sub.kind === 'image')) {
      const items = Array.isArray(data[field.name]) ? (data[field.name] as Record<string, unknown>[]) : [];
      out[field.name] = items.flatMap((item) => {
        const copy: Record<string, unknown> = { ...item };
        for (const sub of field.fields) {
          if (sub.kind !== 'image' || item[sub.name] !== id) continue;
          if (!sub.optional) return [];
          copy[sub.name] = null;
        }
        return [copy];
      });
    }
  }
  return out;
}
