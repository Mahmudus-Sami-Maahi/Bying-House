# Phase 7 — Dynamic Content Management

| | |
|---|---|
| Phase | 7 of 16 |
| Date | 2026-11-22 |
| Status | Delivered — awaiting approval. Admin screens and the public site were exercised in a browser against the real API; the API side still awaits its first PostgreSQL 18 run (CI blocked by the GitHub billing lock). |
| Design followed | [02-architecture.md §7, §10.5, D13, D14](02-architecture.md#105-caching-and-invalidation-the-cross-service-piece) |

---

## 1. What was built

The website's content now lives in the database and is edited in the admin panel. The public site reads it from the API through cached loaders; an edit refreshes exactly the pages that show it.

### API (`apps/api`)

| Area | Endpoints | Permission |
|---|---|---|
| Site settings | `GET/PATCH /admin/settings` · `GET /public/site` (settings + menus in one call) | `settings.manage` |
| Navigation | `GET /admin/navigation` · `POST /admin/navigation/{menuKey}/items` · `PATCH/DELETE /admin/navigation/items/{id}` · `PUT /admin/navigation/{menuKey}/order` | `content.write` |
| 11 collections: services, testimonials, stats, certifications, markets, process-steps, quality-steps, capabilities, sustainability-pillars, values, team | `GET/POST /admin/{key}` · `GET/PATCH/DELETE /admin/{key}/{id}` · `PUT /admin/{key}/order` · `GET /public/{key}` | `content.write` |
| Catalog | categories CRUD + order, `PUT …/categories/{id}/gallery`, styles CRUD + order (`/admin/catalog/*`) · `GET /public/catalog/categories`, `…/categories/{slug}` (with position, previous and next), `/public/catalog/styles` | `catalog.write` |
| Media (read only) | `GET /admin/media`, `GET /admin/media/{id}`, used by the image pickers. Upload arrives in Phase 9. | `content.write` |
| Website cache | `GET /admin/revalidation` (status) · `POST /admin/revalidation` (refresh everything, audited) | `content.write` |

- **One generic collection module.** Each collection is a definition (fields, Zod schema, filters, view mapping, cache tag); one service and one controller factory give every collection the same CRUD, ordering, audit log and revalidation. Stats are scoped by group (`HEADLINE`, `CAPACITY`) and ordered within their group.
- **Ordering** uses the full ordered ID list (`PUT …/order`). A list that does not match the current items returns `409 ORDER_MISMATCH`. Positions are written in two passes (offset +100000, then final) because of the unique `(scope, position)` constraints (Phase 4 carry-forward).
- **Publish state:** `DRAFT`, `PUBLISHED`, `ARCHIVED`. Public endpoints return published rows only. `publishedAt` is set the first time a row is published.
- **Validation:** an unknown image ID returns `422` on that field; a duplicate slug or key returns `422` on the field (Prisma `P2002`). Every write records an audit entry.
- **Revalidation webhooks (D13).** After each write, `RevalidationService` sends `POST {REVALIDATE_URL}` with `{ tags, issuedAt }`:
  - The body is signed with HMAC-SHA256 (`X-Revalidate-Signature: sha256=…`).
  - It is fire-and-forget, with 3 retries (0.5 s, 2 s, 5 s) and no retry on 4xx.
  - The last success and failure are shown on the admin dashboard.
  - Tags: `settings`, `navigation`, `catalog`, `category:{slug}`, `sitemap`, and one per collection.

New API configuration:

| Variable | Default | Notes |
|---|---|---|
| `REVALIDATE_URL` | unset (webhooks off) | Docker Compose: `http://web:3000/api/revalidate`. Empty counts as unset. |
| `REVALIDATE_SECRET` | unset | ≥ 32 characters; **same value as the web app's** |
| `MEDIA_PUBLIC_BASE_URL` | `/media` | Prefix for local media URLs in API responses (absolute URLs pass through) |

### Website (`apps/web`)

| Area | Result |
|---|---|
| Loaders | `lib/content/loaders.ts`: each loader is a `"use cache"` function tagged with the webhook's tags, with `cacheLife("hours")` as a safety net. A failed API call throws and is not cached. Each public `get*` awaits `connection()` first, so the API is called at request time and **`next build` works without the API** (D14). |
| Public pages | Home, about, managing director, services, products, products/[slug], manufacturing, sustainability, partnerships, contact, sitemap: every data block now comes from the API inside a Suspense section. Header, footer, WhatsApp button and Organization JSON-LD read site settings and menus. Counts in headings ("Twelve categories") now follow the data. |
| Webhook receiver | `POST /api/revalidate`:<br>• Checks the HMAC with `timingSafeEqual`.<br>• Refuses requests older than 5 minutes and bodies over 16 KB.<br>• Accepts tags matching `^[a-z0-9][a-z0-9:_-]{0,199}$` only.<br>• Calls `revalidateTag(tag, "max")`.<br>• Without `REVALIDATE_SECRET` it answers 503. |
| Admin: Website content | `/admin/content`: one screen for each of the 11 collections, driven by `lib/admin/content-config.ts`. List with publish toggle and up/down ordering, create/edit form (text, lists, icon select, image picker, status), delete with confirmation. |
| Admin: Navigation | Header and footer menus: add, edit, hide or show, reorder and delete links, with one level of sub-menus. |
| Admin: Catalog | Categories (details, cover and hero images, publish, order, delete), their styles (create, edit, publish, order) and the "Fabrics & finishes" gallery (add, remove, reorder). |
| Admin: Site settings | Company identity, contacts (phones as a list), address, hours, WhatsApp, default SEO. (The managing director's name, title, email and portrait are the featured member of the Team collection.) Field errors from the API land on the right field, and the typed values are kept. |
| Dashboard | "Website" card: webhook status (not configured, last failure, or last update) and a **Refresh the whole website** button. |
| Immediate feedback | Admin Server Actions also call `updateTag()`, so the editor sees their change on the next page load even if the webhook is slow. |

`lib/catalog.ts` was deleted. `lib/content.ts` keeps only the page copy that becomes page sections in Phase 8 (pillars, "why us", custom design, partnership, MD message). `lib/site.ts` now holds only build-time defaults: name, URL and default page metadata.

New web configuration: `REVALIDATE_SECRET` (same as the API's; required for the webhook route).

---

## 2. Tests executed (actually run, 2026-11-22, Windows 11, Node 26.8.1)

| Check | Result |
|---|---|
| `apps/web`: `npm run lint` · `npm run typecheck` | ✅ clean |
| `apps/web`: `npm run build` **with the API stopped** | ✅ 37 pages. Public pages are partial prerenders (static shell, content streamed at request time). `/api/revalidate` and `/sitemap.xml` are dynamic. |
| **Browser, against the real API** (dev server, API on the local stand-in, webhooks on) | ✅ All public pages render content from the API.<br>✅ Editing a service title updates `/services` at once; the API's signed webhook reached `/api/revalidate` (200, tag `services`).<br>✅ Reordering header links changes the public header.<br>✅ Editing the Kidswear tagline and adding the style "Organic sleepsuit" both show on `/products/kidswear`.<br>✅ Settings: an invalid phone number shows an error on that phone with the values kept; a valid save updates `/contact` (hours, phone).<br>✅ The settings, category and users screens show no dev-overlay issues. |
| `apps/api`: unit tests | ✅ 65 / 65 (incl. 2 new for the revalidation settings) |
| `apps/api`: e2e (stand-in, `DATABASE_POOL_MAX=1`) | ✅ **80 / 81**, incl. 14 new content tests: public reads, permission checks, CRUD, validation, ordering, stats groups, navigation, settings, catalog flow, and webhook signature against a local HTTP receiver. The one failure is the PostgreSQL 18 version check on the 17.5 stand-in, as in Phases 4–6. |
| `apps/api`: lint · typecheck · `openapi:export` | ✅ clean; 75 paths; export is deterministic (same hash on re-run) |
| **Not browser-tested:** collection create/delete through the admin UI, gallery add/remove, the Editor role's sidebar, the dashboard refresh button | Covered at API level by the e2e tests; the browser pane stopped rendering during the session |
| **Not run:** PostgreSQL 18, Docker images, GitHub Actions | ⏳ blocked by the GitHub billing lock |

---

## 3. Found during testing (and what was done)

1. **The API refused to start with `REVALIDATE_URL=`** (empty value, as in `.env.example` when disabled): "Invalid URL". Empty strings are now treated as unset for the optional revalidation settings.
2. **OpenAPI export crashed** ("Transforms cannot be represented in JSON Schema") because response views reuse request fields that trim or convert values. The document generator now falls back to the input side of such schemas. The documented types are unchanged.
3. **Admin pages flagged by the dev overlay** ("`Date.now()` while prerendering" on settings, catalog and users). Every admin screen reads the session, so it can never be an instant static shell. As the Next.js guide recommends for session-reading routes, the panel layout sets `export const instant = false`. The overlay is clean afterwards.
4. **The sign-in page's loading placeholder was a working form**, so anything typed before the real form arrived was lost. It is now a non-interactive skeleton.
5. **Image-picker radio buttons announced their UUIDs** to screen readers; they now use the image's alt text.
6. **E2E tests empty the database they are pointed at** (known since Phase 6). Running them against the local stand-in removed the admin accounts again; the content was re-imported by the tests. Recreate a local admin with `npm run admin:create` before signing in.

---

## 4. Choices and changes from the Phase 2 design (and why)

| Phase 2 said | Phase 7 did | Reason |
|---|---|---|
| `app/api/revalidate/route.ts` in Phase 10 | Built now | Content editing is only useful once the public site refreshes; the design's §17 already lists webhook revalidation under Phase 7. |
| Loaders in `lib/api/` | `lib/content/loaders.ts` | Keeps the generated client separate from page-shaped data. |
| `generateStaticParams` for categories | Removed; category pages are partial prerenders filled at request time | D14: the build must not need the API. Pages are still cached and served as fast as static ones. |
| Collections as separate modules | One generic module + 11 definitions | Same behaviour for every list with a tenth of the code. Adding a collection is one definition. |
| Media upload with the content screens | Pick from the existing library only | Upload, resizing and storage are Phase 9. |
| — | `export const instant = false` on the admin panel | See §3.3. |
| — | Empty `REVALIDATE_URL` / `REVALIDATE_SECRET` count as unset | See §3.1. |

---

## 5. Files

**Created (API)**

```
apps/api/src/common/content/{schemas,ordering}.ts
apps/api/src/infrastructure/revalidation/revalidation.{service,controller,module}.ts
apps/api/src/modules/media/{media-view,media.service,media.errors,media.controller,media.module}.ts
apps/api/src/modules/settings/settings.{schemas,service,controller,module}.ts
apps/api/src/modules/navigation/navigation.{schemas,service,controller,module}.ts
apps/api/src/modules/collections/{collection.definition,collections.definitions,collection.service,collection.controller.factory,collections.module}.ts
apps/api/src/modules/catalog/catalog.{schemas,service,controller,module}.ts
apps/api/test/content.e2e-spec.ts
```

**Created (web)**

```
apps/web/app/api/revalidate/route.ts
apps/web/lib/content/loaders.ts
apps/web/lib/icons.ts
apps/web/lib/admin/{content-config,content-forms,content-actions,site-actions,media}.ts
apps/web/components/layout/site-chrome.tsx
apps/web/components/admin/{fields,collection-form,row-actions,delete-button,site-forms}.tsx
apps/web/app/(admin)/admin/(panel)/content/{page.tsx,[key]/page.tsx,[key]/new/page.tsx,[key]/[id]/page.tsx}
apps/web/app/(admin)/admin/(panel)/navigation/page.tsx
apps/web/app/(admin)/admin/(panel)/settings/page.tsx
apps/web/app/(admin)/admin/(panel)/catalog/{page.tsx,new/page.tsx,[id]/page.tsx,[id]/styles/new/page.tsx,[id]/styles/[styleId]/page.tsx}
docs/backend/07-content.md
```

**Deleted:** `apps/web/lib/catalog.ts`.

**Modified**

| File | Change |
|---|---|
| `apps/api/src/app.module.ts` | New modules |
| `apps/api/src/config/env.schema.ts` (+ spec), `.env.example`, `.env.test.example` | `REVALIDATE_URL`, `REVALIDATE_SECRET`, `MEDIA_PUBLIC_BASE_URL` |
| `apps/api/src/bootstrap/openapi.ts` | Schema converter fallback (§3.2) |
| `apps/api/openapi.json`, `apps/web/lib/api/schema.d.ts` | Regenerated |
| `apps/web/lib/api/client.ts` | `publicGet()` for cached public reads |
| `apps/web/lib/content.ts`, `lib/site.ts`, `lib/seo.ts` | Data moved to the API; unused Organization JSON-LD helper removed |
| `apps/web/app/(site)/**` | Pages read the loaders inside Suspense sections |
| `apps/web/components/layout/*`, `components/sections/blocks.tsx`, `components/collections/category-card.tsx` | Take data as props |
| `apps/web/app/(admin)/admin/(panel)/{layout,page}.tsx`, `components/admin/sidebar-nav.tsx`, `login/page.tsx` | New sidebar entries, dashboard "Website" card, `instant = false`, login skeleton |
| `apps/web/.env.example`, READMEs | New settings and how content is edited now |

**Database changes:** none (Phase 4 schema used as designed).

---

## 6. Known limitations

- **API down with a cold cache:** a page section whose data is not cached shows the site's error page. Cached content keeps being served while the API is down. Phase 11 handles change resilience.
- Page `<title>`/description on `/contact` and `/managing-director` still use the defaults in `lib/site.ts`; page SEO becomes editable in Phase 8.
- Webhook retries live in memory; a webhook pending during an API restart is lost. The content then refreshes within the `cacheLife` window, or right away with **Refresh the whole website**.
- No image upload yet (Phase 9); the pickers list the existing library.
- Delete confirmations use the browser's dialog (styled dialog in Phase 8, with the user-delete one).

## 7. Actions for you

1. **Approve Phase 7.**
2. In production (Phase 14), set the **same** `REVALIDATE_SECRET` (≥ 32 random characters) on the API and the web app, and `REVALIDATE_URL=http://web:3000/api/revalidate` on the API.
3. Review the content in **Admin → Website content** and **Site settings**. The figures, testimonials and certifications are still the representative placeholders from the original site.
4. Still outstanding: the GitHub billing lock (CI), Docker Desktop (PostgreSQL 18 locally), and the stray files `D:\tmp_err.txt` and `D:\api-smoke.log`.

## 8. Recommended next phase

**Phase 8 — Design flexibility & modular content:** page records with ordered, typed sections (hero, text, stats band, CTA…), a section registry in the web app, page SEO fields, and import of the remaining page copy from `lib/content.ts`.
