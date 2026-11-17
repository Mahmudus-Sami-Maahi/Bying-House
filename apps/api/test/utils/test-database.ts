import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { createScriptPrismaClient } from '../../src/database/db-client.js';

/**
 * Prisma client for database tests. Refuses any database whose name does not
 * end in "_test", so a misconfigured DATABASE_URL can never wipe real data.
 * (Set E2E_ALLOW_ANY_DB_NAME=true only for a throwaway local server whose
 * database name cannot be chosen, such as `prisma dev`.)
 */
export function createTestPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set for the e2e tests');
  const dbName = new URL(url).pathname.replace(/^\//, '');
  if (
    !dbName.endsWith('_test') &&
    process.env.E2E_ALLOW_ANY_DB_NAME !== 'true'
  ) {
    throw new Error(
      `Refusing to run destructive tests against database "${dbName}" (name must end in "_test")`,
    );
  }
  return createScriptPrismaClient(url);
}

/** Empties every application table (keeps the migration history). */
export async function truncateAllTables(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`,
  );
}

/**
 * Asserts that a query fails because of the named database constraint
 * (CHECK, UNIQUE, FOREIGN KEY), whatever wrapper error Prisma uses.
 */
export async function expectConstraintViolation(
  query: Promise<unknown>,
  constraint: string | RegExp,
): Promise<void> {
  let caught: unknown;
  try {
    await query;
  } catch (error) {
    caught = error;
  }
  expect(caught, 'query should have been rejected').toBeDefined();
  const text = describeError(caught);
  if (typeof constraint === 'string') expect(text).toContain(constraint);
  else expect(text).toMatch(constraint);
}

function describeError(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (current instanceof Error) parts.push(current.message);
    const { meta, cause } = current as { meta?: unknown; cause?: unknown };
    if (meta) parts.push(JSON.stringify(meta));
    current = cause;
  }
  return parts.join('\n');
}
