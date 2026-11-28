import { z } from 'zod';
import { mediaViewSchema } from '../../common/content/schemas.js';
import { paginationQuery } from '../../common/http/pagination.js';
import { mediaFolderSchema } from './media-folders.js';

/* Request and response shapes of the media library (design §7.3 "Media", §11). */

const altText = z
  .string()
  .trim()
  .min(1, 'Describe the image for visitors who cannot see it.')
  .max(300, 'At most 300 characters.');

export const listMediaQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional().describe('Search alt text, file name or URL'),
  source: z.enum(['UPLOAD', 'EXTERNAL']).optional(),
  /** Only the images of one admin section (media-folders.ts). */
  folder: mediaFolderSchema.optional(),
  /** true: only images deleted in the last days (they can still be restored). */
  deleted: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});
export type ListMediaQuery = z.infer<typeof listMediaQuery>;

/** Multipart text fields sent with the file. */
export const uploadFieldsSchema = z.object({ alt: altText, folder: mediaFolderSchema.default('general') });
export type UploadFields = z.infer<typeof uploadFieldsSchema>;

/** Change the description and/or move the image to another admin section. */
export const updateMediaSchema = z
  .strictObject({ alt: altText, folder: mediaFolderSchema })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' });
export type UpdateMediaBody = z.infer<typeof updateMediaSchema>;

export const mediaItemSchema = mediaViewSchema.extend({
  source: z.enum(['UPLOAD', 'EXTERNAL']),
  /** The admin section the image belongs to. */
  folder: mediaFolderSchema,
  mimeType: z.string().nullable(),
  sizeBytes: z.number().int().nullable(),
  originalFilename: z.string().nullable(),
  externalUrl: z.string().nullable(),
  uploadedBy: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
});
export type MediaItem = z.infer<typeof mediaItemSchema>;

export const USAGE_KINDS = [
  'settings_logo',
  'settings_og_image',
  'page_og_image',
  'page_section',
  'category_cover',
  'category_gallery',
  'style',
  'certification',
  'sustainability_pillar',
  'team_member',
  'site_block',
] as const;

/** One place an image is used. `parentId` is the page or category the item belongs to. */
export const mediaUsageSchema = z.object({
  kind: z.enum(USAGE_KINDS),
  id: z.string(),
  parentId: z.string().nullable(),
  label: z.string(),
});
export type MediaUsage = z.infer<typeof mediaUsageSchema>;

/** Result of "delete anyway" (POST /admin/media/{id}/delete-everywhere). */
export const deleteEverywhereResultSchema = z.object({
  /** How many places the image was removed from. */
  removedFrom: z.number().int(),
  /** Page sections hidden because they no longer had the images they need. */
  hiddenSections: z.number().int(),
});
