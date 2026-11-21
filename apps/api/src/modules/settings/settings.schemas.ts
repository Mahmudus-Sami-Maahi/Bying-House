import { z } from 'zod';
import {
  auditFields,
  mediaViewSchema,
  optionalMediaId,
  optionalText,
  text,
  textList,
} from '../../common/content/schemas.js';

const emailField = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));

export const phoneSchema = z.strictObject({
  display: text(40),
  e164: z
    .string()
    .trim()
    .regex(/^\+[1-9][0-9]{6,14}$/, 'Use the international format, e.g. +8801712803762.'),
  label: optionalText(60).optional(),
});

/** Every field may be sent; omitted fields keep their value. Phones, when sent, replace the whole list. */
export const updateSettingsSchema = z
  .strictObject({
    siteName: text(120),
    shortName: text(60),
    legalName: text(160),
    tagline: text(255),
    description: text(1000),
    primaryEmail: emailField,
    secondaryEmail: emailField.nullable(),
    whatsappNumber: z
      .string()
      .trim()
      .regex(/^[1-9][0-9]{6,14}$/, 'Digits only, with country code and no "+", e.g. 8801712803762.')
      .nullable(),
    addressLine1: text(200),
    addressLine2: optionalText(200),
    city: text(100),
    postalCode: optionalText(20),
    country: text(100),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Two-letter country code, e.g. BD.'),
    mapQuery: optionalText(255),
    businessHours: optionalText(255),
    defaultSeoTitle: text(160),
    defaultSeoDescription: text(320),
    seoKeywords: textList(100, 30),
    logoId: optionalMediaId,
    defaultOgImageId: optionalMediaId,
    phones: z.array(phoneSchema).min(1, 'Add at least one phone number.').max(10),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' });
export type UpdateSettingsBody = z.infer<typeof updateSettingsSchema>;

const phoneViewSchema = z.object({ id: z.uuid(), display: z.string(), e164: z.string(), label: z.string().nullable() });

export const settingsSchema = z.object({
  siteName: z.string(),
  shortName: z.string(),
  legalName: z.string(),
  tagline: z.string(),
  description: z.string(),
  primaryEmail: z.string(),
  secondaryEmail: z.string().nullable(),
  whatsappNumber: z.string().nullable(),
  addressLine1: z.string(),
  addressLine2: z.string().nullable(),
  city: z.string(),
  postalCode: z.string().nullable(),
  country: z.string(),
  countryCode: z.string(),
  mapQuery: z.string().nullable(),
  businessHours: z.string().nullable(),
  defaultSeoTitle: z.string(),
  defaultSeoDescription: z.string(),
  seoKeywords: z.array(z.string()),
  logo: mediaViewSchema.nullable(),
  defaultOgImage: mediaViewSchema.nullable(),
  phones: z.array(phoneViewSchema),
  ...auditFields,
});
export type SettingsView = z.infer<typeof settingsSchema>;

export const settingsResponseSchema = z.object({ data: settingsSchema });
