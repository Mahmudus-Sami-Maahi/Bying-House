import type { ErrorDetail } from '../../common/errors/app-error.js';

/*
 * Extra rules for the "search" and "organization" site blocks (SEO setup), applied after the
 * generic field validation:
 * - a verification code may be pasted as the whole <meta> tag from Search Console or Bing; only
 *   the code is kept, and it must look like one (letters, digits, - _ = and at most 100 long);
 * - company profiles for Google must be full https:// addresses (site paths are not profiles).
 */

const VERIFICATION_FIELDS = ['googleVerification', 'bingVerification'] as const;
const CODE = /^[A-Za-z0-9_=-]{6,100}$/;

/** The code from `<meta name="…" content="CODE" />`, or the value itself when it is not a tag. */
export function verificationCode(value: string): string {
  const fromTag = /content\s*=\s*["']([^"']*)["']/i.exec(value);
  return (fromTag ? fromTag[1] : value).trim();
}

export function normaliseSearchBlock(data: Record<string, unknown>): { data: Record<string, unknown>; problems: ErrorDetail[] } {
  const out = { ...data };
  const problems: ErrorDetail[] = [];
  for (const field of VERIFICATION_FIELDS) {
    const raw = out[field];
    if (typeof raw !== 'string' || raw.trim() === '') {
      out[field] = '';
      continue;
    }
    const code = verificationCode(raw);
    if (CODE.test(code)) out[field] = code;
    else problems.push({ path: `data.${field}`, message: 'This does not look like a verification code. Paste the tag, or the code between the quotes after content=.' });
  }
  return { data: out, problems };
}

export function organizationProblems(data: Record<string, unknown>): ErrorDetail[] {
  const profiles = Array.isArray(data.profiles) ? (data.profiles as { url?: unknown }[]) : [];
  return profiles.flatMap((profile, i) =>
    typeof profile.url === 'string' && profile.url.startsWith('https://')
      ? []
      : [{ path: `data.profiles.${i}.url`, message: 'Use a full address starting with https://.' }],
  );
}
