import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { createMailSender, MAIL_SENDER } from './mail-sender.js';
import { OutboxService } from './outbox.service.js';

/** E-mail: the configured sender and the outbox (design D16). */
@Global()
@Module({
  providers: [
    {
      provide: MAIL_SENDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        createMailSender({
          MAIL_TRANSPORT: config.get('MAIL_TRANSPORT', { infer: true }),
          SMTP_HOST: config.get('SMTP_HOST', { infer: true }),
          SMTP_PORT: config.get('SMTP_PORT', { infer: true }),
          SMTP_SECURE: config.get('SMTP_SECURE', { infer: true }),
          SMTP_USER: config.get('SMTP_USER', { infer: true }),
          SMTP_PASS: config.get('SMTP_PASS', { infer: true }),
          MAIL_FROM: config.get('MAIL_FROM', { infer: true }),
          MAIL_FILE_DIR: config.get('MAIL_FILE_DIR', { infer: true }),
        } as Env),
    },
    OutboxService,
  ],
  exports: [OutboxService, MAIL_SENDER],
})
export class MailModule {}
