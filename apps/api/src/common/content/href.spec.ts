import { isSafeHref, isSitePath } from './href.js';

describe('CMS link rules', () => {
  it.each([
    '/about',
    '/contact?type=sample&category=denim-jeans',
    '/products#denim',
    '/',
    '#overview',
    'https://www.linkedin.com/company/metamax',
    'https://wa.me/8801712803762?text=Hello',
    'mailto:paris@metamaxfashions.com',
    'mailto:paris@metamaxfashions.com?subject=Hello',
    'tel:+8801712803762',
  ])('accepts %s', (href) => {
    expect(isSafeHref(href)).toBe(true);
  });

  it.each([
    ['javascript:alert(1)', 'script scheme'],
    ['JAVASCRIPT:alert(1)', 'script scheme, upper case'],
    ['data:text/html,<b>x</b>', 'data scheme'],
    ['http://example.com', 'plain http'],
    ['//evil.com', 'protocol-relative'],
    ['/\\evil.com', 'backslash'],
    ['/.//evil.com', 'dot segment that resolves to //evil.com'],
    ['/../admin', 'parent segment'],
    ['/%2e%2e/admin', 'encoded parent segment'],
    ['/a/./b', 'current-directory segment'],
    ['/"><img src=x onerror=alert(1)>', 'quotes and angle brackets'],
    ['/x\u0000y', 'NUL character'],
    ['/x y', 'space'],
    ['https:evil.com', 'https without //'],
    ['https://user@evil.com', 'credentials in the host'],
    ['mailto:x@y.co?bcc=a@b.co&body=hi"', 'quote in mailto'],
    ['', 'empty'],
  ])('refuses %s (%s)', (href) => {
    expect(isSafeHref(href)).toBe(false);
  });

  it('can be limited to site paths (inquiry source path)', () => {
    expect(isSitePath('/products/denim-jeans')).toBe(true);
    expect(isSafeHref('https://example.com', ['path'])).toBe(false);
    expect(isSafeHref('#top', ['path'])).toBe(false);
  });
});
