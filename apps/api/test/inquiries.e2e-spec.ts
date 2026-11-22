import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { importWebContent } from '../src/database/import/import-web-content.js';
import { webContentSnapshot } from '../src/database/import/web-content.snapshot.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { MAIL_SENDER, type MailMessage, type MailSender } from '../src/infrastructure/mail/mail-sender.js';
import { OutboxService } from '../src/infrastructure/mail/outbox.service.js';
import { MaintenanceService } from '../src/infrastructure/maintenance/maintenance.service.js';
import { createTestUsers, PASSWORDS, type TestUsers } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

/** Captures e-mails instead of sending them; can be told to fail. */
class FakeSender implements MailSender {
  readonly kind = 'smtp' as const;
  sent: MailMessage[] = [];
  failing = false;
  send(message: MailMessage) {
    if (this.failing) return Promise.reject(new Error('SMTP 421 try again later'));
    this.sent.push(message);
    return Promise.resolve();
  }
}

const valid = {
  type: 'quotation',
  name: 'Anna Berg',
  company: 'Nordic Apparel AB',
  email: 'Anna.Berg@Example.com',
  phone: '+46 70 123 45 67',
  country: 'Sweden',
  categorySlug: 'denim-jeans',
  quantity: '3,000 pcs',
  message: 'We would like a quotation for 3,000 pairs of stretch denim jeans.',
  consent: true,
  website: '',
  sourcePath: '/contact',
};

/**
 * Phase 10: public inquiry submission (validation, rate limit, double-submit
 * protection, honeypot), queued e-mails with retries, the admin inbox
 * (permissions, status, notes, CSV export, erasure) and the maintenance job.
 */
