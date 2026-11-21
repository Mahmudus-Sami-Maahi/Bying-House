/**
 * Creates the page sections (Phase 8) for every page that has none yet and
 * publishes those pages. Pages that already have sections are left alone, so
 * this is safe to run on every deploy and never overwrites admin edits.
 *
 * Run with: npm run db:import-sections   (container: node dist/scripts/import-sections.js)
 */
import '../config/load-env.js'; // must stay first
import { readDatabaseUrl } from '../config/validate-env.js';
import { createScriptPrismaClient } from '../database/db-client.js';
import { importPageSections } from '../database/import/import-page-sections.js';

const prisma = createScriptPrismaClient(readDatabaseUrl(process.env));
try {
  const result = await importPageSections(prisma);
  console.log(
    `Page sections: ${result.sections} section(s) on ${result.pagesFilled.length} page(s) ` +
      `[${result.pagesFilled.join(', ') || 'none'}]; ${result.mediaCreated} image(s) added; ` +
      `skipped (already have sections): [${result.pagesSkipped.join(', ') || 'none'}].`,
  );
} finally {
  await prisma.$disconnect();
}
