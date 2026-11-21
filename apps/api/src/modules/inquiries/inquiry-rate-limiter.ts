import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../../common/errors/app-error.js';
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
  private readonly hits = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(config: ConfigService<Env, true>) {
    this.limit = config.get('INQUIRY_RATE_LIMIT', { infer: true });
    this.windowMs = config.get('INQUIRY_RATE_WINDOW_SECONDS', { infer: true }) * 1000;
  }

  /** Records one submission for `client`, or throws when the limit is reached. */
  take(client: string, now = Date.now()): void {
    const recent = (this.hits.get(client) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(client, recent);
      throw new InquiryRateLimitedError(Math.ceil((recent[0] + this.windowMs - now) / 1000));
    }
    recent.push(now);
    this.hits.set(client, recent);
    // Keep the map small: forget clients whose window has passed.
    if (this.hits.size > 10_000) {
      for (const [key, times] of this.hits) if (times.every((t) => now - t >= this.windowMs)) this.hits.delete(key);
    }
  }
}
