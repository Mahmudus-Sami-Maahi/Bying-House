# MetaMax Fashions — API

NestJS 12 backend for the MetaMax Fashions website and admin panel.
Stack: Node.js 26 LTS · NestJS 12 (ESM) · Prisma ORM 7.10 · PostgreSQL 18 · Zod · Vitest.

Architecture and decisions: [`docs/backend/`](../../docs/backend/PROGRESS.md).

## Local development

Requirements: Node.js 26, Docker Desktop (for PostgreSQL).

```bash
# from the repository root: start PostgreSQL (localhost:5432, databases metamax + metamax_test)
docker compose -f infra/compose/docker-compose.dev.yml up -d

cd apps/api
cp .env.example .env            # local settings
cp .env.test.example .env.test  # e2e test settings
npm ci
npm run start:dev               # http://localhost:4000/api/docs
```

## Scripts

| Command | What it does |
|---|---|
| `npm run start:dev` | Run with reload |
| `npm run build` | Generate Prisma Client and compile to `dist/` |
| `npm run start:prod` | Run the compiled app |
| `npm run lint` | oxlint (type-aware) |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests |
| `npm run test:e2e` | End-to-end tests. Applies migrations to the test database first; the database tests need PostgreSQL and **empty it** (it must be named `*_test`) |
| `npm run openapi:export` | Write `openapi.json` (commit it; CI checks it is current) |
| `npm run db:migrate:dev` | Create/apply a migration locally |
| `npm run db:migrate:deploy` | Apply committed migrations (production uses this, via the deploy script) |
| `npm run db:status` | Show which migrations are applied |
| `npm run db:seed` | Create missing roles, menus and page rows (safe to repeat; never changes existing rows). Run `npm run build` first |
| `npm run db:import-content` | One-time import of the website's current content into an **empty** database (refuses otherwise), then the page sections. Run `npm run build` first |
| `npm run maintenance` | Daily retention jobs: ended sessions (30 days), sent e-mails (30 days), failed e-mails (90 days), audit log (2 years), deleted images (7 days). Run `npm run build` first |
| `npm run media:purge` | Removes images deleted more than 7 days ago (file and row); still-used images are skipped. Run daily. Run `npm run build` first |
| `npm run media:copy-external` | Copies every Unsplash image onto our storage; each keeps its id, so the website switches without edits. Safe to stop and repeat. Run `npm run build` first |
| `npm run db:import-sections` | Creates the page sections for pages that have none yet and publishes them; never touches a page that has sections (safe to repeat). Run `npm run build` first |
| `npm run admin:create -- --email <email> --name "<name>" [--role OWNER]` | Create an admin account (first Owner). Asks for the password (hidden) or reads it from stdin; never as an argument. Run `npm run build` first |
| `npm run content:extract` | Retired in Phase 7: the website data files it read were removed; the committed snapshot is the import source |

## Database

Schema: `prisma/schema.prisma`. Design notes and the table list: [`docs/backend/04-database.md`](../../docs/backend/04-database.md).

First-time setup of a database:

```bash
npm run build
npm run db:migrate:deploy
npm run db:import-content   # also creates the reference data
```

`DATABASE_POOL_MAX` caps this process's PostgreSQL connections (driver default 10). **Without Docker**, `npx prisma dev` gives a local stand-in database (PGlite, single session): run the API and the e2e tests with `DATABASE_POOL_MAX=1` against it, because that stand-in corrupts results when a transaction on one connection overlaps queries on another. Real PostgreSQL does not need this.

Migration rules: never edit a migration that has been applied anywhere; keep changes backward-compatible (expand, migrate, contract); hand-written SQL (CHECK constraints, `NULLS NOT DISTINCT`) goes into the migration file and is listed in `04-database.md`.

## Endpoints so far

