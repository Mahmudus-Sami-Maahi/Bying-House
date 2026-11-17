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
): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
