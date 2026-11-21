import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';
import { requestContext } from '../request-context.js';

export const INTERNAL_KEY_HEADER = 'x-internal-key';
export const CLIENT_IP_HEADER = 'x-client-ip';

/**
 * The visitor's IP address, as the API trusts it (design §8.2):
 * - From Next.js (server-to-server): the `X-Client-Ip` header, but ONLY when the
 *   request also carries the correct `X-Internal-Key`. Anyone else sending
 *   `X-Client-Ip` is ignored, so the header cannot be used to dodge rate limits.
 * - Otherwise: Express `req.ip`, which honours `trust proxy` (Nginx sets X-Real-IP / X-Forwarded-For).
 */
export function resolveClientIp(req: Request, internalApiKey: string): string | undefined {
  const forwarded = req.header(CLIENT_IP_HEADER)?.trim();
  if (forwarded && isIP(forwarded) && hasInternalKey(req, internalApiKey)) {
    return normalizeIp(forwarded);
  }
  return req.ip ? normalizeIp(req.ip) : undefined;
}

export function hasInternalKey(req: Request, internalApiKey: string): boolean {
  const presented = req.header(INTERNAL_KEY_HEADER);
  if (!presented) return false;
  const a = Buffer.from(presented);
  const b = Buffer.from(internalApiKey);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** "::ffff:203.0.113.7" → "203.0.113.7" (IPv4 seen through an IPv6 socket). */
export function normalizeIp(ip: string): string {
  return ip.startsWith('::ffff:') && isIP(ip.slice(7)) === 4 ? ip.slice(7) : ip;
}

export const CLIENT_USER_AGENT_HEADER = 'x-client-user-agent';

/** The visitor's browser user agent: forwarded by Next.js (with the internal key) or the request's own. */
export function resolveClientUserAgent(req: Request, internalApiKey: string): string | undefined {
  const forwarded = req.header(CLIENT_USER_AGENT_HEADER);
  const value = forwarded && hasInternalKey(req, internalApiKey) ? forwarded : req.header('user-agent');
  return value ? value.slice(0, 512) : undefined;
}

/** Middleware: resolves the client IP and user agent once, for sessions, rate limits and audit entries. */
export function clientIpMiddleware(internalApiKey: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const clientIp = resolveClientIp(req, internalApiKey);
    req.clientIp = clientIp;
    req.clientUserAgent = resolveClientUserAgent(req, internalApiKey);
    const store = requestContext.getStore();
    if (store) store.clientIp = clientIp;
    next();
  };
}
