import { type ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';
import type { Request, Response } from 'express';

export const LOGIN_THROTTLER = 'login';

/**
 * Per-IP limit on sign-in attempts (design §8.2; defaults: 10 per 15 minutes).
 * Counts by the trusted client IP (see client-ip.ts), so requests relayed by
 * Next.js are limited per visitor, not per Next.js server.
 * Applied only to the login route; other routes are not throttled here.
 */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    const request = req as unknown as Request;
    return Promise.resolve(request.clientIp ?? request.ip ?? 'unknown');
  }

  /** Named throttlers send `Retry-After-login`; also send the standard `Retry-After` header (seconds). */
  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Retry-After', String(Math.max(1, detail.timeToBlockExpire)));
    await super.throwThrottlingException(context, detail);
  }
}
