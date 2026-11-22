import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import type { Db } from '../../database/db-client.js';
import type { EmailKind, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MAIL_SENDER, type MailMessage, type MailSender } from './mail-sender.js';
import { inquiryAcknowledgement, inquiryNotification, type InquiryEmailPayload } from './templates.js';

/** Minutes to wait before attempt 2, 3, … ; after the last one the e-mail is FAILED. */
const BACKOFF_MINUTES = [1, 5, 30, 120, 360];
const MAX_ATTEMPTS = BACKOFF_MINUTES.length + 1;
const BATCH = 10;
/** A row stuck in SENDING this long (the API stopped mid-send) is retried. */
const STALE_SENDING_MS = 10 * 60 * 1000;

export interface OutboxEntry {
  kind: EmailKind;
  to: string[];
  subject: string;
  payload: InquiryEmailPayload;
  inquiryId?: string;
}

/**
 * Reliable e-mail without a queue server (design D16): e-mails are written to
 * the `email_outbox` table in the same transaction as the data they belong
 * to, then sent by a worker in the API process with retries and backoff.
 * A failed SMTP server never fails a visitor's request.
 */
@Injectable()
export class OutboxService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxService.name);
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<unknown> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    @Inject(MAIL_SENDER) private readonly sender: MailSender,
  ) {}

  get transport(): MailSender['kind'] {
    return this.sender.kind;
  }

  onApplicationBootstrap(): void {
    if (this.sender.kind === 'disabled') {
      this.logger.warn('E-mail sending is disabled (MAIL_TRANSPORT=disabled): e-mails stay queued in the outbox.');
      return;
    }
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return; // tests call processDue() themselves
    const every = this.config.get('OUTBOX_POLL_SECONDS', { infer: true }) * 1000;
    this.timer = setInterval(() => void this.processDue(), every);
    this.timer.unref();
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.running; // let an e-mail in flight finish
  }

  /** Queues e-mails inside the caller's transaction. */
  async enqueue(db: Db, entries: OutboxEntry[]): Promise<void> {
    if (entries.length === 0) return;
    await db.emailOutbox.createMany({
      data: entries.map((e) => ({
        kind: e.kind,
        toAddresses: e.to,
        subject: e.subject.slice(0, 255),
        payload: e.payload as unknown as Prisma.InputJsonObject,
        inquiryId: e.inquiryId,
      })),
    });
  }

  /** Sends what is due; one pass at a time. Returns how many were sent and failed. */
  processDue(now = new Date()): Promise<{ sent: number; failed: number }> {
    if (this.running) return this.running as Promise<{ sent: number; failed: number }>;
    const run = this.runOnce(now).finally(() => {
      this.running = null;
    });
    this.running = run;
    return run;
  }

  private async runOnce(now: Date) {
    let sent = 0;
    let failed = 0;
    if (this.sender.kind === 'disabled') return { sent, failed };
    try {
      // Rows left in SENDING by a crash go back to the queue.
      await this.prisma.emailOutbox.updateMany({
        where: { status: 'SENDING', updatedAt: { lt: new Date(now.getTime() - STALE_SENDING_MS) } },
        data: { status: 'PENDING' },
      });
      // Claim a batch; SKIP LOCKED keeps a second API instance from taking the same rows.
      const claimed = await this.prisma.$queryRaw<{ id: string }[]>`
        UPDATE email_outbox SET status = 'SENDING', updated_at = now()
        WHERE id IN (
          SELECT id FROM email_outbox
          WHERE status = 'PENDING' AND next_attempt_at <= ${now}
          ORDER BY next_attempt_at
          LIMIT ${BATCH}
          FOR UPDATE SKIP LOCKED
        )
        RETURNING id`;
      for (const { id } of claimed) {
        const ok = await this.deliver(id, now);
        if (ok) sent += 1;
        else failed += 1;
      }
    } catch (error) {
      this.logger.error(`Outbox pass failed: ${(error as Error).message}`);
    }
    return { sent, failed };
  }

  private async deliver(id: string, now: Date): Promise<boolean> {
    const row = await this.prisma.emailOutbox.findUniqueOrThrow({ where: { id } });
    const attempts = row.attempts + 1;
    try {
      await this.sender.send(render(row.kind, row.toAddresses, row.payload as unknown as InquiryEmailPayload));
      await this.prisma.emailOutbox.update({
        where: { id },
        data: { status: 'SENT', attempts, sentAt: new Date(), lastError: null },
      });
      return true;
    } catch (error) {
      const finalAttempt = attempts >= MAX_ATTEMPTS;
      const delay = BACKOFF_MINUTES[Math.min(attempts - 1, BACKOFF_MINUTES.length - 1)] * 60_000;
      // The error text is kept for the admin; it never contains the e-mail body.
      const reason = (error as Error).message.slice(0, 1000);
      await this.prisma.emailOutbox.update({
        where: { id },
        data: {
          status: finalAttempt ? 'FAILED' : 'PENDING',
          attempts,
          lastError: reason,
          nextAttemptAt: new Date(now.getTime() + delay),
        },
      });
      // Logs keep no personal data: addresses an SMTP server quotes back are masked (Phase 12).
      this.logger.warn(`E-mail ${id} (${row.kind}) attempt ${attempts} failed${finalAttempt ? '; giving up' : ''}: ${maskEmails(reason)}`);
      return false;
    }
  }

  /** Puts a FAILED e-mail back in the queue (admin "Send again"). */
  async retry(id: string, inquiryId: string): Promise<boolean> {
    const result = await this.prisma.emailOutbox.updateMany({
      where: { id, inquiryId, status: 'FAILED' },
      data: { status: 'PENDING', attempts: 0, nextAttemptAt: new Date(), lastError: null },
    });
    return result.count > 0;
  }

  async counts() {
    const rows = await this.prisma.emailOutbox.groupBy({ by: ['status'], _count: { _all: true } });
    const count = (status: string) => rows.find((r) => r.status === status)?._count._all ?? 0;
    return { pending: count('PENDING') + count('SENDING'), failed: count('FAILED'), transport: this.sender.kind };
  }
}

function render(kind: EmailKind, to: string[], payload: InquiryEmailPayload): MailMessage {
  switch (kind) {
    case 'INQUIRY_NOTIFICATION':
      return inquiryNotification(payload, to);
    case 'INQUIRY_ACKNOWLEDGEMENT':
      return inquiryAcknowledgement(payload);
  }
}

/** Replaces e-mail addresses in a log message: "anna@example.com" becomes "a***@example.com". */
export function maskEmails(text: string): string {
  return text.replace(/([A-Za-z0-9])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '$1***@$2');
}
