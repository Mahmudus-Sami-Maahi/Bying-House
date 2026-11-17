import { ALL_PERMISSIONS, DEFAULT_ROLES } from './permissions.js';

describe('permissions and default roles', () => {
  it('uses only known permission keys', () => {
    for (const role of DEFAULT_ROLES) {
      for (const permission of role.permissions)
        expect(ALL_PERMISSIONS).toContain(permission);
    }
  });

  it('matches the role matrix in the architecture (§9)', () => {
    const byKey = Object.fromEntries(
      DEFAULT_ROLES.map((r) => [r.key, [...r.permissions].sort()]),
    );
    expect(byKey.OWNER).toEqual([...ALL_PERMISSIONS].sort());
    expect(byKey.EDITOR).toEqual([
      'catalog.write',
      'content.publish',
      'content.write',
      'media.write',
    ]);
    expect(byKey.SALES).toEqual(['inquiries.manage', 'inquiries.read']);
  });

  it('keeps role keys in the format the database accepts', () => {
    for (const role of DEFAULT_ROLES)
      expect(role.key).toMatch(/^[A-Z][A-Z_]*$/);
  });
});
