import { normaliseSearchBlock, organizationProblems, verificationCode } from './seo-blocks.js';

describe('SEO site blocks', () => {
  it('keeps only the code of a pasted verification tag', () => {
    expect(verificationCode('<meta name="google-site-verification" content="aBc-123_XyZ456" />')).toBe('aBc-123_XyZ456');
    expect(verificationCode(" <meta name='msvalidate.01' content='0123456789ABCDEF'> ")).toBe('0123456789ABCDEF');
    expect(verificationCode('  plainCode123 ')).toBe('plainCode123');
  });

  it('stores codes, clears empty ones and refuses anything that is not a code', () => {
    const ok = normaliseSearchBlock({ allowIndexing: true, googleVerification: '<meta content="aBc-123_XyZ456">', bingVerification: '' });
    expect(ok).toEqual({ data: { allowIndexing: true, googleVerification: 'aBc-123_XyZ456', bingVerification: '' }, problems: [] });
    const bad = normaliseSearchBlock({ googleVerification: '"><script>alert(1)</script>', bingVerification: 'abc' });
    expect(bad.problems.map((p) => p.path)).toEqual(['data.googleVerification', 'data.bingVerification']);
  });

  it('accepts only https:// company profiles', () => {
    expect(organizationProblems({ profiles: [{ url: 'https://g.page/metamax' }] })).toEqual([]);
    expect(organizationProblems({ profiles: [{ url: '/about' }, { url: 'mailto:a@b.c' }] }).map((p) => p.path)).toEqual([
      'data.profiles.0.url',
      'data.profiles.1.url',
    ]);
  });
});
