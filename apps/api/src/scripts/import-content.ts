/**
 * One-time import of the website's current content into an empty database.
 * Refuses to run if content already exists, so it can never overwrite admin edits.
 *
 * Run with: npm run db:import-content   (container: node dist/scripts/import-content.js)
 */
import '../config/load-env.js'; // must stay first
import { validateEnv } from '../config/validate-env.js';
import { createScriptPrismaClient } from '../database/db-client.js';
import {
  ContentAlreadyImportedError,
  importWebContent,
} from '../database/import/import-web-content.js';
import { webContentSnapshot } from '../database/import/web-content.snapshot.js';

const env = validateEnv(process.env);
const prisma = createScriptPrismaClient(env.DATABASE_URL);
try {
  const result = await importWebContent(prisma, webContentSnapshot);
  console.log('Content import done:');
  console.table(result);
} catch (error) {
  if (error instanceof ContentAlreadyImportedError) {
    console.error(error.message);
    process.exitCode = 2;
  } else {
    throw error;
  }
} finally {
  await prisma.$disconnect();
}
