/*
 * Link rules for CMS content (sections, site blocks, navigation) and for the inquiry form's
 * source path (Phase 12). One place, so every link the website renders follows the same rules.
 *
 * Allowed:
 * - a path on this site: "/about", "/contact?type=sample", "/products#denim"
 * - an in-page anchor: "#overview"
 * - https:// links, mailto: and tel: (where the caller allows them)
 *
 * Refused:
 * - other schemes (javascript:, data:, http:, …) and protocol-relative "//host" links;
 * - "." and ".." path segments (also percent-encoded): "/.//evil.com" would resolve to
 *   "//evil.com", a link to another site;
 * - whitespace, backslashes, quotes, < > ` and control characters: harmless in React output,
 *   but not in e-mails, XML (sitemap) or any other text output.
 */

/** Characters never allowed anywhere in a link. */
// oxlint-disable-next-line no-control-regex -- refusing control characters is the point
const UNSAFE_CHARACTERS = /[\s\\"'<>`\u0000-\u001f\u007f]/;
const DOT_SEGMENT = /^(?:\.|%2e){1,2}$/i;

export type HrefKind = 'path' | 'anchor' | 'https' | 'mailto' | 'tel';

/** A path on this site: starts with one "/", no dot segments. */
export function isSitePath(value: string): boolean {
  if (!value.startsWith('/') || value.startsWith('//') || UNSAFE_CHARACTERS.test(value)) return false;
  const path = value.split(/[?#]/, 1)[0];
  return !path.split('/').some((segment) => DOT_SEGMENT.test(segment));
}

/** True when `value` is a link of one of the allowed kinds. */
export function isSafeHref(value: string, kinds: readonly HrefKind[] = ['path', 'anchor', 'https', 'mailto', 'tel']): boolean {
  if (value.length === 0 || value.length > 500 || UNSAFE_CHARACTERS.test(value)) return false;
  if (kinds.includes('path') && value.startsWith('/')) return isSitePath(value);
  if (kinds.includes('anchor') && /^#[A-Za-z][\w-]*$/.test(value)) return true;
  if (kinds.includes('https') && /^https:\/\/[^/?#:@]+(?::\d{1,5})?(?:[/?#].*)?$/i.test(value)) return true;
  if (kinds.includes('mailto') && /^mailto:[^@?&#]+@[^@?&#]+(?:\?[^#]*)?$/i.test(value)) return true;
  if (kinds.includes('tel') && /^tel:\+?[0-9][0-9 -]*$/.test(value)) return true;
  return false;
}
