import { Prisma } from '../../generated/prisma/client.js';
import { AuditService, diffChanges } from './audit.service.js';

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

describe('audit record', () => {
  it('stores Decimal and Date values as their JSON form (a stat value used to break the insert)', async () => {
    const create = vi.fn().mockResolvedValue({});
    const service = new AuditService({} as never);
    await service.record(
      {
        action: 'stats.create',
        entityType: 'stat',
        entityId: 'x',
        changes: { value: new Prisma.Decimal('98.5') as never, at: new Date('2026-11-22T00:00:00Z') as never, nested: [{ v: new Prisma.Decimal(3) as never }], passwordHash: 'no' },
      },
      { auditLog: { create } } as never,
    );
    const changes = create.mock.calls[0][0].data.changes;
    expect(changes).toEqual({ value: '98.5', at: '2026-11-22T00:00:00.000Z', nested: [{ v: '3' }] });
    // What Prisma receives must be plain JSON (no functions, no class instances).
    expect(JSON.parse(JSON.stringify(changes))).toEqual(changes);
  });
});
