import { BLOCK_TYPES, blockDataSchema, withDefaults } from './block-types.js';

describe('site block types', () => {
  it('defines header, footer, intro, theme and the two SEO blocks with unique field names', () => {
    expect(BLOCK_TYPES.map((b) => b.key)).toEqual(['header', 'footer', 'intro', 'theme', 'search', 'organization']);
    for (const block of BLOCK_TYPES) {
      const names = block.fields.map((f) => f.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('has a default for every field, and the defaults are valid data', () => {
    for (const block of BLOCK_TYPES) {
      for (const field of block.fields) expect(Object.keys(block.defaults)).toContain(field.name);
      const parsed = blockDataSchema(block.key).safeParse(block.defaults);
      expect(parsed.success, `${block.key}: ${JSON.stringify(parsed.error?.issues)}`).toBe(true);
    }
  });

  it('accepts an empty block (every field takes its default) and fills in the original wording', () => {
    const parsed = blockDataSchema('footer').parse({});
    const footer = withDefaults('footer', parsed);
    expect(footer).toMatchObject({
      tagline: 'Reliable apparel sourcing,',
      ctaLabel: 'Start a project',
      showSocial: true,
      social: [],
      bottomNote: 'Garments Buying House · Dhaka, Bangladesh',
    });
  });

  it('treats an emptied text as "use the original wording" but keeps switches and saved values', () => {
    const header = withDefaults('header', { ctaLabel: '', showCta: false, mobileWhatsappLabel: 'Chat with us' });
    expect(header).toMatchObject({ ctaLabel: 'Request a Quote', showCta: false, mobileWhatsappLabel: 'Chat with us' });
  });

  it('validates links, social networks and limits', () => {
    const footer = blockDataSchema('footer');
    expect(footer.safeParse({ ctaHref: 'javascript:alert(1)' }).success).toBe(false);
    expect(footer.safeParse({ social: [{ platform: 'myspace', url: 'https://example.com' }] }).success).toBe(false);
    expect(footer.safeParse({ social: [{ platform: 'linkedin', url: 'https://www.linkedin.com/company/x' }] }).success).toBe(true);
    const nine = Array.from({ length: 9 }, () => ({ platform: 'facebook', url: 'https://facebook.com/x' }));
    expect(footer.safeParse({ social: nine }).success).toBe(false);
    expect(blockDataSchema('intro').safeParse({ duration: 'forever' }).success).toBe(false);
    expect(blockDataSchema('header').safeParse({ logoLight: 'not-a-uuid' }).success).toBe(false);
  });
});
