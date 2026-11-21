import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';

/** A Prisma client or an interactive-transaction client. */
export type Db = PrismaClient | Prisma.TransactionClient;

/**
 * A standalone Prisma Client for command-line scripts (seed, import).
 * The running API uses PrismaService instead.
 */
export function createScriptPrismaClient(
  connectionString: string,
  poolMax: number | undefined = readPoolMax(process.env),
): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: poolMax }) });
}

/** DATABASE_POOL_MAX as a number, or undefined for the driver default. */
export function readPoolMax(env: Record<string, string | undefined>): number | undefined {
  const raw = env['DATABASE_POOL_MAX'];
  if (!raw) return undefined;
  const value = Number.parseInt(raw, 10);
  return Number.isInteger(value) && value >= 1 ? value : undefined;
}
