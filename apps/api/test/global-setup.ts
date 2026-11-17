import { execSync } from 'node:child_process';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

/**
 * Runs once before the e2e suite. When the test database is reachable, it
 * applies all migrations (`prisma migrate deploy`), so database tests always
 * run against the committed schema. When it is not reachable, it does nothing:
 * the database tests then fail on their own, and the other e2e tests still run.
 */
export default async function globalSetup(): Promise<void> {
  process.env.NODE_ENV = 'test';
  try {
    process.loadEnvFile('.env.test');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const url = process.env.DATABASE_URL;
  if (!url) return;

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    console.warn(
      '[e2e] Test database not reachable: migrations not applied; database tests will fail.',
    );
    return;
  } finally {
    await prisma.$disconnect();
  }

  execSync('npx prisma migrate deploy', {
    env: process.env,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
