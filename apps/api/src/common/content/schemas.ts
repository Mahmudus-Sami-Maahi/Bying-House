import { z } from 'zod';

/* Zod building blocks shared by every content module. Limits mirror the column sizes in schema.prisma. */

export const contentStatus = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export type ContentStatus = z.infer<typeof contentStatus>;

export const slugField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens, e.g. "denim-jeans".');

/** Icon identifier the website maps to an icon, e.g. "search-check". */
export const iconKeyField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens, e.g. "search-check".');

export const text = (max: number) => z.string().trim().min(1, 'Required.').max(max, `At most ${max} characters.`);
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters.`)
    .transform((value) => (value === '' ? null : value))
    .nullable();

/** An ordered list of short texts (fabrics, finishes, bullet points…). */
export const textList = (itemMax: number, max = 50) =>
  z.array(z.string().trim().min(1, 'Empty entries are not allowed.').max(itemMax)).max(max);

export const mediaIdField = z.uuid('Choose an image.');
export const optionalMediaId = z.uuid().nullable();

/** Body of every `PUT …/order` endpoint: all ids of the list, in the new order. */
export const orderBody = z.strictObject({ ids: z.array(z.uuid()).min(1).max(500) });
export type OrderBody = z.infer<typeof orderBody>;

/** `?status=` filter for admin lists. */
export const statusQuery = z.object({ status: contentStatus.optional() });

/** Response shape of an image reference. */
export const mediaViewSchema = z.object({
  id: z.uuid(),
  url: z.string(),
  alt: z.string(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
});

export const auditFields = {
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
};

export const publishable = {
  status: contentStatus,
  publishedAt: z.iso.datetime().nullable(),
  position: z.number().int(),
};

/**
 * `.partial()` for PATCH bodies. Zod 4 keeps field defaults inside `.partial()`, so a PATCH that
 * leaves a field out would silently reset it to its default (e.g. clearing a team member's e-mail
 * or a category's SEO title). This drops the defaults first: a field that is not sent stays
 * `undefined`, which Prisma treats as "leave unchanged" (Phase 12).
 */
export function patchOf<T extends z.ZodObject>(schema: T): ReturnType<T['partial']> {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, type]) => [key, type instanceof z.ZodDefault ? type.unwrap() : type]),
  );
  return schema.extend(shape).partial() as ReturnType<T['partial']>;
}
