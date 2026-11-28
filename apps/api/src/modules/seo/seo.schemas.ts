import { z } from 'zod';

const issueSchema = z.object({ level: z.enum(['warning', 'info']), message: z.string() });

export const seoOverviewSchema = z.object({
  site: z.object({
    siteName: z.string(),
    defaultTitle: z.string(),
    defaultDescription: z.string(),
    hasDefaultImage: z.boolean(),
    allowIndexing: z.boolean(),
    issues: z.array(issueSchema),
  }),
  items: z.array(
    z.object({
      kind: z.enum(['page', 'category']),
      id: z.uuid(),
      name: z.string(),
      path: z.string(),
      published: z.boolean(),
      seoTitle: z.string().nullable(),
      seoDescription: z.string().nullable(),
      fallbackDescription: z.string().optional(),
      hasImage: z.boolean(),
      noIndex: z.boolean(),
      /** The title in search results and on the browser tab. */
      title: z.string(),
      /** The description in search results. */
      description: z.string(),
      /** Listed by search engines: published, not hidden, indexing on. */
      indexable: z.boolean(),
      issues: z.array(issueSchema),
    }),
  ),
  summary: z.object({ total: z.number().int(), indexable: z.number().int(), withWarnings: z.number().int() }),
});
