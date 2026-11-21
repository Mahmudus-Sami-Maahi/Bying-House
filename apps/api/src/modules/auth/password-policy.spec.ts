import { checkPassword } from './password-policy.js';

describe('password policy', () => {
  it('accepts a long, unusual passphrase', () => {
    expect(checkPassword('copper kettle on a rainy dock')).toEqual([]);
    expect(checkPassword('Tq7!vLw2#pZr9x')).toEqual([]);
  });

  it('requires 12 to 128 characters, counted as characters (not bytes)', () => {
    expect(checkPassword('short-pass1')).toEqual(['Use at least 12 characters.']);
    expect(checkPassword('x'.repeat(129) + 'y')).toEqual(['Use at most 128 characters.']);
    // 12 emoji = 12 characters (24 UTF-16 units): accepted on length.
    expect(checkPassword('🧵🪡👕👖🧥🧶🧷🎽🥼👗🩳🧢')).toEqual([]);
  });

  it('rejects common passwords case-insensitively', () => {
    expect(checkPassword('Password1234')).toContain('This password is too common or too easy to guess.');
    expect(checkPassword('QWERTYUIOP123')).toContain('This password is too common or too easy to guess.');
  });

  it('rejects simple patterns', () => {
    const weak = ['aaaaaaaaaaaa', 'abababababab', 'abcdefghijklmn', 'zyxwvutsrqpo'];
    for (const password of weak) {
      expect(checkPassword(password)).toContain('This password is too common or too easy to guess.');
    }
  });

  it('rejects a password containing the email name', () => {
    expect(checkPassword('paris-loves-denim-2026', { email: 'paris@metamaxfashions.com' })).toContain(
      'Do not use your email name in the password.',
    );
    // Very short email names are not checked (too many false positives).
    expect(checkPassword('the md is here today', { email: 'md@metamaxfashions.com' })).toEqual([]);
  });
});
