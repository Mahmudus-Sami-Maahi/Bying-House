import { createHmac } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { currentRequestId } from '../../common/request-context.js';

/**
 * Cache tags the website uses (design §7.2 / §10.5). The API names what
 * changed; Next.js decides what to re-render.
 */
export const TAGS = {
  settings: 'settings',
  navigation: 'navigation',
  catalog: 'catalog',
  category: (slug: string) => `category:${slug}`,
  services: 'services',
  testimonials: 'testimonials',
  stats: 'stats',
  certifications: 'certifications',
  markets: 'markets',
  processSteps: 'process-steps',
  qualitySteps: 'quality-steps',
  capabilities: 'capabilities',
  sustainabilityPillars: 'sustainability-pillars',
  values: 'values',
  team: 'team',
  sitemap: 'sitemap',
  page: (slug: string) => `page:${slug}`,
  /** Every page at once (each page is also tagged page:{slug}). */
  pages: 'pages',
} as const;

/** Every fixed tag: refreshes the whole website (pages through 'pages', categories through 'catalog'). */
export const ALL_TAGS = Object.values(TAGS).filter((tag) => typeof tag === 'string') as string[];

export interface RevalidationStatus {
  configured: boolean;
  lastSentAt: string | null;
  lastFailure: { at: string; tags: string[]; reason: string } | null;
}

const RETRY_DELAYS_MS = [500, 2_000, 5_000];
const TIMEOUT_MS = 5_000;
/** Must match the web app's replay window (lib/revalidate). */
export const SIGNATURE_HEADER = 'x-revalidate-signature';

/**
 * Tells the website which cache tags changed, with a signed webhook
 * (HMAC-SHA256 over the JSON body, shared REVALIDATE_SECRET). Sends in the
 * background after the database write, retries three times with backoff,
 * and remembers the last failure for the admin dashboard. A lost webhook only
 * means stale content until the web cache's own lifetime expires.
 */
@Injectable()
export class RevalidationService {
  private readonly logger = new Logger(RevalidationService.name);
  private readonly url: string | undefined;
  private readonly secret: string | undefined;
  private warnedUnconfigured = false;
  private lastSentAt: Date | null = null;
  private lastFailure: RevalidationStatus['lastFailure'] = null;
  /** In-flight sends, so tests and shutdown can wait for them. */
  private readonly pending = new Set<Promise<void>>();

  constructor(config: ConfigService<Env, true>) {
    this.url = config.get('REVALIDATE_URL', { infer: true });
    this.secret = config.get('REVALIDATE_SECRET', { infer: true });
  }

  get configured(): boolean {
    return Boolean(this.url && this.secret);
  }

  status(): RevalidationStatus {
    return {
      configured: this.configured,
      lastSentAt: this.lastSentAt?.toISOString() ?? null,
      lastFailure: this.lastFailure,
    };
  }

  /** Fire-and-forget: never throws, never delays the HTTP response that triggered it. */
  notify(tags: readonly string[]): void {
    const unique = [...new Set(tags)].filter(Boolean);
    if (unique.length === 0) return;
    if (!this.configured) {
      if (!this.warnedUnconfigured) {
        this.logger.warn('REVALIDATE_URL / REVALIDATE_SECRET not set: the website cache is not notified of changes');
        this.warnedUnconfigured = true;
      }
      return;
    }
    const requestId = currentRequestId();
    const task = this.send(unique, requestId).finally(() => this.pending.delete(task));
    this.pending.add(task);
  }

  /** Waits for in-flight webhooks (used by tests and on shutdown). */
  async flush(): Promise<void> {
    await Promise.allSettled(this.pending);
  }

  private async send(tags: string[], requestId: string | undefined): Promise<void> {
    const body = JSON.stringify({ tags, issuedAt: new Date().toISOString() });
    const signature = `sha256=${createHmac('sha256', this.secret!).update(body).digest('hex')}`;
    let lastError = 'unknown';

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt - 1]));
      try {
        const response = await fetch(this.url!, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            [SIGNATURE_HEADER]: signature,
            ...(requestId ? { 'x-request-id': requestId } : {}),
          },
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) {
          this.lastSentAt = new Date();
          this.logger.debug(`Revalidated ${tags.join(', ')}`, { requestId });
          return;
        }
        lastError = `HTTP ${response.status}`;
        // 4xx will not get better by retrying (bad signature, bad body).
        if (response.status >= 400 && response.status < 500) break;
      } catch (error) {
        lastError = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      }
    }

    this.lastFailure = { at: new Date().toISOString(), tags, reason: lastError };
    this.logger.error(`Revalidation webhook failed for ${tags.join(', ')}: ${lastError}`, undefined, { requestId });
  }
}
