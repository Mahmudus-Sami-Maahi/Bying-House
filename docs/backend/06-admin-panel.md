# Phase 6 — Independent Admin Panel

| | |
|---|---|
| Phase | 6 of 16 |
| Date | 2026-11-21 |
| Status | Delivered — awaiting approval. Every screen was exercised in a browser against the real API; the API side still awaits its first PostgreSQL 18 run (CI blocked by the GitHub billing lock). |
| Design followed | [02-architecture.md §4.3, §8, §9](02-architecture.md#43-changes-inside-the-nextjs-app-planned-for-later-phases-listed-here-so-the-impact-is-visible) |

---

## 1. What was built

| Area | Result |
|---|---|
| Route groups | The public site moved to `app/(site)/` (`git mv`, content unchanged). The panel lives in `app/(admin)/` with **its own root layout** (no site header/footer/intro, `robots: noindex`). `app/global-not-found.tsx` serves 404s for URLs outside both groups. Public routes still build exactly as before (static, 1-day revalidate). |
| Typed API client | `lib/api/client.ts`: server-only, typed from `lib/api/schema.d.ts`, which `npm run api:types` generates from `apps/api/openapi.json` (`openapi-typescript`). CI fails when the committed types drift from the API (design D7 / §7.6). Every call forwards the visitor's IP and browser with `X-Internal-Key`, so the API rate-limits and audits per visitor (design §8.2). |
| Sign-in | `/admin/login`: Server Action calls `POST /admin/auth/login`, stores the token in an **HttpOnly, Secure, SameSite=Strict** cookie (`__Host-mmf_admin` on HTTPS; `mmf_admin` on plain http, where browsers refuse the `__Host-` prefix) and returns to the page the visitor wanted (`?next=`, only `/admin/...` targets accepted). Wrong password shows the API's single generic message; 429 shows a "too many attempts" message. |
| Session handling | `requireAdmin()` reads the cookie and asks the API who is signed in (`use cache: private`, so it is not re-checked for every segment of a navigation and never cached on the server). When the API rejects the cookie (idle/absolute expiry, revoked, deactivated), the page hands over to **`/admin/session-expired`**, a route handler that confirms the 401 with the API, deletes the cookie and shows the login page with "Your session has ended". Without that handler the proxy would bounce `/admin/login` straight back to the panel (a redirect loop, found and fixed during testing). |
| `proxy.ts` | Optimistic only: `/admin/*` without a cookie → `/admin/login?next=…`; `/admin/login` with a cookie → the panel. Every page and action still verifies the session with the API. |
| Shell | Sidebar (top bar on phones) with navigation filtered by the admin's permissions, name and role, sign-out. The personalised parts stream in behind Suspense boundaries, as Cache Components require. |
| Dashboard | Account card (role, permissions), admin-user count (Owners), and the list of panel areas that later phases add. |
| My account | Profile, change password (other devices are signed out), signed-in devices with browser/IP/times and "sign out this device". |
| Admin users (`users.manage`) | List with search and paging, roles and their permissions, create (initial password), edit name/role/active, set a new password (also unlocks), delete (soft, after a confirmation). Own role, active state and password cannot be changed from here, and the API's last-Owner rule surfaces as a message. |
| Errors | `(admin)/error.tsx` and `not-found.tsx`; API outages show an in-page notice instead of a crash; form errors from the API (422 field details, 409 conflicts, 403) map onto the right fields. |

### New configuration (web)

| Variable | Default | Notes |
|---|---|---|
| `API_INTERNAL_URL` | `http://localhost:4000` | Docker Compose: `http://api:4000` |
| `INTERNAL_API_KEY` | — (required in production, ≥ 32 chars) | Same value as the API's |
| `ADMIN_COOKIE_NAME` | `__Host-mmf_admin` / `mmf_admin` | Override only if needed |

`npm run build` needs none of them (read at request time), so the web image still builds without the API.

### API changes in this phase

- `DATABASE_POOL_MAX` (optional): caps the API's PostgreSQL connections. Needed to run against the local stand-in (§3); harmless elsewhere.
- New e2e test `test/concurrency.e2e-spec.ts`: six parallel authenticated requests, three rounds, all must succeed, because every panel page calls the API in parallel.

---

## 2. Tests executed (actually run, 2026-11-21, Windows 11, Node 26.8.1)

| Check | Result |
|---|---|
| `apps/web`: `npm run lint` · `npm run typecheck` | ✅ clean |
| `apps/web`: `npm run build` | ✅ 36 pages; public routes unchanged (static); admin routes partially prerendered; proxy active |
| `apps/web`: `npm run api:types` | ✅ deterministic |
| HTTP checks on the built site | ✅ `/`, `/products/denim-jeans`, `/contact`, `/robots.txt`, `/sitemap.xml` → 200; unknown URL → **404** (global 404 page); `/admin/nope` without cookie → 307 to login; security headers present |
| **Browser, against the real API** (dev server + API on the local stand-in) | ✅ `/admin` → login redirect · sign-in → dashboard · wrong password → generic error, email kept · `?next=` honoured after sign-in · users list, search, paging meta · create user (email lower-cased) → user page with notice · edit name + role → "Saved.", badges update · weak reset password → field error · valid reset → success · delete (confirm) → list with notice · my account: profile, devices table, sign out another device · **session revoked server-side → next page load clears the cookie and shows "Your session has ended"** · sign out → login, `/admin` redirects again · phone-width layout |
| `apps/api`: unit tests | ✅ 63 / 63 |
| `apps/api`: e2e (stand-in, `DATABASE_POOL_MAX=1`) | ✅ **66 / 67** incl. the new concurrency test; the 1 failure is the PostgreSQL 18 version check on the 17.5 stand-in, as in Phases 4–5 |
| `apps/api`: lint · typecheck | ✅ clean |
| **Not run:** PostgreSQL 18, Docker images, GitHub Actions | ⏳ blocked by the GitHub billing lock |

---

## 3. Found during testing (and what was done)

1. **Redirect loop on an expired session.** A page with a rejected cookie redirected to `/admin/login`; the proxy saw the cookie and sent it back. Fixed with the `/admin/session-expired` handler (§1). Covered by the browser test.
2. **Random values during prerendering.** Next.js 16 refuses `crypto.randomUUID()` while prerendering (Cache Components). The client no longer generates a request ID; it logs the API's echoed `X-Request-Id` instead.
3. **The local stand-in database breaks under concurrency.** `npx prisma dev` (used because Docker is not installed) runs PGlite, a single-session PostgreSQL. When a transaction on one connection overlaps queries on another, answers get mixed up (`08P01` protocol errors, rows delivered to the wrong query). Verified with raw `pg`, without Prisma or the API, so it is the stand-in, not our code. Mitigation: `DATABASE_POOL_MAX=1` for local runs; the new concurrency e2e test proves the real behaviour in CI on PostgreSQL 18.
4. **E2E tests empty the database they are pointed at.** Running them against the stand-in also removed the manually created admin (recreated with `admin:create`). On a real setup the tests use the separate `metamax_test` database.

---

## 4. Choices and changes from the Phase 2 design (and why)

| Phase 2 said | Phase 6 did | Reason |
|---|---|---|
| `openapi-typescript` + small typed fetch wrapper | Same; no `openapi-fetch` | One fewer dependency; the wrapper is 150 lines and adds the forwarded headers and error mapping. |
| Session check per page | `use cache: private` for `requireAdmin()` (stale 60 s, browser only) | Follows the Next.js 16 "authentication with Cache Components" guide; the API still checks every request, and a 401 anywhere ends the session immediately. |
| `__Host-` cookie | `__Host-` on HTTPS, plain name on `http://localhost` | Browsers reject `__Host-` cookies without Secure; production is HTTPS. |
| Next.js sends `X-Request-Id` | Dropped; the API's ID is logged | See §3.2. |
| — | `experimental.globalNotFound` | The only way to have one 404 document with two root layouts; it is the documented Next.js approach. |
| — | `DATABASE_POOL_MAX` | See §3.3. |
| User management "screens" | List, create, edit, reset password, delete, roles | Scope as in the design's §7.3 endpoint list. |

---

## 5. Files

**Created (web)**

```
apps/web/proxy.ts
apps/web/lib/env.ts
apps/web/lib/api/{client.ts,schema.d.ts}
apps/web/lib/admin/{session,actions,form-state,types}.ts
apps/web/components/admin/{ui,submit-button,sidebar-nav,login-form,change-password-form,user-form,user-danger-forms,forbidden}.tsx
apps/web/app/global-not-found.tsx
apps/web/app/(admin)/{layout,error,not-found}.tsx
apps/web/app/(admin)/admin/login/page.tsx
apps/web/app/(admin)/admin/session-expired/route.ts
apps/web/app/(admin)/admin/(panel)/{layout,page}.tsx
apps/web/app/(admin)/admin/(panel)/profile/page.tsx
apps/web/app/(admin)/admin/(panel)/users/{page.tsx,new/page.tsx,[id]/page.tsx}
apps/web/.env.example
.claude/launch.json            (dev server definition for the desktop app's preview)
docs/backend/06-admin-panel.md
```

**Moved:** every public route file from `apps/web/app/` to `apps/web/app/(site)/` (unchanged apart from one stylesheet import path).

**Modified**

| File | Change |
|---|---|
| `apps/web/next.config.ts` | `experimental.globalNotFound` |
| `apps/web/eslint.config.mjs` | `_`-prefixed unused arguments allowed (Server Action signatures) |
| `apps/web/package.json`, lockfile | `openapi-typescript` 7.13.0 (dev); `api:types`, `typecheck` scripts |
| `apps/web/README.md` | Admin panel section |
| `.github/workflows/web.yml` | API-type drift check; runs when `apps/api/openapi.json` changes |
| `apps/api/src/config/env.schema.ts`, `prisma.service.ts`, `database/db-client.ts`, `.env.example`, `README.md` | `DATABASE_POOL_MAX` |
| `apps/api/test/concurrency.e2e-spec.ts` | New |
| `docs/backend/PROGRESS.md`, `02-architecture.md` | Status and amendments |

**Database changes:** none. **API changes:** none to endpoints.

---

## 6. Known limitations

- The delete confirmation uses the browser's built-in dialog; a styled dialog can come with the design pass in Phase 8.
- No "remember me" and no two-factor authentication (not in the design).
- `requireAdmin()` may show a stale name/role for up to 60 s after a role change on client-side navigations; data calls are never stale.
- Admin screens are built with the site's design tokens but without the public site's animations, on purpose (speed, clarity).

## 7. Actions for you

1. **Approve Phase 6.**
2. Add `INTERNAL_API_KEY` (same value as the API) and `API_INTERNAL_URL` to the web app's production environment when Phase 14 sets up the server.
3. Still outstanding: the GitHub billing lock (CI), Docker Desktop (PostgreSQL 18 locally), and the two stray files `D:\tmp_err.txt` and `D:\api-smoke.log`.

## 8. Recommended next phase

**Phase 7 — Dynamic content management:** settings, navigation, collections and catalog APIs (`/admin/*` CRUD with ordering, `/public/*` reads), admin screens for them, the web app's cached loaders replacing `lib/*.ts`, and the revalidation webhook.
