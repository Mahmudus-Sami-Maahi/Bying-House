import { describe, expect, it } from 'vitest';
import { dataSchemaFor, f, withoutImage } from './section-fields.js';

const GONE = '0190d0a0-0000-7000-8000-00000000000a';
const KEEP = '0190d0a0-0000-7000-8000-00000000000b';

const fields = [
  f.text('title', 'Title', 80),
  f.image('image', 'Image'),
  f.image('badge', 'Badge', { optional: true }),
  f.list('slides', 'Slides', 'Slide', [f.image('image', 'Image'), f.text('caption', 'Caption', 80, { optional: true })], { min: 1, max: 6 }),
  f.list('cards', 'Cards', 'Card', [f.text('title', 'Title', 80), f.image('photo', 'Photo', { optional: true })], { max: 6 }),
];

describe('withoutImage ("delete anyway")', () => {
  it('empties image fields holding the id and keeps other images', () => {
    const out = withoutImage(fields, { title: 'Hi', image: GONE, badge: GONE, slides: [], cards: [] }, GONE);
    expect(out).toMatchObject({ title: 'Hi', image: null, badge: null });
    expect(withoutImage(fields, { image: KEEP }, GONE).image).toBe(KEEP);
  });

  it('drops list items whose required image it was, and empties optional ones', () => {
    const out = withoutImage(
      fields,
      {
        slides: [
          { image: GONE, caption: 'a' },
          { image: KEEP, caption: 'b' },
        ],
        cards: [{ title: 'Card', photo: GONE }],
      },
      GONE,
    );
    expect(out.slides).toEqual([{ image: KEEP, caption: 'b' }]);
    expect(out.cards).toEqual([{ title: 'Card', photo: null }]);
  });

  it('leaves data that the caller must hide when a required image is now missing', () => {
    const schema = dataSchemaFor(fields);
    const data = { title: 'Hi', image: KEEP, slides: [{ image: GONE }], cards: [] };
    expect(schema.safeParse(data).success).toBe(true);
    // The only slide is dropped: the list is now below its minimum.
    expect(schema.safeParse(withoutImage(fields, data, GONE)).success).toBe(false);
    expect(schema.safeParse(withoutImage(fields, { ...data, image: GONE, slides: [{ image: KEEP }] }, GONE)).success).toBe(false);
  });
});
