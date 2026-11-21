import { describe, expect, it } from 'vitest';
import { PAGE_IMAGES, PAGE_SECTIONS } from '../../database/import/page-sections.snapshot.js';
import { prepareSnapshot } from '../../database/import/import-page-sections.js';
import { SYSTEM_PAGES } from '../../database/seed/reference-data.js';
import { imageRefs, mapImages } from './section-fields.js';
import { SECTION_TYPES, sectionDataSchema, sectionType } from './section-types.js';

const ID = '0190d0a0-0000-7000-8000-000000000001';

describe('section types', () => {
  it('have unique type names and unique field names, and lists do not nest', () => {
    expect(new Set(SECTION_TYPES.map((t) => t.type)).size).toBe(SECTION_TYPES.length);
    for (const definition of SECTION_TYPES) {
      const names = definition.fields.map((field) => field.name);
      expect(new Set(names).size, definition.type).toBe(names.length);
      for (const field of definition.fields) {
        if (field.kind === 'list') expect(field.fields.every((sub) => (sub.kind as string) !== 'list')).toBe(true);
      }
    }
  });

  it('report errors with the field path and fill defaults', () => {
    const schema = sectionDataSchema('hero')!;
    const bad = schema.safeParse({ slides: [{ image: 'nope' }], actions: [{ label: 'Go', href: 'javascript:alert(1)' }] });
    expect(bad.success).toBe(false);
    const paths = bad.error!.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['title', 'slides.0.image', 'actions.0.href']));

    const good = schema.parse({ title: 'Hello', slides: [{ image: ID }] });
    expect(good).toMatchObject({ variant: 'page', eyebrow: '', accent: [], actions: [], jumpLinks: 'none', scrollCue: false });
    expect(good.slides).toEqual([{ image: ID, alt: '' }]);
  });

  it('accept site paths, anchors, https, mailto and tel links only', () => {
    const schema = sectionDataSchema('numbered_cards')!;
    const base = { title: 'T', items: [{ title: 'A', body: 'B' }] };
    for (const href of ['/contact?type=sample', '#overview', 'https://example.com/x', 'mailto:a@b.co', 'tel:+8801712803762']) {
      expect(schema.safeParse({ ...base, linkHref: href }).success, href).toBe(true);
    }
    for (const href of ['//evil.example', 'http://insecure.example', 'javascript:alert(1)', 'data:text/html,x']) {
      expect(schema.safeParse({ ...base, linkHref: href }).success, href).toBe(false);
    }
  });

  it('normalise colour codes and reject anything else', () => {
    const schema = sectionDataSchema('palette')!;
    expect(schema.parse({ title: 'T', colours: [{ name: 'Ink', hex: '#16191F' }] }).colours).toEqual([
      { name: 'Ink', hex: '#16191f' },
    ]);
    expect(schema.safeParse({ title: 'T', colours: [{ name: 'X', hex: 'red; background:url(x)' }] }).success).toBe(false);
  });

  it('find and replace image references, including inside lists', () => {
    const hero = sectionType('hero')!;
    const data = { slides: [{ image: 'a' }, { image: 'b' }], title: 'x' };
    expect(imageRefs(hero.fields, data)).toEqual([
      { path: 'slides.0.image', id: 'a' },
      { path: 'slides.1.image', id: 'b' },
    ]);
    expect(mapImages(hero.fields, data, (id) => ({ url: `/${id}` }))).toMatchObject({
      slides: [{ image: { url: '/a' } }, { image: { url: '/b' } }],
    });
  });
});

describe('page-section snapshot (content import)', () => {
  it('is valid for every page', () => {
    expect(() => prepareSnapshot()).not.toThrow();
  });

  it('covers every system page and only system pages', () => {
    expect(Object.keys(PAGE_SECTIONS).sort()).toEqual(SYSTEM_PAGES.map((p) => p.slug).sort());
  });

  it('loses nothing when validated (no misspelt field is silently dropped)', () => {
    for (const [slug, sections] of Object.entries(PAGE_SECTIONS)) {
      for (const section of sections) {
        const definition = sectionType(section.type)!;
        const withIds = mapImages(definition.fields, section.data, () => ID);
        const parsed = sectionDataSchema(section.type)!.parse(withIds);
        for (const [field, value] of Object.entries(withIds)) {
          const label = `${slug} › ${section.key}.${field}`;
          if (typeof value === 'object' && value !== null) expect(parsed[field], label).toMatchObject(value);
          else expect(parsed[field], label).toEqual(value);
        }
      }
    }
  });

  it('uses keys the database accepts (page_section_key_format_chk)', () => {
    for (const sections of Object.values(PAGE_SECTIONS)) {
      for (const section of sections) expect(section.key).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });

  it('only references known images', () => {
    for (const sections of Object.values(PAGE_SECTIONS)) {
      for (const section of sections) {
        for (const ref of imageRefs(sectionType(section.type)!.fields, section.data)) {
          expect(PAGE_IMAGES[ref.id], ref.id).toBeDefined();
        }
      }
    }
  });
});
