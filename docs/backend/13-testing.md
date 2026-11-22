# Phase 13 — Testing & QA

| | |
|---|---|
| Phase | 13 of 16 |
| Date | 2026-11-23 |
| Status | Delivered — awaiting approval. 123 new tests (API end-to-end +38, API unit +1, website unit 60, browser 24); 3 bugs found and fixed. All suites pass, except the known PostgreSQL 18 version check on the local 17.5 stand-in. |
| Design followed | [02-architecture.md §16](02-architecture.md#16-testing-strategy-summary-detailed-in-phase-13), [02b-cicd-design.md](02b-cicd-design.md), Phase 12 carry-forward items |

---

## 1. Starting point

| Level | Before this phase |
|---|---|
| API unit tests (Vitest) | 144 tests, 22 files |
| API end-to-end (Vitest + supertest + real PostgreSQL) | 106 tests, 10 files. About 82 of the 150 API operations were called directly; nine of the ten shared content lists, site blocks, settings, the image page, "Delete anyway" and the three Phase 12 regressions (publish rule, partial saves, change-password limit) had no end-to-end test. |
| Website unit tests | None (no test runner installed). |
| Browser tests | None. |
| Contract checks | CI already fails when `openapi.json` or the website's generated API types drift. |

## 2. What was added

### API (`apps/api`)

| File | Tests | What they prove |
|---|---|---|
| `test/collections.e2e-spec.ts` | 25 | **Every** shared list (services, testimonials, stats, certifications, markets, process and quality steps, capabilities, sustainability pillars, values, team), built from its definition: create as a draft at the end of its list (or group), read, publish, edit one field without resetting the others, reorder, delete; bad bodies and ids answer 422/404; Sales is kept out; duplicates are reported on the right field. |
| `test/regressions.e2e-spec.ts` | 5 | Phase 12 fixes end-to-end: without `content.publish`, an admin can create drafts and save but cannot publish, unpublish or archive by **any** route (collections, categories, styles, pages); a PATCH changes only the fields sent (categories, styles, stats); an empty PATCH is refused; change-password answers 429 with `Retry-After` after 5 wrong current passwords, even for the right one, per admin. |
| `test/site-blocks.e2e-spec.ts` | 5 | Header, footer, intro and theme blocks: list and fields, saving with defaults filled in, audit entry, the public `/site` answer; unsafe links (`/.//…`, `javascript:`, plain `http:` social links), unknown images and wrong types refused with the field named; theme colours that cannot be read are refused; only `settings.manage` may edit blocks and settings. |
| `test/media.e2e-spec.ts` (+3) | 3 | The image page (`GET /media/{id}`); **"Delete anyway"**: an Editor is refused (403) when the image is used in a site block and nothing changes; the Owner's delete empties the sharing image, hides the page section that needs it (and the public page leaves it out), takes it out of the gallery (the rest keeps its order), empties the intro logo, writes one audit entry and soft-deletes the image; a style photo is refused (409) and an already deleted image answers 404. |
| `test/utils/admin-client.ts` | — | Small helper for signing the test admins in and calling the admin/public API. |
| `src/modules/audit/audit.service.spec.ts` (+1) | 1 | The audit log stores Decimal and Date values as plain JSON (regression test for the bug below). |

### Website (`apps/web`)

Vitest added (`npm test`); no other new runtime or build dependency.

| File | Tests | What they prove |
|---|---|---|
| `lib/api/client.test.ts` | 11 | URL building (path parameters encoded, empty query values dropped); `{ data }` and paging unwrapped, 204 handled; the session token, JSON body, internal key, visitor IP (X-Real-IP first, else the **last** X-Forwarded-For entry, never a non-IP) and browser are forwarded; API errors keep code, field errors and request ID; an unreachable API or an HTML error page becomes an error, never an exception; an expired session is sent to the sign-in flow unless the caller handles 401; public reads send no visitor data, are never cached when they fail, and fall back to the last good copy (per path and parameters) only on outages, never on a 404. |
| `lib/content/site-blocks.test.ts` | 7 | The header, footer, intro and theme readers: original wording when data is missing, wrong types ignored, social links filtered, uploaded logo rules, theme CSS contains only valid, changed hex colours. |
| `lib/admin/forms.test.ts` | 20 | API errors mapped to form messages (server errors never show the API's text); form fields converted by kind; passwords not trimmed; `safeNextPath` keeps `/admin…` targets, refuses 11 hostile variants (other sites, `//`, backslashes, `/administrator`, the login page) and opens the first Site blocks section for the bare address. |
| `lib/content/helpers.test.ts` | 8 | Section data readers never throw on wrong types; deleted images are skipped; `{company}`, `{categoryCount…}` and `{mdName}` placeholders; image URLs; image-motion levels. |
| `test/contract.test.ts` | 14 | Website ↔ API contract for what is plain text on one side: the admin editor of each of the 11 lists edits exactly the API's fields; every API list has an editor; every section type the API accepts has a component on the website (none is skipped); every icon key in the imported content exists. |

### Browser tests (`apps/web/e2e`, Playwright)

`@playwright/test` added (`npm run test:e2e`). They run against a running stack (see §5) and use a separate Owner account given in `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`.

| File | Tests | What they prove |
|---|---|---|
| `public.spec.ts` | 14 desktop + 1 phone | All ten main pages answer 200 with their heading, menu, footer and title; a category page; real 404s for unknown pages and categories; security headers (CSP, nosniff, referrer policy, no `X-Powered-By`); the phone menu opens, lists the pages and closes with Escape. |
| `inquiry.spec.ts` | 2 desktop + 1 phone | An incomplete inquiry is refused with the fields marked; a complete quotation request is stored and the visitor is thanked by name. |
| `admin.spec.ts` | 6 | Signed out, the panel sends visitors to sign-in and back to the page they asked for; a wrong password gets the generic answer; sign-in and sign-out; Site blocks has one page per section, kept in the address; **an edit reaches the website**: the header button text changed in the admin appears on the public site (admin → API → revalidation webhook → Next.js), then is put back; an image in use shows "Delete anyway" at the top of its page. |

Every browser test also fails when the page logs an error or throws, so a section that silently fails to render ("… could not be shown and was left out") no longer passes unnoticed.

### CI

| Workflow | Change |
|---|---|
| `web.yml` | New step: unit tests. |
| `e2e.yml` (new) | PostgreSQL 18 → API build, migrations, reference data, imported content and a test Owner → API started → website built and started (`next start`) → Chromium installed → browser tests. Logs and the Playwright report are kept when a run fails. Test-only values only; nothing is published. |

## 3. Bugs found and fixed

| # | Sev. | Finding | Fix |
|---|---|---|---|
| T1 | M | **Stats could not be created or deleted, and changing a stat's number failed** (500). The audit log copied the stat's `value` — a Prisma `Decimal` — field by field, including its own `constructor` function, which Prisma refuses in a JSON column. The existing tests only reordered stats and moved them between groups, which never touches `value` in the audit entry. Found by the new per-collection tests. | `AuditService` stores values that have their own JSON form (Decimal, Date) as that form (`"98.5"`, an ISO date). Unit test added; it fails without the fix. |
| T2 | M | **Signing in with "return to Site blocks" showed an empty page.** The bare `/admin/site-blocks` address (it has no page of its own since the Site blocks redesign) was redirected in `next.config.ts`, but a Server Action's redirect (sign-in) does not go through those rules. The sidebar link also pointed at the bare address, so its prefetch asked for a page that does not exist (a 404 in the browser console on every admin page). Found by the browser tests. | The sidebar opens `/admin/site-blocks/header` directly and stays highlighted on every section. One rule, `openSiteBlocksSection()`, is used by the `/admin` proxy (every request, including the client router's) and by `safeNextPath()` (the sign-in redirect); the `next.config.ts` redirect is removed. Unit test added. |
| T3 | L | The Site blocks section pages logged "Blocking Route" in development: their tab title was built from the address in `generateMetadata()`, which stops Next.js from prefetching the page. Reported by you during this phase. | A fixed title, "Site blocks" (the section's name is in the page heading and the section menu). Listing the four sections in `generateStaticParams()` and a `connection()` marker were both tried first and did not remove the warning. Checked in the dev server log: no new warnings after the admin browser tests loaded the pages again. |

## 4. Tests executed

Run on 2026-11-22/23, Windows 11, Node 26.8.1, Chrome (installed) for the browser tests. The API end-to-end suite and the browser tests ran on the local `prisma dev` database (PostgreSQL 17.5), after copying its data folder; the copy was put back afterwards byte for byte (1162 files, 113,314,536 bytes) and the API restarted on it.

| Check | Result |
|---|---|
| `apps/api` unit tests | ✅ **145 / 145** (22 files) |
| `apps/api` end-to-end | ✅ **143 / 144** (12 files, 333 s). The 1 failure is the PostgreSQL **18** version check on the 17.5 stand-in, as in Phases 4–12. The first run of the new tests found T1 and three mistakes in my own tests (wrong field names, a field too short for the edit text); all fixed and rerun. |
| `apps/api` lint · typecheck · build | ✅ |
| `apps/web` unit tests | ✅ **60 / 60** (5 files) |
| `apps/web` browser tests | ✅ **23 passed, 1 skipped** (24 tests: 21 desktop, 3 phone). The skip is the phone-menu test in the desktop project, which skips itself when the menu is always visible; it runs and passes in the phone project. The first run found T2. |
| `apps/web` lint · typecheck | ✅ |
| `npm audit --omit=dev` (web, after adding Vitest and Playwright) | ✅ 0 vulnerabilities |
| **Not run:** PostgreSQL 18, `next build` + `next start` for the browser tests (they ran against `next dev`), the new `e2e.yml` and every other GitHub Actions workflow | ⏳ GitHub Actions is still blocked by the account billing lock (Phase 5) |

## 5. How to run the tests

| What | Command (in the app folder) | Needs |
|---|---|---|
| API unit | `npm test` | nothing |
| API end-to-end | `npm run test:e2e` | a PostgreSQL database whose name ends in `_test` (**it is emptied**); see `.env.test` |
| Website unit | `npm test` | nothing |
| Browser | `npm run test:e2e` | website and API running on a seeded **test** database, plus `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` for an Owner. `PW_CHANNEL=chrome` uses an installed Chrome instead of downloading Chromium (`npx playwright install chromium`). |

To fill a test database for the browser tests: `npm run db:migrate:deploy`, `db:seed`, `db:import-content`, `db:import-sections`, then `admin:create` (in `apps/api`). The browser tests change content and change it back; never point them at the production site.

## 6. Known limitations

- **CI has still never run.** `e2e.yml` is written and its action versions are pinned to verified commits, but GitHub Actions is locked by the account's billing issue. Until it runs, the browser tests have only run against `next dev` on Windows; the first CI run will be the first against a production build on Linux and PostgreSQL 18.
- **The browser tests change content** (the header button text) and change it back in a `finally` block; a run killed half-way can leave the test text in place. They must only run against a test database.
- **Not covered by browser tests:** image upload (covered by API tests), drag-and-drop reordering, the theme preview, the inquiry inbox and CSV export, user management screens. These are thin screens over API endpoints that are tested end-to-end; worth adding as the admin grows.
- **No coverage threshold.** `npm run test:cov` (API) reports coverage, but CI does not enforce a minimum; a number would be arbitrary at this stage.
- **Load testing** is not part of this phase; Phase 15 checks the server under the real Docker stack.

## 7. Recommended next phase

**Phase 14 — Hostinger VPS infrastructure** (Docker Compose, Nginx, TLS, backups, monitoring, and the Phase 11–12 carry-forward items). Starts only on "Start Phase 14".

## 8. Files

| File | Change |
|---|---|
| `apps/api/test/collections.e2e-spec.ts`, `regressions.e2e-spec.ts`, `site-blocks.e2e-spec.ts`, `utils/admin-client.ts` | New end-to-end tests |
| `apps/api/test/media.e2e-spec.ts` | Image page and "Delete anyway" tests |
| `apps/api/src/modules/audit/audit.service.ts` (+ spec) | T1 |
| `apps/web/vitest.config.mts`, `test/server-only.ts`, `lib/**/*.test.ts`, `test/contract.test.ts` | Website unit tests |
| `apps/web/playwright.config.ts`, `e2e/*.ts` | Browser tests |
| `apps/web/package.json`, `package-lock.json` | Vitest 4.1.12 and @playwright/test 1.60.0 (dev only); `test`, `test:watch`, `test:e2e` scripts |
| `apps/web/proxy.ts`, `lib/admin/site-block-sections.ts`, `lib/admin/session.ts`, `components/admin/sidebar-nav.tsx`, `app/(admin)/admin/(panel)/layout.tsx`, `next.config.ts` | T2 |
| `apps/web/app/(admin)/admin/(panel)/site-blocks/[block]/page.tsx` | T3 |
| `.github/workflows/e2e.yml` (new), `web.yml` | CI |
