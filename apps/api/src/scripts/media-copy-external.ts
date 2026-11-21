/**
 * Copies every external (Unsplash) image onto our own storage, one by one.
 * Each asset keeps its id, so pages, categories and sections switch to the
 * copy without edits. Safe to stop and run again: copied images are skipped.
 *
 * Run with: npm run media:copy-external   (container: node dist/scripts/media-copy-external.js)
 */
import '../config/load-env.js'; // must stay first
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { MediaService } from '../modules/media/media.service.js';

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
try {
  const external = await app.get(PrismaService).mediaAsset.findMany({
    where: { source: 'EXTERNAL', deletedAt: null },
    select: { id: true, externalUrl: true },
    orderBy: { createdAt: 'asc' },
  });
  const media = app.get(MediaService);
  let copied = 0;
  let failed = 0;
  for (const [index, asset] of external.entries()) {
    try {
      const item = await media.copyExternal(asset.id);
      copied += 1;
      console.log(`[${index + 1}/${external.length}] copied ${asset.externalUrl} → ${item.url} (${item.width}×${item.height})`);
    } catch (error) {
      failed += 1;
      console.error(`[${index + 1}/${external.length}] FAILED ${asset.externalUrl}: ${(error as Error).message}`);
    }
  }
  console.log(`Done: ${copied} copied, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
} finally {
  await app.close();
}
