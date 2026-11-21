import { generateSessionToken, hashSessionToken, SESSION_TOKEN_PATTERN } from './session-token.js';

describe('session tokens', () => {
  it('are 256-bit random base64url strings', () => {
    const tokens = new Set(Array.from({ length: 100 }, generateSessionToken));
    expect(tokens.size).toBe(100);
    for (const token of tokens) expect(token).toMatch(SESSION_TOKEN_PATTERN);
  });

  it('are stored as a peppered HMAC: 64 hex characters, different per pepper', () => {
    const token = generateSessionToken();
    const a = hashSessionToken(token, 'pepper-one-pepper-one-pepper-one-1');
    const b = hashSessionToken(token, 'pepper-two-pepper-two-pepper-two-2');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(hashSessionToken(token, 'pepper-one-pepper-one-pepper-one-1'));
    expect(a).not.toBe(b);
    expect(a).not.toContain(token);
  });
});
