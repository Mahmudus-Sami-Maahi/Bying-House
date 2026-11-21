import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { seedReferenceData } from '../../src/database/seed/reference-seed.js';
import { hashPassword } from '../../src/modules/auth/password-hasher.js';

export const PASSWORDS = {
  owner: 'owner passphrase for tests 1',
  editor: 'editor passphrase for tests 2',
  sales: 'sales passphrase for tests 3',
} as const;

export interface TestUsers {
  owner: { id: string; email: string };
  editor: { id: string; email: string };
  sales: { id: string; email: string };
}

/** Reference data plus one admin per role. */
export async function createTestUsers(prisma: PrismaClient): Promise<TestUsers> {
  await seedReferenceData(prisma);
  const roles = Object.fromEntries((await prisma.role.findMany()).map((r) => [r.key, r.id]));
  const make = async (key: 'owner' | 'editor' | 'sales') => {
    const user = await prisma.adminUser.create({
      data: {
        email: `${key}@metamax.test`,
        name: `Test ${key}`,
        roleId: roles[key.toUpperCase()],
        passwordHash: await hashPassword(PASSWORDS[key]),
      },
      select: { id: true, email: true },
    });
    return user;
  };
  return { owner: await make('owner'), editor: await make('editor'), sales: await make('sales') };
}
