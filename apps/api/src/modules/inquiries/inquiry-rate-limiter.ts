import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../../common/errors/app-error.js';
import { SlidingWindow } from '../../common/http/sliding-window.js';
import type { Env } from '../../config/env.schema.js';

export class InquiryRateLimitedError extends AppError {
  constructor(readonly retryAfterSeconds: number) {
    super(
      'INQUIRY_RATE_LIMITED',
      'You have sent several inquiries in a short time. Please wait a little and try again, or e-mail us directly.',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/**
 * Inquiries accepted per visitor in a sliding window (design §7.4: 429 when
 * rate-limited). Counted by the trusted client IP that Next.js forwards; kept
 * in memory, which is right for the single API container (as for sign-in).
 */
@Injectable()
export class InquiryRateLimiter {
  private readonly window: SlidingWindow;

  constructor(config: ConfigService<Env, true>) {
    this.window = new SlidingWindow(
      config.get('INQUIRY_RATE_LIMIT', { infer: true }),
      config.get('INQUIRY_RATE_WINDOW_SECONDS', { infer: true }) * 1000,
    );
  }

  /** Records one submission for `client`, or throws when the limit is reached. */
  take(client: string, now = Date.now()): void {
    const retryAfter = this.window.take(client, now);
    if (retryAfter !== null) throw new InquiryRateLimitedError(retryAfter);
  }
}
