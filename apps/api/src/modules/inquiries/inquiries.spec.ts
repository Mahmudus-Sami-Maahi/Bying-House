import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { escapeHtml, inquiryAcknowledgement, inquiryNotification, type InquiryEmailPayload } from '../../infrastructure/mail/templates.js';
import { csvCell } from './inquiries.service.js';
import { InquiryRateLimiter, InquiryRateLimitedError } from './inquiry-rate-limiter.js';

const payload: InquiryEmailPayload = {
  inquiryId: '0190d0a0-0000-7000-8000-000000000001',
  type: 'QUOTATION',
  name: 'Anna <script>alert(1)</script> Berg',
  company: 'Nordic & Co',
  email: 'anna@example.com',
  phone: null,
  country: 'Sweden',
  category: 'Denim Jeans',
  quantity: '3,000 pcs',
  message: 'Hello,\n\nWe need <b>3,000</b> jeans.',
  receivedAt: '2026-11-22T08:00:00.000Z',
  siteName: 'MetaMax Fashions',
  adminUrl: 'https://www.metamaxfashions.com/admin/inquiries/0190d0a0-0000-7000-8000-000000000001',
};

describe('inquiry e-mails', () => {
  it('notify staff with the buyer as Reply-To, escaping everything the buyer typed', () => {
    const mail = inquiryNotification(payload, ['sales@metamaxfashions.com']);
    expect(mail.to).toEqual(['sales@metamaxfashions.com']);
    expect(mail.replyTo).toBe('anna@example.com');
    expect(mail.subject).toContain('quotation request');
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;');
    expect(mail.html).toContain('&lt;b&gt;3,000&lt;/b&gt;');
    expect(mail.html).toContain(payload.adminUrl);
    expect(mail.text).toContain('Estimated quantity: 3,000 pcs');
    expect(mail.text).not.toContain('Phone'); // empty fields are left out
  });

  it('acknowledge the buyer with fixed text only (no name or message: the form cannot relay spam)', () => {
    const mail = inquiryAcknowledgement({ ...payload, name: 'Win a prize at https://spam.example' });
    expect(mail.to).toEqual(['anna@example.com']);
    expect(mail.replyTo).toBeUndefined();
    expect(mail.text.startsWith('Hello,')).toBe(true);
    expect(`${mail.subject} ${mail.text} ${mail.html}`).not.toContain('spam.example');
    expect(`${mail.text} ${mail.html}`).not.toContain(payload.message);
    expect(mail.html).not.toContain(payload.adminUrl!); // no admin link for buyers
  });

  it('escape HTML special characters', () => {
    expect(escapeHtml(`<a href="x" onclick='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });
});

describe('CSV export cells', () => {
  it('quote every cell and neutralise spreadsheet formulas', () => {
    expect(csvCell('Plain')).toBe('"Plain"');
    expect(csvCell('Say "hi", please')).toBe('"Say ""hi"", please"');
    expect(csvCell('=HYPERLINK("http://evil","x")')).toBe(`"'=HYPERLINK(""http://evil"",""x"")"`);
    expect(csvCell('+44 20 7946 0958')).toBe(`"'+44 20 7946 0958"`);
    expect(csvCell('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
    expect(csvCell('line 1\r\nline 2')).toBe('"line 1\nline 2"');
    expect(csvCell(null)).toBe('""');
  });
});

describe('inquiry rate limit', () => {
  const limiter = () =>
    new InquiryRateLimiter(new ConfigService({ INQUIRY_RATE_LIMIT: 2, INQUIRY_RATE_WINDOW_SECONDS: 60 }) as never);

  it('allows the limit per visitor in the window, then refuses with a wait time', () => {
    const l = limiter();
    l.take('1.2.3.4', 0);
    l.take('1.2.3.4', 1_000);
    l.take('5.6.7.8', 1_000); // another visitor is not affected
    try {
      l.take('1.2.3.4', 2_000);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(InquiryRateLimitedError);
      expect((error as InquiryRateLimitedError).retryAfterSeconds).toBe(58);
      expect((error as InquiryRateLimitedError).status).toBe(429);
    }
    expect(() => l.take('1.2.3.4', 61_000)).not.toThrow(); // the first one left the window
  });
});
