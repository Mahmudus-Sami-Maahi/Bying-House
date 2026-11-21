/**
 * Removes media deleted more than 7 days ago: the file, then the database row.
 * Images still referenced anywhere are skipped. Safe to run daily (Phase 14
 * schedules it on the server).
 *
 * Run with: npm run media:purge   (container: node dist/scripts/media-purge.js)
 */
import '../config/load-env.js'; // must stay first
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { MediaService, PURGE_AFTER_DAYS } from '../modules/media/media.service.js';

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
try {
  const result = await app.get(MediaService).purgeDeleted();
  console.log(`Media purge (deleted more than ${PURGE_AFTER_DAYS} days ago): ${result.purged} removed, ${result.failed} skipped.`);
  if (result.failed > 0) process.exitCode = 1;
} finally {
  await app.close();
}
