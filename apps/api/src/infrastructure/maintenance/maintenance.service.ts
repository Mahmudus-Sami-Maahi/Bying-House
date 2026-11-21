import { Injectable, Logger } from '@nestjs/common';
import { MediaService } from '../../modules/media/media.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY = 24 * 60 * 60 * 1000;

/** How long data is kept before the daily maintenance removes it. */
export const RETENTION = {
  /** Sessions that ended (expired, revoked or idle) — kept a while for the "devices" list. */
  endedSessionsDays: 30,
  /** Sent e-mails: their payload holds personal data that the inquiry itself already has. */
  sentEmailsDays: 30,
  /** E-mails that never went out, kept longer so the admin can see what failed. */
  failedEmailsDays: 90,
  /** Audit log (design §13: two years). */
  auditLogDays: 730,
} as const;

export interface MaintenanceReport {
  sessions: number;
  sentEmails: number;
  failedEmails: number;
  auditEntries: number;
  media: { purged: number; failed: number };
}

/**
 * Daily retention jobs (carried forward from Phases 4, 5 and 9). Run by
 * `npm run maintenance` from the server's scheduler (Phase 14). Every step
 * is safe to repeat.
 */
@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  async run(now = new Date()): Promise<MaintenanceReport> {
    const before = (days: number) => new Date(now.getTime() - days * DAY);

    const sessionCutoff = before(RETENTION.endedSessionsDays);
    const sessions = await this.prisma.session.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: sessionCutoff } }, { revokedAt: { lt: sessionCutoff } }, { lastSeenAt: { lt: sessionCutoff } }],
      },
    });
    const sentEmails = await this.prisma.emailOutbox.deleteMany({
      where: { status: 'SENT', sentAt: { lt: before(RETENTION.sentEmailsDays) } },
    });
    const failedEmails = await this.prisma.emailOutbox.deleteMany({
      where: { status: 'FAILED', updatedAt: { lt: before(RETENTION.failedEmailsDays) } },
    });
    const auditEntries = await this.prisma.auditLog.deleteMany({ where: { createdAt: { lt: before(RETENTION.auditLogDays) } } });
    const media = await this.media.purgeDeleted(now);

    const report = {
      sessions: sessions.count,
      sentEmails: sentEmails.count,
      failedEmails: failedEmails.count,
      auditEntries: auditEntries.count,
      media,
    };
    this.logger.log(`Maintenance done: ${JSON.stringify(report)}`);
    return report;
  }
}
