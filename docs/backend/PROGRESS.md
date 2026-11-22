# Backend Programme — Progress Log

One phase at a time. Each phase starts only after explicit approval.

| # | Phase | Status | Deliverable |
|---|---|---|---|
| 1 | Frontend audit & backend requirements | ✅ Approved 2026-11-17 | [01-frontend-audit.md](01-frontend-audit.md) |
| 2 | Backend architecture & technical design | ✅ Approved 2026-11-17 (recommended options) | [02-architecture.md](02-architecture.md), [02b-cicd-design.md](02b-cicd-design.md) |
| 3 | Production-grade backend foundation | ✅ Approved 2026-11-18 | [03-foundation.md](03-foundation.md) |
| 4 | Database architecture & implementation | ✅ Approved 2026-11-18 | [04-database.md](04-database.md) |
| 5 | Authentication & authorization | ✅ Approved 2026-11-21 | [05-auth.md](05-auth.md) |
| 6 | Independent admin panel | ✅ Approved 2026-11-22 | [06-admin-panel.md](06-admin-panel.md) |
| 7 | Dynamic content management | ✅ Approved 2026-11-22 | [07-content.md](07-content.md) |
| 8 | Design flexibility & modular content | ✅ Approved 2026-11-22 | [08-sections.md](08-sections.md) |
| 9 | Media & file management | ✅ Approved 2026-11-22 | [09-media.md](09-media.md) |
| 10 | API development & frontend integration | ✅ Approved 2026-11-22 | [10-inquiries.md](10-inquiries.md) |
| 11 | Error handling & change resilience | ✅ Approved 2026-11-22 | [11-resilience.md](11-resilience.md) |
| 12 | Security audit | ✅ Approved 2026-11-22; 27 findings fixed (3 high, 11 medium, 13 low); abuse tests and full suites run | [12-security.md](12-security.md) |
| 13 | Testing & QA | ✅ Delivered 2026-11-23 — awaiting approval; 123 new tests (API, website, browser), 3 bugs fixed; e2e workflow added | [13-testing.md](13-testing.md) |
| 14 | Hostinger VPS infrastructure | ⏳ Not started | — |
| 15 | Production build & deployment | ⏳ Not started | — |
| 16 | Documentation & handover | ⏳ Not started | — |

## Approved technology stack (mandated 2026-11-17)