| Path | Purpose |
|---|---|
| `GET /api/health/live` | Liveness (process up, app version) |
| `GET /api/health/ready` | Readiness (database reachable) |
| `GET /api/docs` · `/api/docs-json` | Swagger UI · OpenAPI JSON (off by default in production) |
| `POST /api/v1/admin/auth/login` · `logout` · `GET me` · `POST change-password` · `GET/DELETE sessions` | Admin sign-in and sessions (Bearer token) |
| `/api/v1/admin/users` · `/api/v1/admin/roles` | Admin user management (`users.manage`) |
| `/api/v1/admin/settings` · `GET /api/v1/public/site` | Site settings (`settings.manage`); public settings + menus |
| `/api/v1/admin/navigation/**` | Menus and links, ordering (`content.write`) |
| `/api/v1/admin/{collection}` · `GET /api/v1/public/{collection}` | 11 content collections (services, testimonials, stats, certifications, markets, process-steps, quality-steps, capabilities, sustainability-pillars, values, team): CRUD + `PUT …/order` (`content.write`) |
| `/api/v1/admin/catalog/**` · `/api/v1/public/catalog/**` | Categories, styles, galleries (`catalog.write`) |
| `POST /api/v1/public/inquiries` · `/api/v1/admin/inquiries/**` | Inquiry form (rate-limited, `Idempotency-Key`), inbox (`inquiries.read`), status/notes/export/erasure (`inquiries.manage`) |
| `/api/v1/admin/pages/**` · `/api/v1/admin/sections/{id}` · `GET /api/v1/admin/section-types` · `GET /api/v1/public/pages[/{slug}]` | Pages made of typed sections (`content.write`; publishing `content.publish`) |
| `/api/v1/admin/media/**` · `GET /api/v1/public/media/{yyyy}/{mm}/{file}` | Media library: upload (`media.write`, multipart `file` + `alt`), alt text, where used, delete (409 while used; restorable 7 days), copy Unsplash images; uploaded files |
| `/api/v1/admin/revalidation` | Website cache status and "refresh everything" |

Every route declares its access: `@Public()`, `@Authenticated()` or `@RequirePermissions(...)`. A route without one is denied (403). Details: [`docs/backend/05-auth.md`](../../docs/backend/05-auth.md).

## Page sections

Section types live in `src/modules/pages/section-types.ts`: one field list per type produces both the validation schema and the admin form. Adding an optional field needs no other change; anything else bumps `SCHEMA_VERSION` and ships a migration of the stored sections. Details: [`docs/backend/08-sections.md`](../../docs/backend/08-sections.md).

## Media

Uploads are checked by their real file type, re-encoded as WebP by `sharp` (EXIF/GPS removed, at most 3200 px) and stored through `src/infrastructure/storage` (`STORAGE_DRIVER=local`, files under `MEDIA_ROOT`, default `.data/media`, git-ignored). In production Nginx serves `/media` from the volume. Details: [`docs/backend/09-media.md`](../../docs/backend/09-media.md).

## E-mail

Inquiry e-mails are queued in the `email_outbox` table with the inquiry and sent by a worker in the API (retries with backoff). `MAIL_TRANSPORT=smtp` sends through `SMTP_*` (Hostinger business mail); `file` writes `.eml` files to `MAIL_FILE_DIR` for development (default `.data/mail`, git-ignored); `disabled` keeps them queued. Notifications go to `INQUIRY_NOTIFY_TO` (default: the primary e-mail in Site settings). Details: [`docs/backend/10-inquiries.md`](../../docs/backend/10-inquiries.md).

## Website revalidation

After every content write the API POSTs the affected cache tags to the website (`REVALIDATE_URL`, normally `http://web:3000/api/revalidate`), signed with HMAC-SHA256 using `REVALIDATE_SECRET` (same value in `apps/web`, ≥ 32 characters). Leave `REVALIDATE_URL` empty to disable; the site then refreshes within a few hours. Details: [`docs/backend/07-content.md`](../../docs/backend/07-content.md).

## Conventions

- Success: `{ "data": ... }` (lists: `{ "data": [...], "meta": {...} }`).
- Error: `{ "error": { "code", "message", "details"?, "requestId" } }`.
- Every response carries `X-Request-Id`; log lines include it.
- Environment variables are validated at startup (`src/config/env.schema.ts`); see `.env.example`.
