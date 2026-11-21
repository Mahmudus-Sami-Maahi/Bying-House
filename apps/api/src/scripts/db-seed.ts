/**
 * Creates missing reference data: roles, navigation menus and page rows.
 * Safe to run on every deploy; existing rows are never changed.
 *
 * Run with: npm run db:seed   (container: node dist/scripts/db-seed.js)
 */
import '../config/load-env.js'; // must stay first
import { readDatabaseUrl } from '../config/validate-env.js';
import { createScriptPrismaClient } from '../database/db-client.js';
import { seedReferenceData } from '../database/seed/reference-seed.js';

const prisma = createScriptPrismaClient(readDatabaseUrl(process.env));
try {
  const result = await seedReferenceData(prisma);
  console.log(
    `Reference seed done: ${result.rolesCreated} role(s), ${result.menusCreated} menu(s), ${result.pagesCreated} page(s) created.`,
  );
} finally {
  await prisma.$disconnect();
}
