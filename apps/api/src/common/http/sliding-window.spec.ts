import { ConfigService } from '@nestjs/config';
import { UploadRateLimitedError, UploadRateLimitGuard } from '../../modules/media/upload-rate-limit.guard.js';
import { SlidingWindow } from './sliding-window.js';

describe('SlidingWindow', () => {
  it('allows `limit` events per key and window, then reports when to retry', () => {
    const w = new SlidingWindow(2, 60_000);
    expect(w.take('a', 0)).toBeNull();
    expect(w.take('a', 1_000)).toBeNull();
    expect(w.take('a', 2_000)).toBe(58); // first event leaves the window at 60 s
    expect(w.take('b', 2_000)).toBeNull(); // keys are independent
    expect(w.take('a', 60_001)).toBeNull(); // the first event has left the window
  });

  it('does not count refused events', () => {
    const w = new SlidingWindow(1, 10_000);
    expect(w.take('a', 0)).toBeNull();
    for (let i = 1; i < 5; i++) expect(w.take('a', i * 1000)).not.toBeNull();
    expect(w.take('a', 10_001)).toBeNull();
  });
});

describe('UploadRateLimitGuard', () => {
  const contextFor = (adminId: string, headers: Record<string, string>) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ admin: { id: adminId } }),
        getResponse: () => ({ setHeader: (k: string, v: string) => (headers[k] = v) }),
      }),
    }) as never;

  it('limits uploads per admin and sends Retry-After', () => {
    const guard = new UploadRateLimitGuard(new ConfigService({ MEDIA_UPLOAD_LIMIT: 2, MEDIA_UPLOAD_WINDOW_SECONDS: 600 }) as never);
    const headers: Record<string, string> = {};
    expect(guard.canActivate(contextFor('admin-1', headers))).toBe(true);
    expect(guard.canActivate(contextFor('admin-1', headers))).toBe(true);
    expect(() => guard.canActivate(contextFor('admin-1', headers))).toThrow(UploadRateLimitedError);
    expect(Number(headers['Retry-After'])).toBeGreaterThan(0);
    expect(guard.canActivate(contextFor('admin-2', {}))).toBe(true);
  });
});