describe('Inquiries (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let users: TestUsers;
  const mail = new FakeSender();
  const tokens: Partial<Record<keyof TestUsers, string>> = {};
  const internalKey = process.env.INTERNAL_API_KEY ?? '';

  const http = () => request(app.getHttpServer());
  let nextIp = 0;
  const submit = (body: object, ip = `198.51.100.${(nextIp += 1) % 250}`, headers: Record<string, string> = {}) =>
    http()
      .post('/api/v1/public/inquiries')
      .set({ 'x-internal-key': internalKey, 'x-client-ip': ip, ...headers })
      .send(body);
  const as = (who: keyof TestUsers) => {
    const auth = { Authorization: `Bearer ${tokens[who]}` };
    return {
      get: (p: string) => http().get(`/api/v1/admin${p}`).set(auth),
      post: (p: string, body?: object) => http().post(`/api/v1/admin${p}`).set(auth).send(body),
      patch: (p: string, body: object) => http().patch(`/api/v1/admin${p}`).set(auth).send(body),
      delete: (p: string) => http().delete(`/api/v1/admin${p}`).set(auth),
    };
  };

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    app = await createTestApp({
      env: { INQUIRY_RATE_LIMIT: '3', INQUIRY_NOTIFY_TO: 'sales@metamax.test, md@metamax.test', SITE_URL: 'https://www.metamax.test' },
      overrides: [{ provide: MAIL_SENDER, useValue: mail }],
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await truncateAllTables(prisma);
    await importWebContent(prisma, webContentSnapshot);
    users = await createTestUsers(prisma);
    for (const who of ['owner', 'editor', 'sales'] as const) {
      const res = await http()
        .post('/api/v1/admin/auth/login')
        .set({ 'x-internal-key': internalKey, 'x-client-ip': `203.0.113.${who.length}` })
        .send({ email: users[who].email, password: PASSWORDS[who] })
        .expect(200);
      tokens[who] = res.body.data.token;
    }
    mail.sent = [];
    mail.failing = false;
  });

  it('stores a valid inquiry, queues both e-mails and sends them', async () => {
    const res = await submit(valid).expect(201);
    const row = await prisma.inquiry.findUniqueOrThrow({ where: { id: res.body.data.id }, include: { emails: true } });
    expect(row).toMatchObject({
      type: 'QUOTATION',
      status: 'NEW',
      email: 'anna.berg@example.com',
      categorySnapshot: 'Denim & Jeans',
      sourcePath: '/contact',
      consentTextVersion: '2026-11',
    });
    expect(row.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.ipHash).not.toContain('198.51.100');
    expect(row.emails.map((e) => e.kind).sort()).toEqual(['INQUIRY_ACKNOWLEDGEMENT', 'INQUIRY_NOTIFICATION']);

    expect(await app.get(OutboxService).processDue()).toEqual({ sent: 2, failed: 0 });
    const notification = mail.sent.find((m) => m.to.includes('sales@metamax.test'))!;
    expect(notification.to).toEqual(['sales@metamax.test', 'md@metamax.test']);
    expect(notification.replyTo).toBe('anna.berg@example.com');
    expect(notification.html).toContain(`https://www.metamax.test/admin/inquiries/${row.id}`);
    // The buyer's confirmation is fixed text: it repeats nothing the visitor typed (Phase 12).
    const ack = mail.sent.find((m) => m.to[0] === 'anna.berg@example.com')!;
    expect(ack.text).toContain('We have received your');
    expect(ack.text).not.toContain('Anna');
    expect(ack.text).not.toContain(valid.message);
    expect(ack.html).not.toContain(valid.message.slice(0, 40));
    expect(await app.get(OutboxService).processDue()).toEqual({ sent: 0, failed: 0 }); // nothing sent twice
  });

  it('validates like the form, with field paths', async () => {
    const res = await submit({ ...valid, name: 'A', email: 'nope', message: 'short', consent: false, categorySlug: 'no-such' }).expect(422);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'email', 'message', 'consent']));
    const category = await submit({ ...valid, categorySlug: 'no-such-category' }).expect(422);
    expect(category.body.error.details[0].path).toBe('categorySlug');
    expect(await prisma.inquiry.count()).toBe(0);
  });

  it('treats a repeated Idempotency-Key as the same inquiry', async () => {
    const key = { 'idempotency-key': 'form-0190d0a0-key-0001' };
    const first = await submit(valid, undefined, key).expect(201);
    const again = await submit(valid, undefined, key).expect(201);
    expect(again.body.data.id).toBe(first.body.data.id);
    expect(await prisma.inquiry.count()).toBe(1);
    await submit(valid, undefined, { 'idempotency-key': 'bad key!' }).expect(422);
  });

  it('keeps honeypot submissions as spam and sends nothing', async () => {
    const res = await submit({ ...valid, website: 'http://spam.example' }).expect(201);
    const row = await prisma.inquiry.findUniqueOrThrow({ where: { id: res.body.data.id }, include: { emails: true } });
    expect(row.status).toBe('SPAM');
    expect(row.emails).toEqual([]);
    const inbox = await as('sales').get('/inquiries').expect(200);
    expect(inbox.body.data).toEqual([]); // spam is hidden unless asked for
    const spam = await as('sales').get('/inquiries?status=SPAM').expect(200);
    expect(spam.body.data).toHaveLength(1);
  });

  it('limits submissions per visitor and says when to retry', async () => {
    for (let i = 0; i < 3; i += 1) await submit(valid, '192.0.2.50').expect(201);
    const limited = await submit(valid, '192.0.2.50').expect(429);
    expect(limited.body.error.code).toBe('INQUIRY_RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    await submit(valid, '192.0.2.51').expect(201); // another visitor
  });

  it('retries failed e-mails with backoff, marks them FAILED in the end, and can send them again', async () => {
    const { body } = await submit(valid).expect(201);
    const outbox = app.get(OutboxService);
    mail.failing = true;
    expect(await outbox.processDue()).toEqual({ sent: 0, failed: 2 });
    const rows = await prisma.emailOutbox.findMany({ where: { inquiryId: body.data.id } });
    expect(rows.every((r) => r.status === 'PENDING' && r.attempts === 1 && r.lastError?.includes('421'))).toBe(true);
    expect(rows.every((r) => r.nextAttemptAt.getTime() > Date.now())).toBe(true);

    // Further attempts, each when due, until the last one gives up.
    for (let attempt = 2; attempt <= 6; attempt += 1) {
      await outbox.processDue(new Date(Date.now() + attempt * 30 * 86_400_000));
    }
    const failed = await prisma.emailOutbox.findMany({ where: { inquiryId: body.data.id } });
    expect(failed.every((r) => r.status === 'FAILED' && r.attempts === 6)).toBe(true);

    mail.failing = false;
    const retried = await as('sales').post(`/inquiries/${body.data.id}/emails/${failed[0].id}/retry`).expect(200);
    await outbox.processDue();
    const after = await prisma.emailOutbox.findUniqueOrThrow({ where: { id: failed[0].id } });
    expect(after.status).toBe('SENT');
    expect(retried.body.data.emails).toHaveLength(2);
  });

  it('runs the inbox: permissions, status, handler, notes, CSV export and erasure', async () => {
    const { body } = await submit({ ...valid, message: '=HYPERLINK("http://evil.example","click") please quote 500 pcs.' }).expect(201);
    const id = body.data.id;

    await as('editor').get('/inquiries').expect(403); // editors do not see personal data
    await http().get('/api/v1/admin/inquiries').expect(401);
    const list = await as('sales').get('/inquiries?q=nordic').expect(200);
    expect(list.body.data.map((i: { id: string }) => i.id)).toEqual([id]);

    await as('sales').patch(`/inquiries/${id}`, { status: 'IN_PROGRESS', handledById: users.sales.id }).expect(200);
    await as('sales').patch(`/inquiries/${id}`, { handledById: users.editor.id }).expect(200);
    await as('sales').patch(`/inquiries/${id}`, { handledById: '0190d0a0-0000-7000-8000-00000000dead' }).expect(422);
    const noted = await as('sales').post(`/inquiries/${id}/notes`, { body: 'Called Anna, sending fabric options.' }).expect(201);
    expect(noted.body.data.notes[0]).toMatchObject({ body: 'Called Anna, sending fabric options.', author: { id: users.sales.id } });

    const audit = await prisma.auditLog.findMany({ where: { entityId: id }, select: { action: true, changes: true } });
    expect(audit.map((a) => a.action).sort()).toEqual(['inquiry.note', 'inquiry.update', 'inquiry.update']);
    expect(JSON.stringify(audit)).not.toMatch(/Anna|anna\.berg|Called/); // no personal data in the audit log

    const stats = await as('sales').get('/inquiries/stats').expect(200);
    expect(stats.body.data.byStatus.IN_PROGRESS).toBe(1);
    expect(stats.body.data.emails).toMatchObject({ pending: 2, transport: 'smtp' });

    const csv = await as('sales').get('/inquiries/export.csv').expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toMatch(/attachment; filename="inquiries-\d{4}-\d{2}-\d{2}\.csv"/);
    expect(csv.text).toContain(`"'=HYPERLINK(""http://evil.example""`);
    expect(csv.text).toContain('"anna.berg@example.com"');
    await as('editor').get('/inquiries/export.csv').expect(403);

    await as('sales').delete(`/inquiries/${id}`).expect(204);
    expect(await prisma.inquiry.count()).toBe(0);
    expect(await prisma.emailOutbox.count()).toBe(0);
    expect(await prisma.inquiryNote.count()).toBe(0);
    await as('sales').get(`/inquiries/${id}`).expect(404);
  });

  it('maintenance removes old sessions, old sent e-mails and old audit entries only', async () => {
    const { body } = await submit(valid).expect(201);
    await app.get(OutboxService).processDue();
    const old = new Date(Date.now() - 40 * 86_400_000);
    await prisma.emailOutbox.updateMany({ where: { inquiryId: body.data.id }, data: { sentAt: old } });
    await prisma.session.updateMany({
      where: { adminUserId: users.editor.id },
      data: { createdAt: new Date(old.getTime() - 86_400_000), expiresAt: old, lastSeenAt: old },
    });
    await prisma.auditLog.create({ data: { action: 'test.old', entityType: 'system', createdAt: new Date(Date.now() - 800 * 86_400_000) } });

    const report = await app.get(MaintenanceService).run();
    expect(report).toMatchObject({ sentEmails: 2, sessions: 1, auditEntries: 1 });
    expect(await prisma.inquiry.count()).toBe(1); // the inquiry itself stays
    await as('owner').get('/inquiries').expect(200); // a current session stays
  });
});
