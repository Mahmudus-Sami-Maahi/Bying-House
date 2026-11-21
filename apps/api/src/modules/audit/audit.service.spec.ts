import { diffChanges } from './audit.service.js';

describe('audit diffChanges', () => {
  it('lists only fields that changed, with before and after values', () => {
    const before = { name: 'Paris', role: 'EDITOR', isActive: true };
    expect(diffChanges(before, { name: 'Paris', role: 'OWNER', isActive: undefined })).toEqual({
      role: { from: 'EDITOR', to: 'OWNER' },
    });
  });

  it('serialises dates and never includes sensitive fields', () => {
    const before = { lockedUntil: null as Date | null, passwordHash: 'old', sessionToken: 'a' };
    const changes = diffChanges(before, {
      lockedUntil: new Date('2026-11-18T10:00:00Z'),
      passwordHash: 'new',
      sessionToken: 'b',
    });
    expect(changes).toEqual({ lockedUntil: { from: null, to: '2026-11-18T10:00:00.000Z' } });
  });
});
