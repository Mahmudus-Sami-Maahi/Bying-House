import { z } from 'zod';
import { sectionFieldSchema } from '../pages/pages.schemas.js';
import { BLOCK_KEYS } from './block-types.js';

export const blockKeyParam = z.enum(BLOCK_KEYS);

/** Body of PUT /admin/site-blocks/:key — the whole block (missing fields take their defaults). */
export const updateBlockSchema = z.strictObject({
  data: z.record(z.string(), z.unknown()),
});
export type UpdateBlockBody = z.infer<typeof updateBlockSchema>;

export const adminBlockSchema = z.object({
  key: z.enum(BLOCK_KEYS),
  name: z.string(),
  description: z.string(),
  /** Drives the editor (same field descriptors as page sections). */
  fields: z.array(sectionFieldSchema),
  /** Current values with defaults filled in; image fields hold media ids. */
  data: z.record(z.string(), z.unknown()),
  /** null when the block was never saved (the website shows the defaults). */
  updatedAt: z.iso.datetime().nullable(),
  /** Theme only: the colours in effect (preset or custom), keyed like the colour fields. */
  palette: z.record(z.string(), z.string()).optional(),
  /** Theme only: each colour scheme's colours, for the editor's live preview. */
  presets: z.record(z.string(), z.record(z.string(), z.string())).optional(),
});
export type AdminBlockView = z.infer<typeof adminBlockSchema>;

/** Public: blocks keyed by name; image fields hold `{ id, url, alt, width, height }` or null. */
export const publicBlocksSchema = z.object({
  header: z.record(z.string(), z.unknown()),
  footer: z.record(z.string(), z.unknown()),
  intro: z.record(z.string(), z.unknown()),
  /** `palette` holds the colours in effect, keyed like the colour fields. */
  theme: z.record(z.string(), z.unknown()),
  /** Indexing switch and webmaster-tool verification codes (SEO). */
  search: z.record(z.string(), z.unknown()),
  /** Structured-data details: kind of business and other profiles (SEO). */
  organization: z.record(z.string(), z.unknown()),
});
