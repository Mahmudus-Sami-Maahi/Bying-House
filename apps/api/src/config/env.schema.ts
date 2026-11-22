import { z } from 'zod';

/**
 * Every environment variable the API reads, validated once at startup.
 * Add new variables here (and to .env.example) in the phase that needs them.
 */

const LOG_LEVELS = ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'] as const;

const booleanFlag = z.enum(['true', 'false']).transform((value) => value === 'true');

const commaSeparatedOrigins = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url({ protocol: /^https?$/ })));

/** `VAR=` (empty) in an env file means "not set", as the .env.example comments promise. */
const emptyAsUnset = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === 'string' && value.trim() === '' ? undefined : value), schema);

/** A random secret: at least 32 characters (e.g. `openssl rand -base64 48`). */
const secret = z.string().min(32, 'must be at least 32 characters (use: openssl rand -base64 48)');

/** The variables and their rules, before cross-field checks and defaults that depend on NODE_ENV. */
export const envFields = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_VERSION: z.string().min(1).default('dev'),

  DATABASE_URL: z
    .string()
    .min(1)
    .refine((value) => /^postgres(ql)?:\/\//.test(value), {
      message: 'must be a postgresql:// connection string',
    }),

  /** Max PostgreSQL connections for this process (pg Pool `max`; driver default 10). */
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).optional(),

  CORS_ORIGINS: commaSeparatedOrigins,
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  REQUEST_BODY_LIMIT: z
    .string()
    .regex(/^\d+(kb|mb)$/)
    .default('512kb'),

  LOG_LEVEL: z.enum(LOG_LEVELS).default('log'),
  LOG_FORMAT: z.enum(['json', 'pretty']).optional(),

  SWAGGER_ENABLED: booleanFlag.optional(),

  // --- Authentication (Phase 5) ---
  /** Secret mixed into session-token hashes (HMAC-SHA256). Changing it signs everyone out. */
  SESSION_PEPPER: secret,
  /** Shared secret between web and api: lets Next.js forward the visitor's IP (X-Client-Ip). */
  INTERNAL_API_KEY: secret,
  /** Sign out after this many minutes without activity. */
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(1440).default(120),
  /** Sign out this many hours after sign-in, whatever the activity. */
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).max(168).default(12),
  /** Login attempts allowed per client IP within LOGIN_RATE_WINDOW_SECONDS. */
  LOGIN_RATE_LIMIT: z.coerce.number().int().min(1).max(10000).default(10),
  LOGIN_RATE_WINDOW_SECONDS: z.coerce.number().int().min(1).max(86400).default(900),

  // --- Content (Phase 7) ---
  /** Where Next.js receives cache-revalidation webhooks (e.g. http://web:3000/api/revalidate). Unset = disabled. */
  REVALIDATE_URL: emptyAsUnset(z.url({ protocol: /^https?$/ }).optional()),
  /** HMAC-SHA256 secret shared with the web app for those webhooks. */
  REVALIDATE_SECRET: emptyAsUnset(
    z.string().min(32, 'must be at least 32 characters (use: openssl rand -base64 48)').optional(),
  ),
  /** Where uploaded media is stored (design §11). Only the local disk driver exists so far; S3 comes later. */
  STORAGE_DRIVER: z.enum(['local']).default('local'),
  /** Local disk driver: directory for uploaded files (Docker: /data/media on the `media` volume). */
  MEDIA_ROOT: z.string().trim().min(1).default('.data/media'),
  /** Public base URL for uploaded media (Phase 9); external assets keep their own URL. */
  MEDIA_PUBLIC_BASE_URL: z
    .string()
    .regex(/^(https?:\/\/\S+|\/\S*)$/, 'must be a URL or an absolute path')
    .default('/media'),

  // --- Inquiries and e-mail (Phase 10) ---
  /** The public website (e.g. https://www.metamaxfashions.com), for links in e-mails. Unset = no links. */
  SITE_URL: emptyAsUnset(z.url({ protocol: /^https?$/ }).optional()),
  /**
   * How e-mails leave the outbox (design D16): "smtp" (production, Hostinger
   * business mail), "file" (development: .eml files in MAIL_FILE_DIR) or
   * "disabled" (e-mails stay queued until a transport is configured).
   */
  MAIL_TRANSPORT: z.enum(['smtp', 'file', 'disabled']).default('disabled'),
  SMTP_HOST: emptyAsUnset(z.string().trim().min(1).optional()),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  /** TLS from the first byte (port 465). With false, STARTTLS is required (port 587). */
  SMTP_SECURE: booleanFlag.default(true),
  SMTP_USER: emptyAsUnset(z.string().trim().min(1).optional()),
  SMTP_PASS: emptyAsUnset(z.string().min(1).optional()),
  /** Sender, e.g. "MetaMax Fashions <no-reply@metamaxfashions.com>". */
  MAIL_FROM: emptyAsUnset(z.string().trim().min(3).max(200).optional()),
  MAIL_FILE_DIR: z.string().trim().min(1).default('.data/mail'),
  /** Who is told about new inquiries (comma-separated). Empty = the primary e-mail in Site settings. */
  INQUIRY_NOTIFY_TO: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((address) => address.trim().toLowerCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.email('INQUIRY_NOTIFY_TO must list e-mail addresses'))),
  /** Inquiries accepted per visitor (IP) within INQUIRY_RATE_WINDOW_SECONDS. */
  INQUIRY_RATE_LIMIT: z.coerce.number().int().min(1).max(1000).default(5),
  INQUIRY_RATE_WINDOW_SECONDS: z.coerce.number().int().min(60).max(86400).default(3600),
  /** Image uploads accepted per admin within MEDIA_UPLOAD_WINDOW_SECONDS (protects disk and CPU). */
  MEDIA_UPLOAD_LIMIT: z.coerce.number().int().min(1).max(10000).default(300),
  MEDIA_UPLOAD_WINDOW_SECONDS: z.coerce.number().int().min(60).max(86400).default(600),
  /** How often the outbox is checked for e-mails to send. */
  OUTBOX_POLL_SECONDS: z.coerce.number().int().min(2).max(3600).default(15),
});

export const envSchema = envFields
  .superRefine((env, ctx) => {
    if (env.MAIL_TRANSPORT === 'smtp') {
      for (const key of ['SMTP_HOST', 'MAIL_FROM'] as const) {
        if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'is required when MAIL_TRANSPORT=smtp' });
      }
    }
    // Webhooks to the web app need the shared secret (Phase 12): a URL without one is a mistake.
    if (env.REVALIDATE_URL && !env.REVALIDATE_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['REVALIDATE_SECRET'], message: 'is required when REVALIDATE_URL is set' });
    }
    if (env.NODE_ENV !== 'production') return;
    for (const key of ['SESSION_PEPPER', 'INTERNAL_API_KEY', 'REVALIDATE_SECRET'] as const) {
      const value = env[key];
      if (value && /change-me|example|dev-only|test-only/i.test(value)) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: 'must be a real random secret in production',
        });
      }
    }
  })
  .transform((env) => ({
    ...env,
    // JSON logs in production unless overridden; readable logs elsewhere.
    LOG_FORMAT: env.LOG_FORMAT ?? (env.NODE_ENV === 'production' ? 'json' : 'pretty'),
    // API docs on by default outside production; in production they must be
    // switched on explicitly (and are protected at the proxy, Phase 14).
    SWAGGER_ENABLED: env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production',
  }));

export type Env = z.output<typeof envSchema>;
export type LogLevel = (typeof LOG_LEVELS)[number];
export const ALL_LOG_LEVELS = LOG_LEVELS;
