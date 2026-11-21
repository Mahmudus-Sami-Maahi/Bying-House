import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import nodemailer from 'nodemailer';
import type { Env } from '../../config/env.schema.js';

/** One rendered e-mail, ready to send. */
export interface MailMessage {
  to: string[];
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Sends rendered e-mails (design D16). Only the outbox worker calls it, so a
 * failure is retried later instead of failing the visitor's request.
 */
export interface MailSender {
  readonly kind: 'smtp' | 'file' | 'disabled';
  send(message: MailMessage): Promise<void>;
}

export const MAIL_SENDER = Symbol('MAIL_SENDER');

/** No characters that could start a new header line. */
const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();

export function createMailSender(env: Env): MailSender {
  const from = env.MAIL_FROM ?? 'MetaMax Fashions <no-reply@localhost>';

  if (env.MAIL_TRANSPORT === 'smtp') {
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      // Port 587: refuse to send unless the server upgrades to TLS.
      requireTLS: !env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } : undefined,
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
    return {
      kind: 'smtp',
      async send(message) {
        await transport.sendMail({
          from,
          to: message.to,
          replyTo: message.replyTo,
          subject: oneLine(message.subject),
          text: message.text,
          html: message.html,
        });
      },
    };
  }

  if (env.MAIL_TRANSPORT === 'file') {
    // Development: writes each message as an .eml file (open it with any mail program).
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
    const dir = resolve(env.MAIL_FILE_DIR);
    return {
      kind: 'file',
      async send(message) {
        const info = await transport.sendMail({
          from,
          to: message.to,
          replyTo: message.replyTo,
          subject: oneLine(message.subject),
          text: message.text,
          html: message.html,
        });
        await mkdir(dir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        await writeFile(resolve(dir, `${stamp}-${randomUUID().slice(0, 8)}.eml`), info.message as Buffer);
      },
    };
  }

  return {
    kind: 'disabled',
    send() {
      return Promise.reject(new Error('E-mail sending is disabled (MAIL_TRANSPORT=disabled)'));
    },
  };
}
