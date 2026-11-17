import { webContentSnapshot } from './web-content.snapshot.js';
import { webContentSnapshotSchema } from './web-content.schema.js';

describe('web content snapshot', () => {
  it('is valid', () => {
    const result = webContentSnapshotSchema.safeParse(webContentSnapshot);
    expect(
      result.success,
      result.success ? '' : JSON.stringify(result.error.issues),
    ).toBe(true);
  });

  it('has unique natural keys (slugs, names) so the import cannot collide', () => {
    const unique = (values: string[]) => new Set(values).size === values.length;
    expect(unique(webContentSnapshot.categories.map((c) => c.slug))).toBe(true);
    expect(unique(webContentSnapshot.services.map((s) => s.slug))).toBe(true);
    expect(unique(webContentSnapshot.pages.map((p) => p.slug))).toBe(true);
    expect(unique(webContentSnapshot.markets)).toBe(true);
    expect(unique(webContentSnapshot.certifications.map((c) => c.name))).toBe(
      true,
    );
    expect(
      unique(Object.values(webContentSnapshot.images).map((i) => i.url)),
    ).toBe(true);
  });

  it('rejects references to images that are not in the snapshot', () => {
    const broken = {
      ...webContentSnapshot,
      categories: [
        { ...webContentSnapshot.categories[0], gallery: ['missingImage'] },
      ],
    };
    const result = webContentSnapshotSchema.safeParse(broken);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      message: 'unknown image "missingImage"',
      path: ['categories', 0, 'gallery', 0],
    });
  });

  it('rejects icon keys that are not lowercase-hyphen', () => {
    const broken = {
      ...webContentSnapshot,
      values: [{ ...webContentSnapshot.values[0], iconKey: 'HeartHandshake' }],
    };
    expect(webContentSnapshotSchema.safeParse(broken).success).toBe(false);
  });
});
