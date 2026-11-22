# Phase 12 — Security Audit

| | |
|---|---|
| Phase | 12 of 16 |
| Date | 2026-11-22 |
| Status | Delivered — awaiting approval. 27 findings fixed and tested: 3 high, 11 medium, 13 low. A few low-rated items are documented for Phase 14 (Nginx) or left for your decision (§6). |
| Design followed | [02-architecture.md §14](02-architecture.md#14-deployment-architecture), Phase 1 audit, Phases 5–10 security notes |

---

## 1. What was reviewed

| Area | How |
|---|---|
| Dependencies | `npm audit` on both apps (production and development dependencies). |
| HTTP headers and CSP | Inventory of everything the website loads: inline scripts (Next.js streaming, the intro and theme scripts), inline styles, Unsplash images, the Google Maps iframe and self-hosted fonts. Then a policy for each app, checked in the browser. |
| Sessions and sign-in | Cookie flags, sign-out, the "session expired" route, the redirect after sign-in, password handling, lockout, and whether response times reveal which e-mails exist. |
| Permissions | Every admin endpoint against its permission (deny-by-default guard), including whether an editor without `content.publish` can publish by other routes. |
| Input and stored content | Link rules for CMS sections, navigation, site blocks and the inquiry form; partial updates (PATCH); e-mail templates. |
| Abuse | Uploads (fuzzing with hostile files), the inquiry form (rate limit, spam relay), sign-in and change-password (brute force), malformed request bodies, a burst of large uploads. |
| Logs | What reaches the API logs: request lines, errors, Prisma errors, SMTP errors, sign-in failures. |
| Client IP | How the website forwards the visitor's IP to the API (rate limits and audit depend on it). |

---

## 2. Findings and fixes

Severity: **H** high · **M** medium · **L** low. All items below are fixed unless marked otherwise.

### Website (`apps/web`)

| # | Sev. | Finding | Fix |
|---|---|---|---|
| W1 | M | No Content Security Policy. | CSP in `next.config.ts`:<br>• `default-src 'self'`; scripts and styles `'self' 'unsafe-inline'`;<br>• images `'self' data: blob: https://images.unsplash.com`;<br>• frames: Google Maps only;<br>• `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'self'`, `upgrade-insecure-requests`.<br>Also added: `Cross-Origin-Opener-Policy: same-origin`, a `Permissions-Policy` (camera, microphone, geolocation, payment, USB and topics off) and HSTS (2 years) in production. Why not nonces: §4. |
| W2 | M | The client IP sent to the API was read from the first `X-Forwarded-For` entry, which a visitor can set to anything. That defeats the inquiry and sign-in rate limits and falsifies the audit log. | `clientIpFrom()` uses `X-Real-IP` (set by Nginx) when it is a valid IP, otherwise the **last** `X-Forwarded-For` entry (the one added by our proxy). |
| W3 | M | `GET /admin/session-expired` signed the admin out unconditionally, so any site could log an admin out with a link or image. | The route now asks the API first. A valid session goes back to the dashboard; only a 401 clears the cookie. |
| W4 | M | Sign-out did not clear the `__Host-` cookie in production: deleting such a cookie needs the same `Secure` flag. | `clearSessionCookie()` sets an expired cookie with all the original flags. |
| W5 | L | `/api/revalidate` read the whole request body before checking it. | The `Content-Length` is checked first, then the body is read through a capped stream. |
| W6 | L | The "next page after sign-in" check allowed some unusual paths. | Only `/admin`, `/admin/…` or `/admin?…`, with no backslashes. |
| W7 | L | The inquiry screen's `mailto:` links used the stored e-mail unencoded. | `encodeURIComponent`. |
| W8 | L | Media "copy from URL" accepted any batch size from the browser. | Clamped to 1–10. |
| W9 | L | The upload route's origin check could throw on a malformed `Origin`, and did not handle several `X-Forwarded-Host` values. | Parsed safely; the first forwarded host is used. |
| W10 | L | Password fields were trimmed, so passwords that start or end with a space could not be used. | Fields named `*password*` are never trimmed. |
| W11 | L | `proxy.ts` chose the cookie name differently from `lib/env.ts` behind a TLS-terminating proxy. | The same rule in both. |
| W12 | L | The Google Maps iframe had no sandbox. | `sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"`. |
| W13 | L | The intro screen's logo URL came from content unchecked. | Only `/media/…` or Unsplash URLs are used. |
| W14 | L | `target="_blank"` links in the admin had no `rel`. | `rel="noopener"`. |

### API (`apps/api`)

| # | Sev. | Finding | Fix |
|---|---|---|---|
| A1 | H | `npm audit`: `effect` (pulled in by `prisma` → `@prisma/config`) had a ReDoS advisory (GHSA-7589-6fvf-x4pw). npm's suggested fix downgrades Prisma to 6, which the project rules forbid. | `overrides: { "effect": "3.22.4" }` in `package.json`. Now `npm audit` reports 0 vulnerabilities in both apps. |
| A2 | H | **Partial updates reset fields.** Zod's `.partial()` keeps `.default()` values, so a PATCH that changed one field of a category, style or collection item silently reset every defaulted field (for example status → `DRAFT`, visibility, sort order). | New `patchOf()` helper (`common/content/schemas.ts`) removes the defaults before `.partial()`. Used for categories, styles and all collection types. The OpenAPI spec and web types no longer show defaults on PATCH bodies. |
| A3 | H | **Publish permission could be bypassed.** An editor with `catalog.write` or `content.write`, but without `content.publish`, could create items as `PUBLISHED` or change their status directly. | `assertStatusChangeAllowed()` (`common/auth/publish-rule.ts`). Without `content.publish`, an admin can only create drafts and save without changing the status; otherwise the answer is 403. Applied to categories, styles and all collection types. |
| A4 | M | **The inquiry acknowledgement e-mail could relay spam.** It greeted the visitor by the name they typed and quoted their message, so anyone could make the company's mail server send their text to any address. | The acknowledgement is fixed text ("Hello, thank you for contacting…"). It contains no name and no message. |
| A5 | M | Change-password had no attempt limit: a stolen session could brute-force the current password. | 5 wrong current passwords per 15 minutes per admin, then 429 `TOO_MANY_ATTEMPTS` with `Retry-After`. |
| A6 | M | Sign-in timing showed whether an e-mail belongs to an admin (one extra database write for real accounts). | The unknown-account branch makes the same write (matching no row) and records `auth.login_failed` in the audit log, without the e-mail. Measured: about 53 ms vs 59 ms, within noise. |
| A7 | M | Link fields accepted `/.//evil.com` (which resolves to another site), quotes, angle brackets and control characters. | One rule for every link (`common/content/href.ts`): site paths, `#anchors`, `https://`, `mailto:` and `tel:` where allowed. Dot segments, also percent-encoded, are refused, as are whitespace, backslashes, quotes, `<>`, backticks, control characters and credentials in https URLs. Used by sections, site blocks, navigation and the inquiry `sourcePath`. All 54 links stored today pass. |
| A8 | M | Uploads had no rate limit. | 300 uploads per 10 minutes per admin (`MEDIA_UPLOAD_LIMIT`, `MEDIA_UPLOAD_WINDOW_SECONDS`), checked before the file is read; then 429 `UPLOAD_RATE_LIMITED` with `Retry-After`. |
| A9 | M | Waiting uploads queued without limit. Each holds up to 10 MB in memory, so a burst could exhaust a small server. | At most 2 images process and 8 wait. Beyond that the answer is 503 `SERVICE_BUSY` with `Retry-After: 30`. A race that could briefly let a third job run was fixed too. |
| A10 | M | **Personal data in logs:**<br>• a 500 caused by a Prisma error logged its message, which can quote the failed query's values (e-mail addresses, names);<br>• SMTP failures logged the server's text, which usually quotes the recipient's address. | Prisma errors are logged as name, code and model only, with the message removed from the stack. E-mail addresses in outbox log lines are masked (`a***@example.com`). Admins still see the full SMTP error on the inquiry. |
| A11 | L | Request-body errors (bad JSON, unsupported charset or encoding, broken gzip) answered with the parser's own text, which quotes parts of the request body. | A fixed message per status:<br>• 400 "could not be read";<br>• 413 "too large";<br>• 415 "unsupported charset or encoding".<br>Nest 12 wraps these errors, so the filter looks at the wrapped `cause` too. |
| A12 | L | The API sent Helmet's default CSP, which is meant for HTML pages. | `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` and `X-Frame-Options: DENY`. Swagger UI (development only) gets its own policy on `/api/docs`. |
| A13 | L | `REVALIDATE_URL` could be set without `REVALIDATE_SECRET` (every webhook would fail). The production placeholder check covered only some secrets. | Configuration validation refuses the first. Placeholder values (`change-me`, `example`, `dev-only`, `test-only`) in `SESSION_PEPPER`, `INTERNAL_API_KEY` or `REVALIDATE_SECRET` stop a production start. |
| A14 | — | Not a finding: the inquiry rate limiter and the new limits each needed a sliding window. | Shared `common/http/sliding-window.ts` (unit-tested). |

### Checked and found sound (no change)

- Argon2id password hashing, account lockout, session tokens stored only as hashes, `__Host-` HttpOnly SameSite=Strict cookie.
- Deny-by-default access guard: every admin route needs a permission; the audit log covers every change.
- Uploads: the type is read from the file's bytes; images are re-encoded to WebP (EXIF/GPS dropped); the input pixel limit is enforced; SVG is refused.
- The media path cannot be escaped (traversal attempts give 404/422).
- Inquiry form: honeypot, per-IP limit, consent stored with its text version, HTML in e-mails escaped.
- CORS closed; the API is called server-side only; internal key needed for forwarded client details.
- The revalidation webhook is HMAC-signed over the raw body and compared in constant time. It has no timestamp, so a captured call could be replayed. That is harmless: it only refreshes cached pages, and the URL is internal to the Docker network.

---

## 3. Tests executed (actually run, 2026-11-22, Windows 11, Node 26.8.1)

**Abuse tests** (against a running production build of the API):

| Test | Result |
|---|---|
| Upload fuzzing: empty file, text named `.png`, SVG with script, HTML as `.jpg`, truncated JPEG, GIF/JS polyglot, decompression bomb (12000×12000 in 411 KB), 8100 px wide, 11 MB, missing description, description over 300 characters, no file | ✅ All refused (415, 413 or 422); nothing written to disk. A path-like file name is stored under a generated name. |
| Media path traversal: `../../package.json`, `..%2F..%2Fpackage.json`, `2026/11/..%2F..%2F..%2F.env`, `%2e%2e/%2e%2e/.env` | ✅ 404 / 422 |
| 14 large uploads (4000×3000, 3.7 MB) sent at once | ✅ 10 stored (2 processing, 8 waiting); 4 answered 503 `SERVICE_BUSY` with `Retry-After: 30`. |
| Malformed bodies: broken JSON, form data sent as JSON, UTF-16 and Latin-1 charsets, corrupt gzip, unknown encoding, 11 MB body | ✅ 400 / 415 / 413 with fixed messages; nothing from the body echoed. |
| Sign-in timing, unknown vs real e-mail | ✅ about 53 ms vs 59 ms (was a clear gap). |
| Client IP spoofing (`X-Forwarded-For: 1.2.3.4` from the visitor) | ✅ ignored; the proxy-added address is used. |
| "Next page" after sign-in: `//evil.com`, `/admin//evil.com`, `/admin\x`, `https://evil.com`, `/adminX` | ✅ all go to the dashboard. |
| Stored links checked against the new link rule (pages, navigation, site blocks) | ✅ 54 / 54 pass; no public section is dropped. |
| Headers: API CSP on JSON routes; Swagger UI renders under its own policy, with no console errors | ✅ |
| Website under the new CSP (development server): home, contact page with the Google Maps iframe | ✅ no CSP violations; every section, image, header and footer renders. |

**Checks:**

| Check | Result |
|---|---|
| `apps/api`: unit tests | ✅ 141 / 141, including new tests for:<br>• link rules (28);<br>• sliding window and upload limit;<br>• publish rule;<br>• wrapped body errors;<br>• Prisma log lines;<br>• e-mail masking;<br>• the upload queue cap. |
| `apps/api`: lint · typecheck · build · `openapi:export` | ✅ |
| `apps/api`: e2e (stand-in, `DATABASE_POOL_MAX=1`) | ✅ **105 / 106**, including the updated acknowledgement test (no name or message in the e-mail). The 1 failure is the PostgreSQL 18 version check on the 17.5 stand-in, as in Phases 4–11. Run on a backed-up copy of the local database, which was restored byte-for-byte afterwards. |
| `apps/web`: lint · typecheck | ✅ |
| `apps/web`: build | ✅ clean. One Turbopack warning comes from Phase 11 code (`lib/api/last-good.ts` reads a folder named by a setting), not from this phase. |
| `npm audit` (both apps) | ✅ 0 vulnerabilities |
| **Not run:** PostgreSQL 18, Docker, GitHub Actions | ⏳ |

---

## 4. Choices and changes from the Phase 2 design (and why)

| Phase 2 said | Phase 12 did | Reason |
|---|---|---|
| "A Content Security Policy is added to the web app" | A static CSP with `'unsafe-inline'` for scripts and styles; no nonces | A nonce has to be new on every request, so every page would be rendered per request. That turns off the static shell and partial pre-rendering the site relies on for speed. Inline scripts come only from Next.js and our own two small scripts; React escapes all content; every link is validated (A7). The other directives (no plugins, no `<base>`, forms and frames limited) still apply. |
| Upload limits "per request" | Also a per-admin rate limit and a processing queue cap | A signed-in account could still exhaust memory or disk with many valid uploads. |
| — | One link rule for every CMS link | The section, navigation and inquiry rules had drifted apart. |
| — | Publish rule enforced in the API | It was only enforced by the publish endpoints, so the create and update routes could bypass it. |
| SVG upload: "decide in Phase 12" | **Refused** (unchanged) | No sanitiser is needed. Logos and icons can be PNG or WebP; SVG would need a sanitiser plus a separate content type and CSP for `/media`. |

---

## 5. Files

**Created:**

```
apps/api/src/common/auth/publish-rule.ts
apps/api/src/common/content/href.ts (+ href.spec.ts)
apps/api/src/common/http/sliding-window.ts (+ sliding-window.spec.ts)
apps/api/src/modules/media/upload-rate-limit.guard.ts
apps/api/src/infrastructure/mail/mask-emails.spec.ts
docs/backend/12-security.md
```

**Modified:**

| File | Change |
|---|---|
| `apps/api/package.json`, `package-lock.json` | `effect` override (A1) |
| `apps/api/src/common/content/schemas.ts`, `modules/catalog/catalog.schemas.ts`, `modules/collections/collection.controller.factory.ts` | `patchOf()` (A2) |
| `apps/api/src/modules/catalog/catalog.{controller,service}.ts`, `modules/collections/collection.service.ts` | Publish rule (A3) |
| `apps/api/src/infrastructure/mail/templates.ts`, `test/inquiries.e2e-spec.ts`, `modules/inquiries/inquiries.spec.ts` | Fixed acknowledgement text (A4) |
| `apps/api/src/modules/auth/auth.{controller,service,errors}.ts` | Change-password limit, sign-in timing (A5, A6) |
| `apps/api/src/modules/pages/section-fields.ts`, `modules/navigation/navigation.schemas.ts`, `modules/inquiries/inquiries.schemas.ts` | Link rule (A7) |
| `apps/api/src/modules/media/media.{controller,module}.ts`, `image-processing.ts` (+ spec) | Upload limit and queue cap (A8, A9) |
| `apps/api/src/common/filters/all-exceptions.filter.ts` (+ spec), `infrastructure/mail/outbox.service.ts` | Logs without personal data, body errors (A10, A11) |
| `apps/api/src/bootstrap/configure-app.ts`, `bootstrap/openapi.ts` | API CSP (A12) |
| `apps/api/src/config/env.schema.ts` (+ spec), `.env.example` | Configuration checks, upload limit settings (A13) |
| `apps/api/src/modules/inquiries/inquiry-rate-limiter.ts` | Uses the shared sliding window (A14) |
| `apps/api/openapi.json`, `apps/web/lib/api/schema.d.ts` | Regenerated |
| `apps/web/next.config.ts` | CSP and headers (W1) |
| `apps/web/lib/api/client.ts`, `lib/admin/session.ts`, `app/(admin)/admin/session-expired/route.ts`, `app/api/revalidate/route.ts`, `app/(admin)/admin/media/upload/route.ts`, `lib/admin/{form-state,media-actions}.ts`, `proxy.ts` | W2–W11 |
| `apps/web/components/page-sections/collection-sections.tsx`, `components/motion/intro-loader.tsx`, admin screens and forms | W12–W14 |
| `docs/backend/PROGRESS.md`, `02-architecture.md` | Docs |

**Database changes:** none.

---

## 6. Known limitations and decisions for you

**Left as they are (low risk, documented):**

- **Deleted media stays reachable by its URL** until the bin is emptied (Nginx serves the files directly). The URLs are random and unlisted. Emptying the bin removes the file.
- **Delete vs. "in use" race:** an image deleted at the same moment it is chosen in an editor can leave that field empty. The page still renders (Phase 11 guards); the editor shows "Choose an image".
- **Locked accounts keep existing sessions** until they expire or an owner signs them out. Lockout blocks new sign-ins only.
- **`SESSION_PEPPER` also hashes IPs** for the inquiry rate limit. That is acceptable, but rotating the pepper also resets those counters.
- **Cache tags include the slug from the page address,** so requests for many unknown slugs add cache entries. The impact is small; the Phase 14 Nginx rate limits cap it.

**For Phase 14 (Nginx and deployment):**

- `proxy_set_header X-Real-IP $remote_addr;` and `X-Forwarded-For $proxy_add_x_forwarded_for;`. The website relies on these for the client IP (W2).
- Never publish ports 3000 or 4000 on the host; only Nginx is reachable.
- Body limit 12 MB on `/admin/media/upload` only; 1 MB elsewhere.
- Restrict `/api/revalidate` and the health endpoints to the Docker network.
- `/media/*`: keep `nosniff` and add `Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox`.

**Your decisions:**

1. **Team e-mail addresses on the public site:** the team section shows staff addresses openly, which invites spam. Keep them, or show a contact form or shared address instead?
2. **CAPTCHA on the inquiry form** (for example Cloudflare Turnstile): not added, because it is a third-party service and needs your approval. The honeypot and rate limit are in place; recommended only if spam appears.

(API documentation in production was already decided at Phase 2: off by default, with Nginx protection in Phase 14. Nothing changes.)

## 7. Actions for you

1. **Approve Phase 12.**
2. Answer the two decisions in §6.
3. Still open from earlier phases: the GitHub billing lock (CI has never run), the Phase 10 mail decisions, the privacy policy wording and the off-server backup destination.

## 8. Recommended next phase

**Phase 13 — Testing:** the full test suites described in [02-architecture.md §16](02-architecture.md#16-testing-strategy-summary-detailed-in-phase-13), including regression tests for the Phase 12 fixes in the e2e suite.
