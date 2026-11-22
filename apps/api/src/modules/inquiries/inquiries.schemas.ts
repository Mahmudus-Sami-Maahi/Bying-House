import { z } from 'zod';
import { isSitePath } from '../../common/content/href.js';
import { slugField } from '../../common/content/schemas.js';
import { paginationQuery } from '../../common/http/pagination.js';

/*
 * Inquiry contract (design §7.4). The website validates the same rules for
 * instant feedback, but the API is the authority: everything is checked again.
 */

export const INQUIRY_TYPES = ['quotation', 'sample', 'partnership', 'general'] as const;
export const INQUIRY_STATUSES = ['NEW', 'IN_PROGRESS', 'QUOTED', 'CLOSED_WON', 'CLOSED_LOST', 'SPAM'] as const;

const required = (label: string, min: number, max: number) =>
  z
    .string(`${label} is required.`)
    .trim()
    .min(1, `${label} is required.`)
    .min(min, `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be under ${max} characters.`);
const optional = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be under ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : null));

export const submitInquirySchema = z.object({
  type: z.enum(INQUIRY_TYPES, 'Choose a valid inquiry type.'),
  name: required('Full name', 2, 80),
  company: required('Company', 2, 120),
  email: z
    .string('Business email is required.')
    .trim()
    .toLowerCase()
    .min(1, 'Business email is required.')
    .max(120, 'Business email must be under 120 characters.')
    .pipe(z.email('Enter a valid email address.')),
  phone: optional('Phone', 20).refine((v) => v === null || /^[+()\d\s.-]{7,20}$/.test(v), 'Enter a valid phone number.'),
  country: required('Country', 1, 60),
  categorySlug: slugField.optional().nullable(),
  quantity: optional('Estimated quantity', 60),
  message: required('Message', 15, 3000),
  consent: z.literal(true, 'Please confirm so we can respond to your inquiry.'),
  /** Version of the consent sentence the visitor agreed to (kept with the inquiry). */
  consentTextVersion: z
    .string()
    .trim()
    .regex(/^[a-z0-9.-]{1,32}$/i)
    .default('2026-11'),
  /** Honeypot: people never fill it in. */
  website: z.string().max(500).optional(),
  /** Page the form was sent from. */
  sourcePath: z
    .string()
    .trim()
    .max(500)
    .refine(isSitePath, 'Use a path on this site.')
    .optional(),
});
export type SubmitInquiryBody = z.infer<typeof submitInquirySchema>;

export const listInquiriesQuery = paginationQuery.extend({
  status: z.enum(INQUIRY_STATUSES).optional(),
  type: z.enum(['QUOTATION', 'SAMPLE', 'PARTNERSHIP', 'GENERAL']).optional(),
  q: z.string().trim().max(100).optional().describe('Name, company, e-mail or message'),
  from: z.iso.date().optional().describe('Received on or after (YYYY-MM-DD, Dhaka time)'),
  to: z.iso.date().optional().describe('Received on or before (YYYY-MM-DD, Dhaka time)'),
});
export type ListInquiriesQuery = z.infer<typeof listInquiriesQuery>;

export const exportInquiriesQuery = listInquiriesQuery.omit({ page: true, pageSize: true });
export type ExportInquiriesQuery = z.infer<typeof exportInquiriesQuery>;

export const updateInquirySchema = z
  .strictObject({
    status: z.enum(INQUIRY_STATUSES),
    handledById: z.uuid().nullable(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' });
export type UpdateInquiryBody = z.infer<typeof updateInquirySchema>;

export const noteSchema = z.strictObject({
  body: z.string().trim().min(1, 'Write a note.').max(5000, 'At most 5000 characters.'),
});

// --- Responses ---------------------------------------------------------------------------

const person = z.object({ id: z.uuid(), name: z.string() }).nullable();

export const inquirySummarySchema = z.object({
  id: z.uuid(),
  type: z.string(),
  status: z.enum(INQUIRY_STATUSES),
  name: z.string(),
  company: z.string().nullable(),
  email: z.string(),
  country: z.string().nullable(),
  category: z.string().nullable(),
  handledBy: person,
  noteCount: z.number().int(),
  createdAt: z.iso.datetime(),
});

export const inquirySchema = inquirySummarySchema.extend({
  phone: z.string().nullable(),
  quantity: z.string().nullable(),
  message: z.string(),
  categorySlug: z.string().nullable(),
  consentAt: z.iso.datetime(),
  consentTextVersion: z.string(),
  sourcePath: z.string().nullable(),
  userAgent: z.string().nullable(),
  updatedAt: z.iso.datetime(),
  notes: z.array(z.object({ id: z.uuid(), body: z.string(), author: person, createdAt: z.iso.datetime() })),
  emails: z.array(
    z.object({
      id: z.uuid(),
      kind: z.enum(['INQUIRY_NOTIFICATION', 'INQUIRY_ACKNOWLEDGEMENT']),
      to: z.array(z.string()),
      status: z.enum(['PENDING', 'SENDING', 'SENT', 'FAILED']),
      attempts: z.number().int(),
      lastError: z.string().nullable(),
      sentAt: z.iso.datetime().nullable(),
    }),
  ),
});

export const inquiryStatsSchema = z.object({
  byStatus: z.record(z.enum(INQUIRY_STATUSES), z.number().int()),
  newLast7Days: z.number().int(),
  emails: z.object({
    pending: z.number().int(),
    failed: z.number().int(),
    transport: z.enum(['smtp', 'file', 'disabled']),
  }),
});
