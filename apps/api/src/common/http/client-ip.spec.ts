import type { Request } from 'express';
import { normalizeIp, resolveClientIp, resolveClientUserAgent } from './client-ip.js';

const KEY = 'internal-key-internal-key-internal-key-1';

function fakeRequest(headers: Record<string, string>, ip = '10.0.0.5'): Request {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { ip, header: (name: string) => lower[name.toLowerCase()] } as unknown as Request;
}

describe('client IP and user agent', () => {
  it('uses X-Client-Ip only together with the correct internal key', () => {
    expect(resolveClientIp(fakeRequest({ 'X-Client-Ip': '203.0.113.7', 'X-Internal-Key': KEY }), KEY)).toBe(
      '203.0.113.7',
    );
  });

  it('ignores X-Client-Ip without the key or with a wrong key (cannot be spoofed)', () => {
    expect(resolveClientIp(fakeRequest({ 'X-Client-Ip': '203.0.113.7' }), KEY)).toBe('10.0.0.5');
    expect(resolveClientIp(fakeRequest({ 'X-Client-Ip': '203.0.113.7', 'X-Internal-Key': 'wrong' }), KEY)).toBe(
      '10.0.0.5',
    );
  });

  it('ignores a forwarded value that is not an IP address', () => {
    const req = fakeRequest({ 'X-Client-Ip': '203.0.113.7, 10.0.0.1', 'X-Internal-Key': KEY });
    expect(resolveClientIp(req, KEY)).toBe('10.0.0.5');
  });

  it('normalises IPv4-mapped IPv6 addresses', () => {
    expect(normalizeIp('::ffff:198.51.100.4')).toBe('198.51.100.4');
    expect(normalizeIp('2001:db8::1')).toBe('2001:db8::1');
  });

  it('uses the forwarded browser user agent only with the internal key, capped at 512 characters', () => {
    const forwarded = fakeRequest({
      'X-Client-User-Agent': 'Browser/1.0',
      'User-Agent': 'node',
      'X-Internal-Key': KEY,
    });
    expect(resolveClientUserAgent(forwarded, KEY)).toBe('Browser/1.0');
    const spoofed = fakeRequest({ 'X-Client-User-Agent': 'Browser/1.0', 'User-Agent': 'curl/8' });
    expect(resolveClientUserAgent(spoofed, KEY)).toBe('curl/8');
    expect(resolveClientUserAgent(fakeRequest({ 'User-Agent': 'x'.repeat(600) }), KEY)).toHaveLength(512);
  });
});
