# Phase 8 — Design Flexibility & Modular Content

| | |
|---|---|
| Phase | 8 of 16 |
| Date | 2026-11-22 |
| Status | Delivered — awaiting approval. Pages, the section editor and publishing were exercised in a browser against the real API; the API side still awaits its first PostgreSQL 18 run (CI blocked by the GitHub billing lock). |
| Design followed | [02-architecture.md §10.1–10.4, D12](02-architecture.md#103-section-system) |

---

## 1. What was built

Every public page is now an ordered list of **typed sections** stored in the database (D12). All the copy and images that were written into the page files are editable in the admin panel. Each page's title, search description and sharing image are editable too.

### API (`apps/api`)

| Area | Endpoints | Permission |
|---|---|---|
| Section types | `GET /admin/section-types`: the supported types with their fields; drives the admin editor | `content.write` |
| Pages | `GET /admin/pages` · `GET/PATCH /admin/pages/{id}` (title, SEO title and description, sharing image) | `content.write` |
| Publishing | `POST /admin/pages/{id}/publish` · `POST /admin/pages/{id}/unpublish` (an unpublished page answers 404) | `content.publish` |
| Sections | `POST /admin/pages/{id}/sections` (optionally `afterId` to insert in place) · `PATCH/DELETE /admin/sections/{id}` · `PUT /admin/pages/{id}/sections/order` | `content.write` |
| Public | `GET /public/pages/{slug}`: published page, visible sections in order, image ids resolved to `{ url, alt }`. `GET /public/pages`: published pages for the sitemap | public |

- **28 section types** (`src/modules/pages/section-types.ts`) cover every section the site had: `hero`, `split` (image and text), `feature_list`, `numbered_cards`, `stats`, `testimonials`, `gallery`, `palette`, `cta`, `rich_text` and more.
  - A type is a **content shape**, not a visual component (design §10.3). Presentation choices (background, layout, image side) are fields with a fixed list of options.
- **One field description per type** drives both:
  - the **validation** of the section data (Zod schema built from the fields), and
  - the **admin form** (the same list is served by `GET /admin/section-types`).
  
  A field cannot be validated one way and edited another. Adding an optional field to a type needs no admin change.
- **Validation** (422 `VALIDATION_FAILED`):
  - Errors point at the exact field: `data.items.2.title`.
  - Links must be a site path, an `#anchor`, `https://`, `mailto:` or `tel:`. `javascript:`, `http:` and `//host` are refused.
  - Colours must be `#rrggbb`.
  - Every image id must exist in the media library.
  - Unknown fields are dropped. Defaults are filled in.
- **Shared lists are referenced, not copied** (design §10.3). Examples:
  - A `stats` section stores which figures group to show.
  - A `split` section can list the company values or quality steps.
  - A `feature_list` can show the manufacturing capabilities.
  
  An edit in Website content therefore still updates every page that shows it.
- **Resilience:** a stored section with an unknown type or data that no longer validates is **skipped and logged** by the public endpoint. It never fails the page (e2e test).
- **Schema versions:** each section stores `schema_version` (1). The rules for evolving a type are written at the top of `section-types.ts`.
- **Audit and cache:** every write records an audit entry (`page.update`, `page.publish`, `page.section.create|update|delete|reorder`) and notifies the website (`page:{slug}`; `sitemap` on publish changes).
- **Privacy page** (Phase 1 Q11): a `/privacy` page row is created as a **draft** with a heading outline and placeholder text, waiting for MetaMax's wording.
- **Section import** (`npm run db:import-sections`, also run by `db:import-content`):
  - Turns the copy from the old page files (`page-sections.snapshot.ts`) into sections.
  - Matches images to the media library by URL, or adds them.
  - Publishes the filled pages.
  - Only fills pages that have **no** sections, so it is safe to run on every deploy and never overwrites edits.

### Website (`apps/web`)

| Area | Result |
|---|---|
| Section registry | `components/page-sections/page-view.tsx` maps each type to a component (design §10.3). The components are the page code from before, moved and fed by section data, so the pages look as they did. Unknown types are skipped with a warning. |
| Page routes | Every public page file is now a few lines: `generateMetadata` from the CMS plus `<PageView slug="…" />`. Services and products keep their structured-data lists. |
| Placeholders | Section text may contain `{company}`, `{categoryCount}`, `{categoryCountWord}` ("Twelve") and `{mdName}`, filled from settings, the catalog and the team. "Twelve categories" therefore follows the catalog, and renaming the company updates every page. |
| Anchors | Each section is wrapped in an element whose id is its key, so `/about#story` works and the home hero's "Scroll" cue targets the next section. |
| Metadata | Title, description, canonical URL and sharing image come from the page record. The home page keeps its full title. |
| Sitemap | Lists the published pages (with their last update) and the published categories. A draft page is left out. |
| Privacy link | The inquiry form's consent sentence links to the privacy policy **only when that page is published**. |
| Removed | `lib/content.ts` and `lib/images.ts`; `lib/site.ts` keeps only build-time defaults (name, URL, default description). |
| Admin: Pages | List of pages with status and section count. Per page:<br>• sections in order with move up/down, hide/show, edit, delete;<br>• "Add a section" (choose type and position);<br>• search title, description and sharing image;<br>• publish / unpublish (`content.publish` only). |
| Admin: section editor | Generated from the type's fields:<br>• text and multi-paragraph boxes, icon and image pickers, colour picker, choices;<br>• repeatable groups (slides, cards, stages…) with add, remove and reorder.<br>After a failed save, every value and error stays on the row it belongs to, even if rows were moved since. |
| Admin: delete dialogs | The browser's confirm box is replaced by a styled dialog (native `<dialog>`: focus stays inside, Esc cancels) for every delete, including deleting an admin user (Phase 6 carry-forward). |

---

## 2. Tests executed (actually run, 2026-11-22, Windows 11, Node 26.8.1)

| Check | Result |
|---|---|
| `apps/web`: `npm run lint` · `npm run typecheck` | ✅ clean |
| `apps/web`: `npm run build` **with the API stopped** | ✅ 42 pages. Public pages, including `/privacy`, are partial prerenders. |
| Public pages, real API (HTML check of every page) | ✅ All 10 published pages render every section in order, with the expected copy (e.g. "Twelve categories", palette colours, factory regions, MD name filled into the about page). The draft `/privacy` shows the not-found page with `noindex`. |
| **Browser, admin against the real API** | ✅ Pages list.<br>✅ Edited the home "Who we are" title and gold words; the live page showed it on the next request after the background refresh.<br>✅ Showcase stages: moved one, blanked a title → error on that field, other values kept; after another move the values followed their rows; fixed and saved; live order correct.<br>✅ Added a section after "story" on About (key `statement` given automatically), hid it (gone from the live page), moved it, deleted it.<br>✅ Published the privacy page (live, consent link and sitemap entry appeared), then unpublished it again.<br>✅ No issues in the Next.js dev overlay. |
| `apps/api`: unit tests | ✅ 75 / 75 (10 new: field validation, link and colour rules, image paths, and the import snapshot: valid, nothing silently dropped, keys the database accepts) |
| `apps/api`: e2e (stand-in, `DATABASE_POOL_MAX=1`) | ✅ **88 / 89**, including 8 new page tests:<br>• the import fills each page once and keeps privacy a draft;<br>• one-request pages with images resolved;<br>• permissions;<br>• per-type validation paths, unknown type, missing image and duplicate key;<br>• insert after a section, hide, reorder (and 409 on a stale list), delete, audit entries;<br>• defaults filled and unknown fields dropped;<br>• a broken or unknown stored section is skipped, not fatal;<br>• SEO update;<br>• publish/unpublish rights and webhook tags.<br>The 1 failure is the PostgreSQL 18 version check on the 17.5 stand-in, as in Phases 4–7. |
| `apps/api`: lint · typecheck · `openapi:export` | ✅ clean; export deterministic |
| **Not run:** PostgreSQL 18, Docker images, GitHub Actions | ⏳ blocked by the GitHub billing lock |

---

## 3. Found during testing (and what was done)

1. **Section keys:** the database (Phase 4) allows only `snake_case` keys (`page_section_key_format_chk`). The first import used hyphens and was refused by that constraint. Keys now use underscores everywhere (API validation, automatic keys, import), and a unit test checks every imported key.
2. **The privacy page was public right after seeding,** because seeded pages start published (they were live routes). Seed rows can now be marked as drafts; `privacy` is.
3. **List rows in the section editor:**
   - After a failed save, values were echoed back by row number. A row moved afterwards took on another row's text.
   - After a successful save, list rows kept their pre-save data.
   
   Each row now carries a stable id that maps echoed values and errors to it, and the list reloads from the saved data after each save. Retested in the browser.
4. **Stale cache on the first view after an edit:** the webhook marks a page stale and the first visitor triggers the refresh (the Phase 7 design, `revalidateTag(…, "max")`). The editor's own session sees the change at once (`updateTag`).
5. **Gaps in section positions after a delete** are harmless (only the order matters). The next reorder renumbers them; no compaction step is needed.
6. **E2E tests empty the database** they run against (as before). The local admin must be recreated afterwards with `npm run admin:create`.

---

## 4. Choices and changes from the Phase 2 design (and why)

| Phase 2 said | Phase 8 did | Reason |
|---|---|---|
| ~18 initial section types | 28 | One per distinct section of today's pages, so nothing was lost or redesigned in the move. |
| Section DTOs per type | One field list per type → Zod schema **and** admin form | Single source of truth (Zod amendment from Phase 3). |
| `GET /public/pages/{slug}` resolves all references | It resolves **images**. Shared lists (values, figures, categories…) are read by the website through the existing cached loaders. | Each list keeps its own cache tag, so editing a value refreshes exactly the pages that show values. The API stays free of presentation decisions. |
| Section `key` like `hero`, `overview` | Same, `snake_case` | Database constraint (§3.1). |
| — | Text placeholders `{company}`, `{categoryCount}`, `{categoryCountWord}`, `{mdName}` | Design §10.4 asked for `{count}`; the others keep facts in one place. |
| — | `db:import-sections` as a separate, repeatable script | Existing databases (with Phase 7 content) get their sections without re-importing everything. |
| — | Styled confirmation dialog | Phase 6 carry-forward. |

---

## 5. Files

**Created (API)**

```
apps/api/src/modules/pages/{section-fields,section-types,pages.schemas,pages.service,pages.controller,pages.module}.ts
apps/api/src/modules/pages/section-types.spec.ts
apps/api/src/database/import/{page-sections.snapshot,import-page-sections}.ts
apps/api/src/scripts/import-sections.ts
apps/api/test/pages.e2e-spec.ts
```

**Created (web)**

```
apps/web/components/page-sections/{shared,hero,content-sections,collection-sections,page-view}.tsx
apps/web/app/(site)/privacy/page.tsx
apps/web/app/(admin)/admin/(panel)/pages/{page.tsx,[id]/page.tsx,[id]/sections/new/page.tsx,[id]/sections/[sectionId]/page.tsx}
apps/web/components/admin/{section-form,page-forms,confirm-submit}.tsx
apps/web/lib/admin/{page-actions,section-forms,section-types}.ts
docs/backend/08-sections.md
```

**Deleted:** `apps/web/lib/content.ts`, `apps/web/lib/images.ts`.

**Modified**

| File | Change |
|---|---|
| `apps/api/src/app.module.ts` | Pages module |
| `apps/api/src/database/seed/reference-{data,seed}.ts` | `privacy` page (draft) |
| `apps/api/src/scripts/import-content.ts`, `package.json` | Sections after the content import; `db:import-sections` |
| `apps/api/openapi.json`, `apps/web/lib/api/schema.d.ts` | Regenerated |
| `apps/web/app/(site)/**/page.tsx` | Render `<PageView>`; metadata from the CMS |
| `apps/web/app/sitemap.ts` | Published pages from the API |
| `apps/web/lib/content/loaders.ts` | `getPage`, `findPage`, `getPublishedPages` |
| `apps/web/lib/site.ts`, `lib/seo.ts` | Build-time defaults only |
| `apps/web/components/sections/blocks.tsx`, `components/home/design-showcase.tsx` | Take their text and stages as props |
| `apps/web/components/forms/inquiry-form.tsx` | Privacy link when published |
| `apps/web/components/admin/{delete-button,user-danger-forms,sidebar-nav}.tsx`, `(panel)/{layout,page}.tsx` | Styled dialog; Pages in the sidebar and dashboard |
| READMEs, `docs/backend/PROGRESS.md`, `02-architecture.md` | Docs |

**Database changes:** none (Phase 4 `page` / `page_section` tables used as designed). New rows only: the `privacy` page and the sections.

---

## 6. Known limitations

- **Small visual differences** from before:
  - Link buttons always carry an arrow (two buttons gained or changed one).
  - A few sections use a uniform vertical spacing (1 rem difference at most on large screens).
  - The page hero now streams in with the rest of the page instead of being part of the static shell. The content is still in the first HTML response; a dark placeholder of the same size shows for a moment on a cold cache.
- New pages with new URLs cannot be created (out of scope for v1, design §10.3). The privacy page was added by the seed.
- Image pickers list the 100 newest images; uploading arrives in Phase 9.
- A draft page answers with the not-found page but HTTP 200 (the soft-404 already noted for unknown categories; Phase 10 decision).
- No revision history or "undo" for section edits (design §10.2). The audit log keeps the deleted section's data.

## 7. Actions for you

1. **Approve Phase 8.**
2. Supply the **privacy policy** wording, then edit **Admin → Pages → Privacy Policy** and publish it. The contact form then links to it automatically.
3. Review the page copy in **Admin → Pages**. The figures, testimonials and certifications are still the representative placeholders.
4. On existing databases, run `npm run db:import-sections` once (new installs get it from `db:import-content`).
5. Still outstanding: the GitHub billing lock (CI), Docker Desktop (PostgreSQL 18 locally), and the stray files `D:\tmp_err.txt` and `D:\api-smoke.log`.

## 8. Recommended next phase

**Phase 9 — Media & file management:**
- uploads with validation and resizing;
- the media library screen (alt text, usage, safe delete);
- `photo()` turned into a media resolver;
- converting the Unsplash references into managed assets.
