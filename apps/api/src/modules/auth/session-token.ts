import { createHmac, randomBytes } from 'node:crypto';

/**
 * Session tokens (design §8.2): 256 random bits, base64url (43 characters).
 * The database stores only HMAC-SHA256(SESSION_PEPPER, token): a leaked
 * database (or backup) cannot be used to sign in, and without the pepper the
 * hashes cannot even be checked against guessed tokens.
 */
export const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string, pepper: string): string {
  return createHmac('sha256', pepper).update(token).digest('hex');
}
