/**
 * Daily retention jobs: ended sessions, old outbox e-mails, the audit log
 * after two years, and images deleted more than 7 days ago. Safe to repeat.
 *
 * Run with: npm run maintenance   (container: node dist/scripts/maintenance.js)
 */
import '../config/load-env.js'; // must stay first
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { MaintenanceService } from '../infrastructure/maintenance/maintenance.service.js';

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
try {
  const report = await app.get(MaintenanceService).run();
  console.log('Maintenance done:');
  console.table({
    'ended sessions removed': report.sessions,
    'sent e-mails removed': report.sentEmails,
    'failed e-mails removed': report.failedEmails,
    'audit entries removed': report.auditEntries,
    'deleted images purged': report.media.purged,
    'images skipped': report.media.failed,
  });
  if (report.media.failed > 0) process.exitCode = 1;
} finally {
  await app.close();
}
