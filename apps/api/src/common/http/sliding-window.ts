/**
 * In-memory sliding-window counter: at most `limit` events per key within `windowMs`.
 * Right for the single API container (design §8.2); used for inquiries (per visitor IP) and
 * media uploads (per admin). Keys whose window has passed are forgotten, so memory stays small.
 */
export class SlidingWindow {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /**
   * Seconds until `key` may act again, or null when it is under the limit. Records nothing: use it
   * to refuse an attempt before doing the work (e.g. before checking a password).
   */
  retryAfter(key: string, now = Date.now()): number | null {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    return recent.length >= this.limit ? Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000)) : null;
  }

  /**
   * Records one event for `key`. Returns null when allowed, or the number of seconds until the
   * next event would be allowed (the event is then not recorded).
   */
  take(key: string, now = Date.now()): number | null {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000));
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) {
      for (const [k, times] of this.hits) if (times.every((t) => now - t >= this.windowMs)) this.hits.delete(k);
    }
    return null;
  }
}
