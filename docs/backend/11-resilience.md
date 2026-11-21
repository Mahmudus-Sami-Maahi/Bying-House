# Phase 11 — Error Handling & Change Resilience

| | |
|---|---|
| Phase | 11 of 16 |
| Date | 2026-11-22 |
| Status | Delivered — awaiting approval. Failure scenarios were exercised on a production build: API down with a warm cache, API down after a restart, nothing to fall back on, and one failing section. The API side still awaits its first PostgreSQL 18 run (CI blocked by the GitHub billing lock). |
| Design followed | [02-architecture.md §12](02-architecture.md#12-error-handling-architecture), Phase 1 audit §9.3 |

---

## 1. What was built

The goal: when something breaks (the API, the database, one piece of content), visitors still get a usable website, and nothing breaks more than it has to.

### Website (`apps/web`)

| Area | Result |
|---|---|
| Per-section error boundaries | Every CMS section, and each piece of the site chrome (header, footer, WhatsApp button, organisation data), sits in its own boundary (`components/section-boundary.tsx`, built on Next.js `catchError`). If one fails, only that part is left out:<br>• the header falls back to the logo with a "Contact us" button;<br>• the footer falls back to the company name with a contact link.<br>The server logs the full error; browsers only get a digest to match it. |
| `app/global-error.tsx` | The last line of defence for errors that escape every boundary, including errors in a root layout. It carries its own document and styles and depends on no API data. It offers "Try again", a plain link home, and the error reference. |
| Last good copy when the API is down | Every successful public read is remembered, in memory and on disk (`lib/api/last-good.ts`, `API_SNAPSHOT_DIR`, default `.data/api-snapshots`, git-ignored). If the API later fails (unreachable or 5xx), the loaders serve that copy, marked stale and cached for about a minute only, so fresh content returns quickly once the API is back. "Not found" answers are never replaced. Only public content is stored: no personal data, nothing from the admin. |
| Network failures | `publicGet` turns "API unreachable" into a 503 `ApiError` instead of a raw exception, so every caller handles it the same way. |
| Phase 1 empty-data cases | • **Testimonials carousel and hero slideshow:** guard themselves against empty or shrinking lists, and stop rotating with fewer than two items.<br>• **Previous/next and related categories:** were already correct (no self-links, no duplicates).<br>• **Featured category grid:** uses wide tiles only when they complete the last row, so any number of categories looks tidy.<br>• **List keys:** stay unique even when two items share a title.<br>• **A missing image:** leaves an empty frame instead of a broken request. |

### API (`apps/api`)

| Area | Result |
|---|---|
| Database outages | With the `pg` driver adapter, a lost database surfaces as Prisma `P1001` (`DatabaseNotReachable`), which used to become a **500**. Connection codes (`P1001`, `P1002`, `P1008`, `P1017`, `P2024`) and driver kinds (`DatabaseNotReachable`, `ConnectionClosed`, `SocketTimeout`, `TooManyConnections`, `DatabaseDoesNotExist`) now map to **503 `SERVICE_UNAVAILABLE`** with `Retry-After: 30`. No internals appear in the response. This also lets the website fall back to its last good copies. |

---

## 2. Tests executed (actually run, 2026-11-22, Windows 11, Node 26.8.1)

**Failure scenarios** (production build of the website, `next start`):

| Scenario | Result |
|---|---|
| A. API up | ✅ All pages 200; 26 last-good copies written. |
| B. API stopped, warm cache | ✅ `/`, `/about`, `/services`, `/products/denim-jeans` and `/contact` all render every section with the full header. |
| C. API stopped, website **restarted** (empty cache) | ✅ The same pages render fully from the last good copies; 18 fallback reads logged.<br>✅ `/privacy` (a draft, so never copied) shows the friendly "Something went wrong" page with "Try again", inside the normal header and footer. |
| D. API stopped, website restarted, **no copies at all** | ✅ `/about` shows the fallback header (logo + Contact us), the friendly error page and the fallback footer. No crash; the global error page was not needed. |
| E. One section throws (temporary test change, reverted) | ✅ On `/sustainability` only the failing section is empty. The hero, pillars, fabrics and inquiry banner render, and the browser console names the section that was left out. |

**Checks:**

| Check | Result |
|---|---|
| `apps/web`: `npm run lint` · `npm run typecheck` · `npm run build` (API stopped) | ✅ clean; 49 pages |
| `apps/api`: unit tests | ✅ 93 / 93 (3 new: lost-connection codes and kinds → 503 with `Retry-After`, no internals) |
| `apps/api`: e2e (stand-in, `DATABASE_POOL_MAX=1`) | ✅ **105 / 106**, including the new check that a content request answers 503 with `Retry-After` while the database is unreachable. The 1 failure is the PostgreSQL 18 version check on the 17.5 stand-in, as in Phases 4–10. |
| `apps/api`: lint · typecheck · `openapi:export` (unchanged) | ✅ |
| **Not run:** PostgreSQL 18, Docker, GitHub Actions | ⏳ |

---

## 3. Found during testing (and what was done)

1. **A down database gave 500 instead of 503** (§1, API). Fixed, with unit and e2e tests.
2. **Nested link in the header fallback:** the logo component already links home. The extra link was removed.
3. **Restarting `next start` on Windows** left the old server running (only the shell was stopped). This was a test-environment matter; servers were stopped by process afterwards.

---

## 4. Choices and changes from the Phase 2 design (and why)

| Phase 2 said | Phase 11 did | Reason |
|---|---|---|
| "sections render empty states instead of crashing" | Per-section boundaries leave a failed section out entirely; the header and footer get simple fallbacks | An empty placeholder in the middle of a page looks broken. Visitors see the rest of the page; the error is logged. |
| Typed API client returns `{ data } \| { error }` | Admin calls already do; public cached reads throw, and are now backed by last good copies | A throw inside a cache scope is never cached (a good thing). The fallback copy covers the outage. |
| — | Last good copies on disk (`API_SNAPSHOT_DIR`) | Covers the worst moment: a restart while the API is down. |
| — | 503 + `Retry-After` for database outages | Distinguishes a temporary outage from a bug, for monitoring and for the website's fallback. |

---

## 5. Files

**Created:**

```
apps/web/app/global-error.tsx
apps/web/components/section-boundary.tsx
apps/web/lib/api/last-good.ts
docs/backend/11-resilience.md
```

**Modified:**

| File | Change |
|---|---|
| `apps/web/lib/api/client.ts` | `publicGetResilient()`; network failures → 503 `ApiError` |
| `apps/web/lib/content/loaders.ts` | Every cached loader uses the resilient read and sets its lifetime by outcome |
| `apps/web/components/page-sections/page-view.tsx` | A boundary around every section |
| `apps/web/app/(site)/layout.tsx` | Boundaries and fallbacks for header, footer, WhatsApp, organisation data |
| `apps/web/components/motion/{testimonials,hero-slideshow,parallax-image}.tsx` | Empty and missing-data guards |
| `apps/web/components/page-sections/collection-sections.tsx`, `components/sections/blocks.tsx`, `app/(site)/products/[slug]/page.tsx` | Featured grid rule; unique list keys |
| `apps/web/.env.example` | `API_SNAPSHOT_DIR` |
| `apps/api/src/common/filters/all-exceptions.filter.ts` (+ spec), `test/foundation.e2e-spec.ts` | Database outages → 503 with `Retry-After` |
| `docs/backend/PROGRESS.md`, `02-architecture.md` | Docs |

**Database changes:** none.

---

## 6. Known limitations

- **Fallback copies are per page view:** a page seen for the first time during an outage, with no copy yet, still shows the friendly error page.
- **The admin panel has no fallback copies,** by design. During an outage it shows its in-page "service unavailable" notices, and saving waits until the API is back.
- **Inquiries cannot be submitted while the API is down.** The form says so and points to e-mail and WhatsApp. Queuing them in the website would duplicate the API's job.
- **Error monitoring** (alerts when errors occur) is part of Phase 14 (monitoring) and stays self-hosted, per the project rules.

## 7. Actions for you

1. **Approve Phase 11.**
2. Still open: the Phase 10 decisions (who receives inquiry notifications, the sending mailbox, inquiry retention), the privacy policy wording, the off-server backup destination, the GitHub billing lock, and the stray files `D:\tmp_err.txt` and `D:\api-smoke.log`.

## 8. Recommended next phase

**Phase 12 — Security audit:**
- Content Security Policy for the website;
- dependency audit;
- review of headers, sessions and permissions;
- abuse tests for uploads, the inquiry form and sign-in;
- review of what reaches logs.
