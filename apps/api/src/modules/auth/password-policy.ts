/**
 * Password rules (design §8.2, following NIST SP 800-63B): length matters,
 * composition rules and forced rotation do not.
 *
 * - 12 to 128 characters (counted as characters, not bytes; spaces allowed).
 * - Not a commonly used password or a simple pattern.
 * - Does not contain the account's email name.
 */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Commonly used passwords of 12+ characters (shorter ones already fail the
 * length rule). Compared case-insensitively. A small built-in list keeps the
 * API free of network calls; a larger breached-password list can be added later.
 */
const COMMON_PASSWORDS = new Set([
  '123456789012',
  '1234567890123',
  '12345678901234',
  '123456123456',
  '111111111111',
  '000000000000',
  '123123123123',
  '987654321098',
  '121212121212',
  '112233445566',
  '147258369000',
  '123qweasdzxc',
  'qwertyuiop12',
  'qwertyuiop123',
  'qwertyuiopas',
  'qwerty123456',
  'qwertyqwerty',
  '1qaz2wsx3edc',
  '1q2w3e4r5t6y',
  'zaq12wsxcde3',
  'asdfghjkl123',
  'asdfasdfasdf',
  'zxcvbnm12345',
  'abcdefghijkl',
  'abc123abc123',
  'abcd1234abcd',
  'password1234',
  'password12345',
  'password123!',
  'passwordpassword',
  'password@123',
  'p@ssw0rd1234',
  'passw0rd1234',
  'mypassword123',
  'changeme1234',
  'welcome12345',
  'welcome@1234',
  'iloveyou1234',
  'letmein12345',
  'administrator',
  'admin1234567',
  'admin@123456',
  'adminadmin123',
  'superman1234',
  'football1234',
  'baseball1234',
  'sunshine1234',
  'princess1234',
  'monkey123456',
  'dragon123456',
  'trustno11234',
  'starwars1234',
  'whatever1234',
  'computer1234',
  'metamax12345',
  'metamaxfashions',
  'metamax@1234',
  'bangladesh123',
  'bangladesh1234',
  'dhaka1234567',
]);

export interface PasswordContext {
  email?: string;
}

/** Returns a list of problems; empty means the password is acceptable. */
export function checkPassword(password: string, context: PasswordContext = {}): string[] {
  const problems: string[] = [];
  // Counted in Unicode code points (characters), not UTF-16 units or bytes.
  const length = Array.from(password).length;

  if (length < PASSWORD_MIN_LENGTH) problems.push(`Use at least ${PASSWORD_MIN_LENGTH} characters.`);
  if (length > PASSWORD_MAX_LENGTH) problems.push(`Use at most ${PASSWORD_MAX_LENGTH} characters.`);
  if (problems.length > 0) return problems;

  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower) || isSimplePattern(lower)) {
    problems.push('This password is too common or too easy to guess.');
  }

  const emailName = context.email?.split('@')[0]?.toLowerCase();
  if (emailName && emailName.length >= 4 && lower.includes(emailName)) {
    problems.push('Do not use your email name in the password.');
  }
  return problems;
}

/** One repeated character ("aaaaaaaaaaaa") or a run of 1–2 characters repeated ("abababababab"). */
function isSimplePattern(lower: string): boolean {
  return /^(.)\1+$/.test(lower) || /^(.{1,2})\1+$/.test(lower) || isSequence(lower);
}

/** Straight ascending or descending sequences like "abcdefghijkl" or "123456789012"-style runs. */
function isSequence(value: string): boolean {
  const codes = Array.from(value, (c) => c.codePointAt(0)!);
  const step = codes[1] - codes[0];
  if (Math.abs(step) !== 1) return false;
  return codes.every((code, i) => i === 0 || code - codes[i - 1] === step);
}
