import type { MailMessage } from './mail-sender.js';

/*
 * E-mail templates. They are rendered when the outbox sends, from the payload
 * stored with the outbox row, so a retry sends exactly the same e-mail.
 * Every value that came from a visitor is escaped in the HTML part.
 */

export interface InquiryEmailPayload {
  inquiryId: string;
  type: string;
  name: string;
  company: string | null;
  email: string;
  phone: string | null;
  country: string | null;
  category: string | null;
  quantity: string | null;
  message: string;
  receivedAt: string;
  siteName: string;
  /** Link to the inquiry in the admin panel (absolute), when the site URL is known. */
  adminUrl: string | null;
}

const TYPE_LABELS: Record<string, string> = {
  QUOTATION: 'Quotation request',
  SAMPLE: 'Sample request',
  PARTNERSHIP: 'Partnership inquiry',
  GENERAL: 'General inquiry',
};

export const typeLabel = (type: string) => TYPE_LABELS[type] ?? 'Inquiry';

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const paragraphs = (text: string) =>
  escapeHtml(text)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px">${p.replace(/\n/g, '<br>')}</p>`)
    .join('');

function layout(title: string, body: string, footer: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#16191f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px">
<tr><td style="padding:28px 32px 8px"><h1 style="margin:0;font-size:20px">${escapeHtml(title)}</h1></td></tr>
<tr><td style="padding:12px 32px 24px;font-size:15px;line-height:1.6">${body}</td></tr>
<tr><td style="padding:16px 32px 28px;font-size:12px;color:#6b6b6b;border-top:1px solid #eee">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

function details(p: InquiryEmailPayload): [string, string][] {
  return (
    [
      ['Type', typeLabel(p.type)],
      ['Name', p.name],
      ['Company', p.company],
      ['E-mail', p.email],
      ['Phone / WhatsApp', p.phone],
      ['Country', p.country],
      ['Product category', p.category],
      ['Estimated quantity', p.quantity],
    ] as [string, string | null][]
  ).filter((row): row is [string, string] => Boolean(row[1]));
}

/** To MetaMax staff: a new inquiry arrived. Reply-To is the buyer, so "Reply" answers them. */
export function inquiryNotification(p: InquiryEmailPayload, to: string[]): MailMessage {
  const rows = details(p);
  const subject = `New ${typeLabel(p.type).toLowerCase()} from ${p.name}${p.company ? ` (${p.company})` : ''}`;
  const text = [
    `${typeLabel(p.type)} received on ${p.siteName}.`,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    'Message:',
    p.message,
    '',
    p.adminUrl ? `Open in the admin panel: ${p.adminUrl}` : '',
    'Reply to this e-mail to answer the buyer directly.',
  ].join('\n');
  const table = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#6b6b6b;white-space:nowrap;vertical-align:top">${escapeHtml(k)}</td><td style="padding:4px 0">${escapeHtml(v)}</td></tr>`,
    )
    .join('');
  const html = layout(
    `New ${typeLabel(p.type).toLowerCase()}`,
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:16px">${table}</table>
<h2 style="font-size:15px;margin:16px 0 8px">Message</h2>${paragraphs(p.message)}
${p.adminUrl ? `<p style="margin:20px 0 0"><a href="${escapeHtml(p.adminUrl)}" style="background:#16191f;color:#ffffff;padding:10px 18px;border-radius:999px;text-decoration:none">Open in the admin panel</a></p>` : ''}`,
    'Reply to this e-mail to answer the buyer directly.',
  );
  return { to, replyTo: p.email, subject, text, html };
}

/**
 * To the buyer: we received your inquiry (Phase 1 Q2).
 *
 * Fixed wording only (Phase 12): it repeats nothing the visitor typed — not the message and not
 * the name — because the form accepts any recipient address, so an echoed text would let anyone
 * send their own content (e.g. phishing links) from the company's mail domain. The full inquiry
 * still reaches the team in the notification e-mail.
 */
export function inquiryAcknowledgement(p: InquiryEmailPayload): MailMessage {
  const kind = typeLabel(p.type).toLowerCase();
  const subject = `We received your ${kind} — ${p.siteName}`;
  const text = [
    'Hello,',
    '',
    `Thank you for contacting ${p.siteName}. We have received your ${kind} and will reply within one business day.`,
    '',
    `Kind regards,`,
    p.siteName,
  ].join('\n');
  const html = layout(
    'Thank you for your inquiry',
    `<p style="margin:0 0 12px">Thank you for contacting ${escapeHtml(p.siteName)}. We have received your ${escapeHtml(kind)} and will reply within one business day.</p>
<p style="margin:16px 0 0">Kind regards,<br>${escapeHtml(p.siteName)}</p>`,
    `You receive this e-mail because this address was entered in the inquiry form on ${escapeHtml(p.siteName)}'s website. If that was not you, you can ignore it.`,
  );
  return { to: [p.email], subject, text, html };
}
