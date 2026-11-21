/**
 * One-time import of the website's current content into an empty database,
 * followed by the page sections (Phase 8).
 * Refuses to run if content already exists, so it can never overwrite admin edits.
 *
 * Run with: npm run db:import-content   (container: node dist/scripts/import-content.js)
 */
import '../config/load-env.js'; // must stay first
import { readDatabaseUrl } from '../config/validate-env.js';
import { createScriptPrismaClient } from '../database/db-client.js';
import {
  ContentAlreadyImportedError,
  importWebContent,
} from '../database/import/import-web-content.js';
import { importPageSections } from '../database/import/import-page-sections.js';
import { webContentSnapshot } from '../database/import/web-content.snapshot.js';

const prisma = createScriptPrismaClient(readDatabaseUrl(process.env));
try {
  const result = await importWebContent(prisma, webContentSnapshot);
  console.log('Content import done:');
  console.table(result);
  const sections = await importPageSections(prisma);
  console.log(`Page sections: ${sections.sections} on ${sections.pagesFilled.length} page(s).`);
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
