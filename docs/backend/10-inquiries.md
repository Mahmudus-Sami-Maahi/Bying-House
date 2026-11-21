# Phase 10 — API Development & Frontend Integration

| | |
|---|---|
| Phase | 10 of 16 |
| Date | 2026-11-22 |
| Status | Delivered — awaiting approval. The contact form, e-mails and the admin inbox were exercised in a browser against the real API; the API side still awaits its first PostgreSQL 18 run (CI blocked by the GitHub billing lock). |
| Design followed | [02-architecture.md §7.3–7.4, D16](02-architecture.md#74-inquiry-submission-contract-example), Phase 1 Q2/Q3 |

---

## 1. What was built

The inquiry form is no longer a placeholder: buyers' requests are stored, MetaMax is e-mailed, the buyer gets an acknowledgement, and the team works through them in an inbox. Unknown and unpublished pages now answer with a real 404.

### API (`apps/api`)

| Area | Endpoints | Permission |
|---|---|---|
| Submit | `POST /public/inquiries` (contract of design §7.4; optional `Idempotency-Key` header) | public |
| Inbox | `GET /admin/inquiries?status=&type=&q=&from=&to=&page=` · `GET /admin/inquiries/{id}` · `GET /admin/inquiries/stats` | `inquiries.read` |
| Work | `PATCH /admin/inquiries/{id}` (status, handler) · `POST …/{id}/notes` · `POST …/{id}/emails/{emailId}/retry` · `GET /admin/inquiries/export.csv` · `DELETE /admin/inquiries/{id}` | `inquiries.manage` |

- **Submission:**
  - Every field is validated again; the API is the authority.
  - The category must be published. It is stored by id plus its name at that moment, so the inquiry keeps it if the category is renamed or deleted.
  - Consent time and wording version are recorded.
  - The visitor's IP is stored only as a keyed hash (HMAC with the session pepper), never as is.
  - The page the form was sent from is kept.
- **Abuse protection:**
  - at most 5 inquiries per visitor (IP) per hour (`INQUIRY_RATE_LIMIT`, `…_WINDOW_SECONDS`) → `429 INQUIRY_RATE_LIMITED` with `Retry-After`;
  - the same `Idempotency-Key` returns the same inquiry (double clicks, retries);
  - the honeypot field: such submissions are stored as **Spam** and never answered.
- **E-mail via an outbox** (D16):
  - Both e-mails are written in the **same transaction** as the inquiry:
    - a notification to `INQUIRY_NOTIFY_TO`, or else the primary e-mail in Site settings, with the buyer as Reply-To and a link to the inquiry in the admin;
    - an acknowledgement to the buyer (Phase 1 Q2).
  - A worker in the API sends them every `OUTBOX_POLL_SECONDS` (15 s). It claims rows with `FOR UPDATE SKIP LOCKED` and retries after 1, 5, 30, 120 and 360 minutes, then marks the e-mail **Failed**; the admin can send it again.
  - A mail server outage never fails a buyer's submission.
  - Templates escape everything the buyer typed and strip line breaks from subjects (no header injection).
- **Mail transports:**
  - `MAIL_TRANSPORT=smtp`: Hostinger business mail via `nodemailer`. TLS on port 465, or STARTTLS required on 587. `SMTP_HOST` and `MAIL_FROM` are required.
  - `file`: development. Each e-mail is written as an `.eml` file in `.data/mail`, git-ignored; nothing is sent.
  - `disabled`: e-mails wait in the queue. The inbox and dashboard say so.
- **Inbox:** statuses `NEW → IN_PROGRESS → QUOTED → CLOSED_WON / CLOSED_LOST / SPAM` (Phase 1 Q3), a handler, and internal notes. Spam is hidden unless asked for. Search covers name, company, e-mail and message, with date filters on the Dhaka calendar day.
- **CSV export:**
  - every cell is quoted;
  - cells starting with `= + - @` get a leading apostrophe, so a spreadsheet never runs them as formulas;
  - a UTF-8 BOM is added so Excel shows accents;
  - each export is recorded in the audit log.
- **Erasure:** deletes the inquiry with its notes and e-mails (GDPR requests).
- **Audit:** status, handler, note and erasure actions are audited **without personal data** (e2e-tested).
- **Maintenance** (`npm run maintenance`, daily): removes ended sessions after 30 days, sent e-mails after 30 days, failed e-mails after 90 days, audit entries after 2 years, and deleted images after 7 days. These are the retention jobs carried forward from Phases 4, 5 and 9.
- **New configuration:**
  - `MAIL_TRANSPORT`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_FILE_DIR`;
  - `INQUIRY_NOTIFY_TO`, `INQUIRY_RATE_LIMIT`, `INQUIRY_RATE_WINDOW_SECONDS`, `OUTBOX_POLL_SECONDS`;
  - `SITE_URL` (for links in e-mails).
- **New dependency:** `nodemailer` 10.4.0 (pinned; released 2026-11-07; the design's choice; ships its own types).

### Website (`apps/web`)

| Area | Result |
|---|---|
| Inquiry form | Unchanged look. The Server Action checks the fields for instant feedback, then calls the API. The API's field errors land on the form fields; a rate limit and an outage give friendly messages. Two hidden fields: a submission key created in the browser when sending (double-submit protection), and the page path. The honeypot goes to the API. `deliverInquiry()` (log only) is gone. |
| Admin: Inquiries | Inbox with status tabs and counts, search, type and date filters, paging, CSV export (route handler streaming the API's file). The sidebar shows the number of new inquiries. |
| Admin: inquiry page | Message, contact details with reply buttons (e-mail, call, WhatsApp), consent record. Status buttons, assign to me / unassign. Notes. E-mail delivery status with "Send again". Erase (styled dialog). |
| Dashboard | An Inquiries card (new, last 7 days, in progress, e-mail problems) replaces the "Coming next" card: every area listed there now exists. |
| Real 404s | Streaming pages can only signal "not found" with a `noindex` tag under status 200 (a soft 404). `proxy.ts` now checks public page and category URLs **before** rendering, against a one-minute list of published pages and categories from the API, and rewrites unknown ones to a route that calls `notFound()` while prerendered, so the response is a true **404** (the approach the Next.js docs give; a status set on a rewrite is ignored by Next.js). The site's 404 page, with header and footer, is shown by the browser from the page data. If the API cannot be reached the proxy lets the request through. This settles the pending soft-404 decision. |

---

## 2. Tests executed (actually run, 2026-11-22, Windows 11, Node 26.8.1)

| Check | Result |
|---|---|
| `apps/web`: `npm run lint` · `npm run typecheck` · `npm run build` (API stopped) | ✅ clean; 49 pages |
| **Browser, against the real API** (`MAIL_TRANSPORT=file`) | ✅ Sent a quotation request from `/contact?type=quotation&category=denim-jeans`; thank-you message shown.<br>✅ Stored with category "Denim & Jeans", `sourcePath` `/contact`, a 64-character IP hash, the submission key and consent version.<br>✅ The worker sent both e-mails within 5 s: two `.eml` files; the notification goes to the Site-settings address with Reply-To set to the buyer.<br>✅ Inbox: both inquiries, "2 new" in the sidebar.<br>✅ Inquiry page: status → In progress, Assign to me, a note added (box cleared), e-mail statuses "Sent".<br>✅ CSV export downloaded with both rows.<br>✅ Erased the leftover test inquiry through the dialog.<br>✅ Dashboard Inquiries card.<br>✅ Status codes: `/`, `/about`, `/contact`, `/products`, `/products/denim-jeans` → 200. Draft `/privacy`, `/products/no-such-thing`, `/no-such-page` → **404** with `noindex`. |
| `apps/api`: unit tests | ✅ 90 / 90, 5 new:<br>• e-mail templates (escaping, Reply-To, no admin link for buyers);<br>• CSV formula neutralisation;<br>• rate-limit window. |
| `apps/api`: e2e (stand-in, `DATABASE_POOL_MAX=1`) | ✅ **104 / 105**, including 8 new inquiry tests:<br>• stored with a hashed IP, both e-mails queued and sent once;<br>• field-path validation;<br>• idempotency;<br>• honeypot → spam, no e-mails;<br>• 429 with `Retry-After` per visitor;<br>• retries with backoff → FAILED → "send again";<br>• inbox permissions, status, handler, notes, audit without personal data, stats, CSV with formula neutralisation, erasure;<br>• maintenance removes only old data.<br>The 1 failure is the PostgreSQL 18 version check on the 17.5 stand-in, as in Phases 4–9. |
| `apps/api`: lint · typecheck · `openapi:export` (deterministic) | ✅ |
| **Not run:** real SMTP delivery (needs MetaMax's mailbox credentials), PostgreSQL 18, Docker, GitHub Actions | ⏳ |

---

## 3. Found during testing (and what was done)

1. **Soft 404s:** unknown categories and unpublished pages answered 200 (with `noindex`), for people and crawlers alike, because the response has already started streaming when the page finds out. Solved in the proxy (§1, table above).
2. **CSV file name used the UTC date** (still the 21st when it was the 22nd in Dhaka). It now uses the Dhaka date.
3. **Test mistakes:**
   - the rate limiter is shared across tests, so each test submission now uses its own IP;
   - a retry test reused the same clock, so attempts were never due;
   - a session test violated `session_expiry_chk`.
   
   The tests were corrected; the code under test was right.
4. **404 page body:** rendering the 404 content directly on the rewrite target gave full HTML but status 200, because Next.js does not apply a status set on a rewrite. The target therefore calls `notFound()`: status 404, page shown by the browser. Checked on the production build: `/privacy` (draft), `/products/no-such-thing` and `/no-such-page` → 404, also for Googlebot; the page shows with header and footer.
5. **Dev-only warning** on the internal 404 route ("could not validate instant"): the route always 404s on purpose, so it opts out of that validation.

---

## 4. Choices and changes from the Phase 2 design (and why)

| Phase 2 said | Phase 10 did | Reason |
|---|---|---|
| Rate limit on inquiries | Own sliding-window limiter (in memory, per IP) | The login throttler's named limits would also apply to every throttled route; a small separate limiter is clearer. Same single-container assumption as sign-in. |
| Mailpit in development | `MAIL_TRANSPORT=file` (`.eml` files) | Docker is not installed on this machine; files need nothing extra. Mailpit still works with `smtp`. |
| `handledBy` set from a user list | "Assign to me" / "Unassign" | The Sales role cannot list admin users (`users.manage`); assigning yourself is the common case. The API accepts any active admin. |
| Honeypot field `website` | Same; such inquiries are kept as Spam | Visible to the team if a real buyer ever trips it; never answered. |
| Soft-404 (pending decision) | Real 404s via the proxy | §3.1; follows the Next.js documentation for streamed pages. |
| — | `npm run maintenance` | One daily job for all retention rules (sessions, outbox, audit log, media). |

---

## 5. Files

**Created (API):**

```
apps/api/src/infrastructure/mail/{mail-sender,templates,outbox.service,mail.module}.ts
apps/api/src/infrastructure/maintenance/{maintenance.service,maintenance.module}.ts
apps/api/src/modules/inquiries/{inquiries.schemas,inquiries.service,inquiries.controller,inquiries.module,inquiry-rate-limiter}.ts
apps/api/src/modules/inquiries/inquiries.spec.ts
apps/api/src/scripts/maintenance.ts
apps/api/test/inquiries.e2e-spec.ts
```

**Created (web):**

```
apps/web/app/(admin)/admin/(panel)/inquiries/{page.tsx,[id]/page.tsx}
apps/web/app/(admin)/admin/inquiries/export/route.ts
apps/web/app/(site)/page-not-found/page.tsx
apps/web/components/admin/inquiry-forms.tsx
apps/web/lib/admin/{inquiry-actions,inquiry-labels}.ts
docs/backend/10-inquiries.md
```

**Modified:**

| File | Change |
|---|---|
| `apps/api/src/config/env.schema.ts`, `.env.example` | Mail, inquiry and outbox settings; `SITE_URL` |
| `apps/api/src/app.module.ts` | Mail, inquiries and maintenance modules |
| `apps/api/test/utils/create-test-app.ts` | Provider overrides (fake mail sender) |
| `apps/api/package.json`, lockfile | `nodemailer`; `maintenance` script |
| `apps/api/openapi.json`, `apps/web/lib/api/schema.d.ts` | Regenerated |
| `apps/web/app/actions.ts`, `components/forms/inquiry-form.tsx`, `lib/inquiry.ts`, `lib/validation.ts` | Form → API |
| `apps/web/lib/api/client.ts` | Extra request headers (Idempotency-Key) |
| `apps/web/proxy.ts` | Real 404s for public pages and categories |
| `apps/web/components/admin/sidebar-nav.tsx`, `(panel)/{layout,page}.tsx` | Inquiries entry with count; dashboard card |
| READMEs, `docs/backend/PROGRESS.md`, `02-architecture.md` | Docs |

**Database changes:** none (the Phase 4 `inquiry`, `inquiry_note` and `email_outbox` tables are used as designed).

---

## 6. Known limitations

- **No real SMTP test yet:** delivery to an actual mailbox needs MetaMax's Hostinger mail account (Phase 14/15). The SMTP settings and TLS rules are in place.
- **Inquiries have no automatic retention period yet.** Erasure is manual. A policy (e.g. delete after N years) is your decision (§7).
- **Spread across containers:** the rate limiter and the proxy's page list live in memory, which is right for the single containers planned. Several API or web instances would each keep their own.
- **404 page details:** for unknown categories and draft pages the 404 page is drawn by the browser (the HTML body itself is empty without JavaScript), and the browser tab shows the site name instead of "Page not found". Crawlers get the 404 status and `noindex`.
- **Soft-404 window:** a page unpublished less than a minute ago can still answer 200 (with `noindex`) until the proxy's list refreshes.
- **Remaining error states:** per-section error boundaries, `global-error.tsx` and the Phase 1 empty-data cases are Phase 11. Empty lists already render nothing, and API outages show in-page notices in the admin.

## 7. Actions for you

1. **Approve Phase 10.**
2. Decide **who receives inquiry notifications** (`INQUIRY_NOTIFY_TO`, e.g. `paris@metamaxfashions.com, sales@…`). The default is the primary e-mail in Site settings.
3. Create a **sending mailbox** in Hostinger (e.g. `no-reply@metamaxfashions.com`) for `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` before launch (Phase 14).
4. Decide an **inquiry retention period** (how long buyer data is kept), for the privacy policy and a later automatic clean-up.
5. Still outstanding: privacy policy wording, the GitHub billing lock (CI), Docker Desktop (PostgreSQL 18 locally), and the stray files `D:\tmp_err.txt` and `D:\api-smoke.log`.

## 8. Recommended next phase

**Phase 11 — Error handling & change resilience:**
- `global-error.tsx` and per-section error boundaries, so one failing section never takes a page down;
- fixes for the Phase 1 empty-data crash cases;
- stale-content fallback when the API is down with a cold cache;
- consistent loading and empty states.