Next.js (public site + admin UI) · **NestJS** (independent backend API) · PostgreSQL · Prisma · Docker + Docker Compose · Nginx · Hostinger VPS (Ubuntu 24.04 LTS).
Routing: site `example.com`, admin `example.com/admin`, API `api.example.com`, API docs `api.example.com/api/docs`.
CI/CD (mandated 2026-11-17): GitHub (`Mahmudus-Sami-Maahi/Bying-House`, branch `main`) → GitHub Actions → GHCR → Hostinger KVM 4 VPS; images never built on the VPS.
This supersedes the "backend inside Next.js" suggestion in [01-frontend-audit.md §13.2](01-frontend-audit.md#132-preliminary-recommendation-for-phase-2-not-yet-a-decision). No technology changes without approval.

## Decisions taken (Phase 2 approval, 2026-11-17, recommended options)

- Repo restructured into `apps/web` + `apps/api` ✅ done in Phase 3.
- Next.js upgraded to 16.4.6 ✅ done in Phase 3.
- API docs protected in production (off by default; Nginx protection in Phase 14).
- CI/CD: no manual approval gate for now; runtime secrets on the VPS only; a few seconds of downtime per deploy with a maintenance page.
- Phase 1 questions use the defaults in [02-architecture.md §19](02-architecture.md#19-assumptions-made-for-unanswered-questions) until changed.

## Pending decisions

- Who receives inquiry notifications (`INQUIRY_NOTIFY_TO`; default: primary e-mail in Site settings) and the sending mailbox (Phase 14).
- Retention period for inquiries (personal data), for the privacy policy and an automatic clean-up.

- Off-server backup destination (needed by Phase 14).
- Phase 12: show staff e-mail addresses on the public team section, or a shared address / contact form instead?
- Phase 12: CAPTCHA on the inquiry form (third-party, e.g. Turnstile): only if spam appears; needs owner approval.
- ~~Soft-404 handling for unknown slugs~~ ✅ decided in Phase 10: real 404s via the proxy.

## Carry-forward items

From Phase 13:
- First CI run (when the billing lock is lifted): `e2e.yml` runs the browser tests against `next build` + `next start` and PostgreSQL 18 for the first time; expect to tune timings there.
- Browser tests need an Owner account on the test database (`E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`); never run them against production.


From Phase 12:
- Phase 14 Nginx: `proxy_set_header X-Real-IP $remote_addr;` and `X-Forwarded-For $proxy_add_x_forwarded_for;` (the website's client-IP rule depends on them).
- Phase 14: never publish ports 3000/4000 on the host; 12 MB body limit only on `/admin/media/upload` (1 MB elsewhere); restrict `/api/revalidate`, `/api/health/*` and `/api/docs` to the Docker network or protect them.
- Phase 14: `/media/*` responses: `nosniff` plus `Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox`.
- Phase 14: set `REVALIDATE_SECRET` whenever `REVALIDATE_URL` is set (the API now refuses to start otherwise); production refuses placeholder secrets.
- ~~Phase 13: add e2e regression tests for the publish rule, PATCH without resets and the change-password limit~~ ✅ `test/regressions.e2e-spec.ts` (Phase 13).

From Phase 11:
- Phase 14: mount a volume for the website's `API_SNAPSHOT_DIR` (last good copies survive container restarts); alert on API 503s and on "[api] API unavailable; serving the last good copy" log lines (self-hosted monitoring).

From Phase 10:
- Phase 14: schedule `npm run maintenance` daily (replaces a separate `media:purge` schedule); set `MAIL_TRANSPORT=smtp`, `SMTP_*`, `MAIL_FROM`, `INQUIRY_NOTIFY_TO`, `SITE_URL` on the API.
- Phase 15: send a real test inquiry after deployment and confirm both e-mails arrive (and land outside spam: SPF/DKIM for the sending domain).
- ~~Phase 11: error boundaries, global-error, empty-data cases, stale content during outages~~ ✅ Phase 11.

From Phase 9:
- Phase 14: Nginx serves `/media/*` read-only from the `media` volume (immutable caching, `nosniff`), with a 12 MB body limit on `/admin/media/upload`; the API mounts the volume read-write at `MEDIA_ROOT=/data/media`; the Docker image must install sharp's Linux (musl) build.
- Phase 14/15: schedule `npm run media:purge` daily; optionally run `npm run media:copy-external` once after the first deployment (56 images were still external locally).
- Phase 12: upload throttling and fuzzing; SVG logo upload only with a sanitiser.

From Phase 8:
- Privacy policy wording from MetaMax; then publish the draft `/privacy` page (the contact form links to it automatically).
- Existing databases: run `npm run db:import-sections` once (Phase 15 deploy script can run it every time; it only fills pages without sections).
- ~~Phase 9: image upload for the pickers~~ ✅ done in Phase 9 (Media library; pickers link to it). Pickers still list the 100 newest images.
- Phase 10: soft-404 decision also covers draft pages.

From Phase 7:
- Phase 14: set the same `REVALIDATE_SECRET` on API and web, and `REVALIDATE_URL=http://web:3000/api/revalidate` on the API.
- ~~Phase 8: page metadata from the CMS, remaining page copy into sections, styled confirm dialog~~ ✅ done in Phase 8.
- ~~Phase 9: image upload for the content and catalog pickers~~ ✅ done in Phase 9.
- ~~Phase 11: stale-on-error~~ ✅ last good copies (Phase 11).
- After running e2e against the local stand-in, recreate the local admin with `npm run admin:create`.

From Phase 6:
- Run the API and e2e tests with `DATABASE_POOL_MAX=1` when using the `npx prisma dev` stand-in (single-session PGlite); not needed on real PostgreSQL.
- ~~Phase 8: styled confirm dialog on "Delete user"~~ ✅ done in Phase 8.
- Phase 14: web runtime needs `API_INTERNAL_URL` and `INTERNAL_API_KEY`.

From Phase 5:
- GitHub Actions is blocked by an account billing lock ("account is locked due to a billing issue"); the repo was made public on 2026-11-18 but that does not lift the lock. CI has never run.
- Phase 6: Next.js must send `X-Internal-Key`, `X-Client-Ip`, `X-Client-User-Agent` on admin calls, and keep the token in a `__Host-` HttpOnly cookie.
- ~~Phase 10: scheduled clean-up of expired sessions~~ ✅ `npm run maintenance` (Phase 10).

From Phase 4:
- Run the e2e suite on PostgreSQL 18 (CI on next push, or locally after Docker Desktop; expected 40/40).
- ~~Phase 7: reorder endpoints must update positions in two passes~~ ✅ done in Phase 7.
- ~~Phase 8: import page-section content~~ ✅ done in Phase 8 (`db:import-sections`).
- ~~Phases 5/9/10: retention jobs~~ ✅ `npm run maintenance` (Phase 10).

From Phase 3:
- Run `test/database.e2e-spec.ts` once Docker Desktop is installed (expected 21/21 e2e).
- First push must run CI: Docker image builds and DB tests have not run yet.
- Configure branch protection, secret scanning and the `NEXT_PUBLIC_SITE_URL` variable on GitHub.
- ~~`SiteHeader` must move inside a Suspense boundary~~ ✅ done in Phase 7.

From Phase 1:

- ~~Inquiries are not stored or sent anywhere~~ ✅ Phase 10.
- ~~Components that will crash on empty data~~ ✅ guarded (Phases 7 and 11).
- ~~Hard-coded counts in headings~~ ✅ follow the data since Phase 7.
- ~~`app/global-error.tsx` missing~~ ✅ Phase 11.
