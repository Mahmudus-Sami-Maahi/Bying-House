import { z } from 'zod';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password-policy.js';

/** Emails are compared and stored lowercase (the database enforces it too). */
export const emailField = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));

/** A new password: length here; the rest of the policy is checked by the service (422 PASSWORD_TOO_WEAK). */
export const newPasswordField = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters.`);

export const loginSchema = z.strictObject({
  email: emailField,
  // Not checked against the policy (old passwords must still work), only capped to bound hashing work.
  password: z.string().min(1, 'Enter your password.').max(1024),
});
export type LoginBody = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(1024),
  newPassword: newPasswordField,
});
export type ChangePasswordBody = z.infer<typeof changePasswordSchema>;

export const uuidParam = z.uuid('Must be a valid ID.');

// --- Response shapes (for OpenAPI; the web app generates its types from them) ---

export const adminProfileSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  role: z.object({ key: z.string(), name: z.string() }),
  permissions: z.array(z.string()),
});

export const loginResponseSchema = z.object({
  data: z.object({
    token: z.string().describe('Session token. Send as `Authorization: Bearer <token>`. Shown only once.'),
    expiresAt: z.iso.datetime().describe('Absolute expiry; sign in again after this time.'),
    idleTimeoutMinutes: z.number().int().describe('The session ends after this many minutes without requests.'),
    admin: adminProfileSchema,
  }),
});

export const meResponseSchema = z.object({ data: adminProfileSchema });

export const sessionsResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.uuid(),
      current: z.boolean(),
      createdAt: z.iso.datetime(),
      lastSeenAt: z.iso.datetime(),
      expiresAt: z.iso.datetime(),
      ip: z.string().nullable(),
      userAgent: z.string().nullable(),
    }),
  ),
});
