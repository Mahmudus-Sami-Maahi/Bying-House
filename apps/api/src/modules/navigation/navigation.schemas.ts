import { z } from 'zod';
import { isSafeHref } from '../../common/content/href.js';
import { auditFields, optionalText, orderBody, text } from '../../common/content/schemas.js';

export const menuKeyParam = z.string().regex(/^[a-z][a-z0-9_]*$/, 'Unknown menu.');

/** Site-relative path ("/about", "/contact?type=sample") or an https URL (rules in common/content/href.ts). */
const hrefField = z
  .string()
  .trim()
  .max(500)
  .refine((value) => isSafeHref(value, ['path', 'https']), 'Use a site path such as /about or an https:// link.');

export const createNavItemSchema = z.strictObject({
  label: text(80),
  href: hrefField.nullable().default(null),
  description: optionalText(200).default(null),
  /** A top-level item of the same menu; items nest one level deep. */
  parentId: z.uuid().nullable().default(null),
  isVisible: z.boolean().default(true),
});
export type CreateNavItemBody = z.infer<typeof createNavItemSchema>;

export const updateNavItemSchema = z
  .strictObject({
    label: text(80),
    href: hrefField.nullable(),
    description: optionalText(200),
    parentId: z.uuid().nullable(),
    isVisible: z.boolean(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' });
export type UpdateNavItemBody = z.infer<typeof updateNavItemSchema>;

/** Reorders the top-level items (parentId null) or the children of one item. */
export const navOrderSchema = orderBody.extend({ parentId: z.uuid().nullable().default(null) });
export type NavOrderBody = z.infer<typeof navOrderSchema>;

const navItemBase = z.object({
  id: z.uuid(),
  label: z.string(),
  href: z.string().nullable(),
  description: z.string().nullable(),
  parentId: z.uuid().nullable(),
  position: z.number().int(),
  isVisible: z.boolean(),
  ...auditFields,
});

export const navItemSchema = navItemBase.extend({ children: z.array(navItemBase) });
export type NavItemView = z.infer<typeof navItemSchema>;

export const navMenuSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  name: z.string(),
  items: z.array(navItemSchema),
});
export type NavMenuView = z.infer<typeof navMenuSchema>;

export const navigationResponseSchema = z.object({ data: z.array(navMenuSchema) });
export const navItemResponseSchema = z.object({ data: navItemSchema });

/** Public shape: only visible items, no admin fields. */
const publicNavItemBase = z.object({
  label: z.string(),
  href: z.string().nullable(),
  description: z.string().nullable(),
});
export const publicNavItemSchema = publicNavItemBase.extend({ children: z.array(publicNavItemBase) });
export type PublicNavItem = z.infer<typeof publicNavItemSchema>;
