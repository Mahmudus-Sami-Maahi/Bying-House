import { z } from 'zod';
import {
  auditFields,
  contentStatus,
  mediaIdField,
  mediaViewSchema,
  optionalText,
  orderBody,
  publishable,
  slugField,
  text,
  textList,
  patchOf,
} from '../../common/content/schemas.js';

// --- Categories ---------------------------------------------------------------

const categoryFields = z.strictObject({
  slug: slugField,
  name: text(120),
  shortName: text(60),
  tagline: text(255),
  description: text(2000),
  /**
   * Banner image of the category page and card; null = no banner. No default here: `.partial()` keeps
   * defaults, so an update that leaves the banner out would otherwise remove it.
   */
  coverId: mediaIdField.nullable(),
  fabrics: textList(120, 30),
  finishes: textList(120, 30),
  moq: text(80),
  leadTime: text(80),
  sizes: text(120),
  seoTitle: optionalText(160).default(null),
  seoDescription: optionalText(320).default(null),
  /** Hide from search engines (noindex, left out of the sitemap). */
  noIndex: z.boolean().default(false),
});

export const createCategorySchema = categoryFields.extend({
  coverId: mediaIdField.nullable().default(null),
  status: contentStatus.default('DRAFT'),
  /** Gallery images in order (optional). */
  galleryIds: z.array(z.uuid()).max(20).default([]),
});
export type CreateCategoryBody = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = patchOf(categoryFields)
  .extend({ status: contentStatus.optional() })
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' });
export type UpdateCategoryBody = z.infer<typeof updateCategorySchema>;

/** Replaces the whole gallery with these images, in this order. */
export const gallerySchema = z.strictObject({ mediaIds: z.array(z.uuid()).max(20) });
export type GalleryBody = z.infer<typeof gallerySchema>;

export const categoryOrderSchema = orderBody;

// --- Styles -------------------------------------------------------------------

const styleFields = z.strictObject({
  name: text(120),
  imageId: mediaIdField,
  fabric: text(160),
  detail: text(255),
});

export const createStyleSchema = styleFields.extend({ status: contentStatus.default('DRAFT') });
export type CreateStyleBody = z.infer<typeof createStyleSchema>;

export const updateStyleSchema = patchOf(styleFields)
  .extend({ status: contentStatus.optional() })
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' });
export type UpdateStyleBody = z.infer<typeof updateStyleSchema>;

// --- Responses ----------------------------------------------------------------

export const styleSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  name: z.string(),
  image: mediaViewSchema,
  fabric: z.string(),
  detail: z.string(),
  ...publishable,
  ...auditFields,
});
export type StyleView = z.infer<typeof styleSchema>;

export const categorySummarySchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  shortName: z.string(),
  tagline: z.string(),
  description: z.string(),
  /** Banner image, or null when the category has none. */
  cover: mediaViewSchema.nullable(),
  moq: z.string(),
  leadTime: z.string(),
  sizes: z.string(),
  /** Hidden from search engines (noindex, left out of the sitemap). */
  noIndex: z.boolean(),
  ...publishable,
  ...auditFields,
});
export type CategorySummary = z.infer<typeof categorySummarySchema>;

export const categorySchema = categorySummarySchema.extend({
  fabrics: z.array(z.string()),
  finishes: z.array(z.string()),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  gallery: z.array(mediaViewSchema),
  styles: z.array(styleSchema),
});
export type CategoryView = z.infer<typeof categorySchema>;

const neighbour = z.object({ slug: z.string(), name: z.string() });

/** Public category page: the category plus its neighbours for prev/next links. */
export const publicCategorySchema = categorySchema.extend({
  /** 1-based place among published categories, and how many there are. */
  index: z.number().int(),
  total: z.number().int(),
  previous: neighbour.nullable(),
  next: neighbour.nullable(),
});

/** One entry of the public style explorer. */
export const publicStyleSchema = styleSchema.extend({ categorySlug: z.string(), categoryName: z.string() });
