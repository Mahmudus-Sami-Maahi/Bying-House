# Phase 5 — Authentication & Authorization

| | |
|---|---|
| Phase | 5 of 16 |
| Date | 2026-11-18 |
| Status | Delivered — awaiting approval. Verified on the local PostgreSQL 17.5 stand-in; the PostgreSQL 18 run waits for CI (GitHub account billing lock) or Docker Desktop. |
| Design followed | [02-architecture.md §8–9](02-architecture.md#8-authentication-architecture) |

---

## 1. What was built

| Area | Result |
|---|---|
| Sign-in | `POST /api/v1/admin/auth/login`: email + password → opaque session token. **One** error answer (`401 INVALID_CREDENTIALS`) for every failure: unknown email, wrong password, locked, inactive or deleted account. Unknown accounts still run a real Argon2 check, so timing does not reveal which emails exist. |
| Passwords | **Argon2id** (`@node-rs/argon2`, prebuilt binaries) with the OWASP minimum parameters (19 MiB, t=2, p=1). Hashes made with older parameters are upgraded at the next sign-in. Policy (NIST style): 12–128 characters counted as real characters, not a common password or simple pattern, does not contain the email name. No composition rules, no forced rotation. |
| Sessions | 256-bit random token, sent as `Authorization: Bearer`. The database stores only **HMAC-SHA256(SESSION_PEPPER, token)**. Idle timeout 2 h (`last_seen_at` written at most every 5 min), absolute limit 12 h, both configurable. Logout, "my sessions" list, sign out one device. Ended sessions older than 30 days are deleted at each sign-in. |
| Lockout | 5 wrong passwords in a row lock the account for 15 minutes (atomic counter, so parallel attempts cannot slip through). Recorded in the audit log. |
| Rate limit | `@nestjs/throttler`: 10 sign-in attempts per client IP per 15 minutes (configurable) → `429 RATE_LIMITED` + `Retry-After`. Counted per **visitor**, not per Next.js server (next row). |
| Client IP | Next.js may forward the visitor's IP (`X-Client-Ip`) and browser (`X-Client-User-Agent`), and these are trusted **only** together with the correct `X-Internal-Key` (constant-time compare). Anyone else sending the header is ignored, so it cannot be used to dodge the rate limit (tested). |
| Access control | One global `AccessGuard`. Every route must declare `@Public()`, `@Authenticated()` (any signed-in admin) or `@RequirePermissions(...)`. **A route with no declaration is denied (403), even for an Owner** (tested). Permissions are read from the role on every request, so a role change applies to open sessions immediately. The API reads no cookies (no CSRF surface). |
| Admin users | `users.manage` endpoints: list/search/page, create, get, update (name/role/active), soft delete, reset another admin's password (also unlocks and signs them out), list roles. Enforced in the service: nobody changes their own role, active state or password through these endpoints, and **at least one active Owner always remains** (row locks make two simultaneous demotions safe). Deactivating or deleting someone signs them out everywhere. |
| First admin | `npm run admin:create -- --email … --name … [--role OWNER]`. The password is asked for twice, hidden, or piped on stdin. It is never accepted as an argument (shell history). Validated against the policy. |
| Audit | `AuditService` writes every sign-in, failed sign-in (known accounts), lockout, logout, password change and admin-user change, with actor, IP and request ID taken from the request automatically. Password/token/hash fields are stripped even if passed by mistake. Request log lines now include `adminId`. |
| API docs | All 12 new routes are in `openapi.json` with typed request **and** response schemas (Zod → OpenAPI), the `session` Bearer scheme and error codes. |

### Endpoints

| Method & path | Access |
|---|---|
| `POST /admin/auth/login` | Public, rate-limited |
| `POST /admin/auth/logout` · `GET /admin/auth/me` · `POST /admin/auth/change-password` · `GET /admin/auth/sessions` · `DELETE /admin/auth/sessions/{id}` | Any signed-in admin (own data only) |
| `GET/POST /admin/users` · `GET/PATCH/DELETE /admin/users/{id}` · `POST /admin/users/{id}/reset-password` · `GET /admin/roles` | `users.manage` (Owner) |

All under `/api/v1`. Health checks are now explicitly `@Public()`.

### New configuration

| Variable | Default | Notes |
|---|---|---|
| `SESSION_PEPPER` | — (required, ≥ 32 chars) | Changing it signs everyone out. Placeholder values are refused in production. |
| `INTERNAL_API_KEY` | — (required, ≥ 32 chars) | Shared with the web app (Phase 6). Placeholder values are refused in production. |
| `SESSION_IDLE_MINUTES` / `SESSION_ABSOLUTE_HOURS` | 120 / 12 | |
| `LOGIN_RATE_LIMIT` / `LOGIN_RATE_WINDOW_SECONDS` | 10 / 900 | |

Generate production secrets with `openssl rand -base64 48`. The database scripts (`db:seed`, `db:import-content`, `admin:create`) need only `DATABASE_URL`.

---

## 2. Tests executed (actually run, 2026-11-18, Windows 11, Node 26.8.1)

Database: the local stand-in (`npx prisma dev`, PostgreSQL 17.5). Docker is not installed, and CI is blocked by the GitHub account billing lock.

| Check | Result |
|---|---|
| `npm run typecheck` · `npm run lint` | ✅ pass, 0 warnings |
| Unit tests | ✅ **63 / 63** (+19 new: password policy 5, Argon2 hashing 5, session tokens 2, client IP / user agent 5, audit diff 2; env config +4 earlier in this phase) |
| E2E `test/auth.e2e-spec.ts` (new) | ✅ **26 / 26**: sign-in, token stored only as a peppered hash, same answer for wrong password / unknown / inactive / deleted, 422 validation, lockout after 5 and unlock after expiry, IP and user agent forwarded only with the key, Bearer required (garbage, wrong-length and cookie-only all 401), idle / absolute / revoked expiry, logout, list and revoke own sessions (someone else's → 404), password change keeps this session and signs out others, deny-by-default route, per-role permissions, role change applies immediately, public routes stay public, user create / duplicate / weak / unknown role (no password in the audit entry), list/search/paging, update with audit diff, own-access protection, last-Owner protection, sign-out on deactivate/delete, soft delete, password reset unlocks and signs out, roles list, UUID validation; **rate limit**: 429 + `Retry-After` after the limit, other visitors unaffected, header spoofing without the key does not help |
| E2E foundation + Phase 4 database suites | ✅ 19 / 19 and 19 / 19 (unchanged) |
| E2E `database.e2e-spec.ts` | ⚠️ 1 / 2: the PostgreSQL **18** version check fails on the 17.5 stand-in, as in Phase 4 |
| `admin:create` CLI against the database | ✅ creates an Owner (Argon2id hash, audit entry); duplicate → exit 2, nothing changed; weak password → refused; bad or `--password` arguments → usage message |
| Built API in production mode | ✅ sign-in 200, `/me` 200, `/admin/users` without token 401; log lines carry `adminId`; no token or password in the logs |
| `openapi:export` twice | ✅ identical output (12 new routes) |
| `npm audit --omit=dev` | ✅ 0 vulnerabilities |
| **Not run:** PostgreSQL 18, Docker image build (incl. the Alpine Argon2 binary, present in the lockfile), GitHub Actions | ⏳ |

---

## 3. Choices and changes from the Phase 2 design (and why)

| Phase 2 said | Phase 5 did | Reason |
|---|---|---|
| Store `sha256(token)` | `HMAC-SHA256(SESSION_PEPPER, token)` | Same speed. A stolen database or backup cannot even be checked against guessed tokens without the server secret. `SESSION_PEPPER` was already in the design's variable list. |
| `SessionAuthGuard` + `PermissionsGuard` | One `AccessGuard` | One place decides; the order public → declared? → session → permission cannot be mis-wired. |
| Controller → service → **repository** | Services query Prisma directly | The queries are short, and a repository layer would only forward calls. Controllers still never touch Prisma or HTTP details leak into services. Revisit if a module grows. |
| — (AGENTS.md suggests `@nestjs/authentication`, `@nestjs/authorization`) | Not used | Both are 0.1.x pre-releases; for security-critical code, a small, fully tested guard is safer. |
| `@nestjs/throttler` latest | **6.7.1** (pinned) | 6.8.0 was published 2 days before; I use releases at least two weeks old. |
| — | `X-Client-User-Agent` (trusted with the internal key) | Otherwise every session would show the Next.js server's user agent. |
| Generic login error | The message also mentions "temporarily locked" | Still identical for all causes (no enumeration), but a locked-out admin is not left guessing. |
| — | Owners cannot reset their **own** password via `/admin/users/{id}/reset-password` | Self-service goes through `change-password`, which requires the current password. |
| — | `.prettierrc` `printWidth: 120` | Matches how Phase 3 code is written; only files touched in this phase were formatted. |

---

## 4. Files

**Created**

```
apps/api/src/common/auth/{access.guard,authenticated-admin,decorators}.ts
apps/api/src/common/http/{client-ip,pagination}.ts (+ client-ip.spec.ts)
apps/api/src/modules/auth/{auth.module,auth.controller,auth.service,auth.schemas,auth.errors,sessions.service,
                            session-token,password-hasher,password-policy,login-throttler.guard}.ts
                            (+ password-policy, password-hasher, session-token specs)
apps/api/src/modules/audit/{audit.module,audit.service}.ts (+ spec)
apps/api/src/modules/admin-users/{admin-users.module,admin-users.controller,admin-users.service,admin-users.schemas,admin-users.errors}.ts
apps/api/src/scripts/admin-create.ts
apps/api/test/auth.e2e-spec.ts, apps/api/test/utils/auth-fixtures.ts
docs/backend/05-auth.md
```

**Modified**

| File | Change |
|---|---|
| `src/config/env.schema.ts`, `validate-env.ts` (+ spec) | New variables; `readDatabaseUrl()` for DB scripts |
| `src/app.module.ts` | Audit, Auth, AdminUsers modules |
| `src/bootstrap/configure-app.ts` | Client IP / user agent middleware |
| `src/common/request-context.ts`, `middleware/request-logger.middleware.ts` | `clientIp`, `adminId` in the request context and log line |
| `src/modules/health/health.controller.ts` | `@Public()` |
| `src/scripts/{db-seed,import-content,export-openapi.env}.ts` | Only `DATABASE_URL` needed / export placeholders |
| `test/utils/create-test-app.ts`, `probe.module.ts` | `env` overrides reach ConfigService; deny-by-default probe route |
| `package.json`, `package-lock.json` | `@node-rs/argon2` 2.2.2, `@nestjs/throttler` 6.7.1 (exact); `admin:create` script |
| `.env.example`, `.env.test.example`, `.prettierrc`, `openapi.json`, `.github/workflows/api.yml` | New variables (CI uses test-only values); width 120; regenerated docs |

**Database changes:** none (Phase 4 tables used as designed). **API changes:** 12 new endpoints (above).

---

## 5. Known limitations

- **Rate-limit counters are in memory**: correct for the single API container, reset when it restarts. Lockout counters are in the database and survive restarts.
- The common-password list is small (built in, no network calls). A breached-password list can be added later.
- No two-factor authentication (not in the design); a natural later addition for Owners.
- Next.js does not yet call these endpoints or forward the IP headers: that is Phase 6 (admin login page, cookie, `proxy.ts`).
- Expired-session cleanup runs per admin at sign-in; a scheduled clean-up of all tables is still planned (with the outbox worker, Phase 10).

## 6. Actions for you

1. **Approve Phase 5.**
2. When the GitHub billing lock is cleared, CI will run all of this on PostgreSQL 18 for the first time.
3. For production later: generate `SESSION_PEPPER` and `INTERNAL_API_KEY` with `openssl rand -base64 48` (kept on the server only, Phase 14). To create the first Owner after deploying: `node dist/scripts/admin-create.js --email … --name …` inside the API container.
4. Please delete two stray files I created outside the repo by mistake: `D:\tmp_err.txt` (from Phase 4) and `D:\api-smoke.log` (a log from this phase's smoke test). My tool's safety check stops me from deleting them.

## 7. Recommended next phase

**Phase 6 — Independent admin panel:** `(site)`/`(admin)` route groups in Next.js, admin login page with the `__Host-` HttpOnly cookie, `proxy.ts` redirect, forwarding of client IP / user agent with the internal key, dashboard shell and navigation, user management screens on top of these endpoints.
