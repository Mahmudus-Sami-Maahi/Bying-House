import { z } from 'zod';
import { auditFields, contentStatus, mediaViewSchema, optionalText, text } from '../../common/content/schemas.js';
import { SECTION_TYPE_KEYS } from './section-types.js';

/* Request and response shapes of the pages module (design §7.3 "Pages", §10.3). */

/** Section key: stable id within its page, also the HTML anchor ("overview" → #overview). Format enforced by the database too. */
export const sectionKeyField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9_]*$/, 'Use lowercase letters, numbers and underscores, starting with a letter, e.g. "why_us".');

const sectionData = z.record(z.string(), z.unknown());

// --- Requests --------------------------------------------------------------------------

export const updatePageSchema = z
  .strictObject({
    title: text(160),
    seoTitle: optionalText(160),
    seoDescription: optionalText(320),
    ogImageId: z.uuid('Choose an image.').nullable(),
    /** Hide from search engines (noindex, left out of the sitemap). */
    noIndex: z.boolean(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' });
export type UpdatePageBody = z.infer<typeof updatePageSchema>;

export const createSectionSchema = z.strictObject({
  type: z.enum(SECTION_TYPE_KEYS, 'Unknown section type.'),
  /** Defaults to the type name ("hero", "hero-2"…). */
  key: sectionKeyField.optional(),
  data: sectionData,
  isVisible: z.boolean().default(true),
  /** Insert after this section of the same page; omitted = at the end. */
  afterId: z.uuid().optional(),
});
export type CreateSectionBody = z.infer<typeof createSectionSchema>;

export const updateSectionSchema = z
  .strictObject({ key: sectionKeyField, data: sectionData, isVisible: z.boolean() })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' });
export type UpdateSectionBody = z.infer<typeof updateSectionSchema>;

// --- Responses -------------------------------------------------------------------------

export const sectionSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  type: z.string(),
  position: z.number().int(),
  isVisible: z.boolean(),
  /** Validated by the type's schema; image fields hold media ids. */
  data: sectionData,
  schemaVersion: z.number().int(),
  ...auditFields,
});
export type SectionView = z.infer<typeof sectionSchema>;

const pageFields = {
  id: z.uuid(),
  slug: z.string(),
  path: z.string(),
  title: z.string(),
  status: contentStatus,
  publishedAt: z.iso.datetime().nullable(),
  /** Hidden from search engines (noindex, left out of the sitemap). */
  noIndex: z.boolean(),
  ...auditFields,
};

export const pageSummarySchema = z.object({ ...pageFields, sectionCount: z.number().int() });
export type PageSummary = z.infer<typeof pageSummarySchema>;

export const pageSchema = z.object({
  ...pageFields,
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  ogImageId: z.uuid().nullable(),
  ogImage: mediaViewSchema.nullable(),
  sections: z.array(sectionSchema),
});
export type PageView = z.infer<typeof pageSchema>;

/** One field of a section type, as the admin editor needs it (see section-fields.ts). */
const scalarFieldSchema = z.object({
  kind: z.enum(['text', 'paragraphs', 'lines', 'href', 'image', 'icon', 'select', 'boolean', 'number', 'color']),
  name: z.string(),
  label: z.string(),
  hint: z.string().optional(),
  optional: z.boolean().optional(),
  multiline: z.boolean().optional(),
  max: z.number().int().optional(),
  maxItems: z.number().int().optional(),
  min: z.number().int().optional(),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  default: z.union([z.string(), z.boolean()]).optional(),
});
export const sectionFieldSchema = scalarFieldSchema.extend({
  kind: z.enum([...scalarFieldSchema.shape.kind.options, 'list']),
  itemLabel: z.string().optional(),
  fields: z.array(scalarFieldSchema).optional(),
});

export const sectionTypeSchema = z.object({
  type: z.string(),
  name: z.string(),
  description: z.string(),
  fields: z.array(sectionFieldSchema),
});

export const publicSectionSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  type: z.string(),
  /** Image fields hold `{ id, url, alt, width, height }` (or null when the image was deleted). */
  data: sectionData,
});

export const publicPageSchema = z.object({
  slug: z.string(),
  path: z.string(),
  title: z.string(),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  ogImage: mediaViewSchema.nullable(),
  /** The website marks the page noindex and leaves it out of the sitemap. */
  noIndex: z.boolean(),
  updatedAt: z.iso.datetime(),
  sections: z.array(publicSectionSchema),
});
export type PublicPageView = z.infer<typeof publicPageSchema>;

export const publicPageListSchema = z.array(
  z.object({ slug: z.string(), path: z.string(), noIndex: z.boolean(), updatedAt: z.iso.datetime() }),
);
