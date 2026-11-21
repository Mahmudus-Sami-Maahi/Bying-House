import { z } from 'zod';
import { paginationMetaSchema, paginationQuery } from '../../common/http/pagination.js';
import { emailField, newPasswordField } from '../auth/auth.schemas.js';

const nameField = z.string().trim().min(1, 'Enter a name.').max(120);
const roleKeyField = z.string().regex(/^[A-Z][A-Z_]*$/, 'Must be a role key such as OWNER, EDITOR or SALES.');

export const listAdminUsersQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional().describe('Search in name and email'),
});
export type ListAdminUsersQuery = z.infer<typeof listAdminUsersQuery>;

export const createAdminUserSchema = z.strictObject({
  email: emailField,
  name: nameField,
  roleKey: roleKeyField,
  /** Initial password, set by the Owner and shared with the person, who should change it after signing in. */
  password: newPasswordField,
});
export type CreateAdminUserBody = z.infer<typeof createAdminUserSchema>;

export const updateAdminUserSchema = z
  .strictObject({
    name: nameField.optional(),
    roleKey: roleKeyField.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Send at least one field to change.',
  });
export type UpdateAdminUserBody = z.infer<typeof updateAdminUserSchema>;

export const resetPasswordSchema = z.strictObject({
  password: newPasswordField,
});
export type ResetPasswordBody = z.infer<typeof resetPasswordSchema>;

// --- Responses ---

export const adminUserSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  role: z.object({ key: z.string(), name: z.string() }),
  isActive: z.boolean(),
  lockedUntil: z.iso.datetime().nullable().describe('Set while the account is locked after failed sign-ins'),
  lastLoginAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const adminUserResponseSchema = z.object({ data: adminUserSchema });
export const adminUserListResponseSchema = z.object({
  data: z.array(adminUserSchema),
  meta: paginationMetaSchema,
});

export const roleListResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.uuid(),
      key: z.string(),
      name: z.string(),
      description: z.string().nullable(),
      permissions: z.array(z.string()),
      userCount: z.number().int(),
    }),
  ),
});
