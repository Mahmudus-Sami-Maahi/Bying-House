# MetaMax Fashions — website

Corporate website for **MetaMax Fashions**, a garments buying house in Dhaka, Bangladesh.
Built with Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS v4, Framer Motion and Lucide icons.

## Getting started

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # production build
npm run lint
```

Set `NEXT_PUBLIC_SITE_URL` (e.g. `https://www.metamaxfashions.com`) in production so canonical URLs, the sitemap and structured data use the live domain.

## Admin panel (`/admin`)

The admin panel lives in the same Next.js app under the `(admin)` route group, with its own root layout. It never talks to the database: every read and write goes to the API (`apps/api`) from the server (Server Components and Server Actions), using a typed client generated from the API's OpenAPI document.

```bash
cp .env.example .env.local      # API_INTERNAL_URL, INTERNAL_API_KEY, REVALIDATE_SECRET (same values as apps/api/.env)
npm run api:types               # regenerate lib/api/schema.d.ts after the API's openapi.json changes (CI checks it)
npm run typecheck
```

| Piece | Where |
| --- | --- |
| Typed API client, forwarded visitor IP / user agent | `lib/api/client.ts` |
| Session cookie, `requireAdmin()`, permission helpers | `lib/admin/session.ts` |
| Server Actions (sign-in, sign-out, password, users) | `lib/admin/actions.ts` |
| Server Actions (content collections · settings, navigation, catalog) | `lib/admin/content-actions.ts` · `lib/admin/site-actions.ts` |
| Content screens configuration (fields per collection) | `lib/admin/content-config.ts` |
| Public data loaders (cached, tagged) | `lib/content/loaders.ts` |
| Page sections: type → component registry | `components/page-sections/page-view.tsx` |
| Section editor (generated from the API's section types) | `components/admin/section-form.tsx`, `lib/admin/page-actions.ts` |
| Revalidation webhook from the API | `app/api/revalidate/route.ts` |
| Error handling: per-section boundaries, site-wide error page, last good copy of public data when the API is down (`API_SNAPSHOT_DIR`) | `components/section-boundary.tsx`, `app/global-error.tsx`, `lib/api/last-good.ts` |
| Inquiry inbox and CSV export | `app/(admin)/admin/(panel)/inquiries/**`, `app/(admin)/admin/inquiries/export/route.ts` |
| Media library, streamed upload, uploaded files | `app/(admin)/admin/(panel)/media/**`, `app/(admin)/admin/media/upload/route.ts`, `app/media/[...key]/route.ts` |
| Optimistic redirects (`/admin/*` without a cookie → login); real 404s for unknown categories and unpublished pages | `proxy.ts` |
| Screens: login, dashboard, my account, admin users, inquiries, pages, website content, navigation, media library, catalog, site settings | `app/(admin)/admin/**` |
| Shared admin UI | `components/admin/**` |

Sign-in needs an admin account; create the first one with `npm run admin:create` in `apps/api`. The session cookie is `__Host-mmf_admin` on HTTPS and `mmf_admin` on plain `http://localhost`.

## Where to edit content

Most content is edited in the admin panel and stored by the API; the site reads it through `lib/content/loaders.ts` (cached with `"use cache"`, refreshed by the API's signed webhook to `/api/revalidate`).

| What | Where |
| --- | --- |
| Company contacts, address, hours, WhatsApp, default SEO | Admin → Site settings |
| Managing Director (name, title, email, portrait) | Admin → Website content → Team (featured member) |
| Header and footer links | Admin → Navigation |
| Services, figures, testimonials, certifications, markets, process, quality, capabilities, sustainability, values, team | Admin → Website content |
| Apparel categories, styles, galleries, MOQ & lead times | Admin → Catalog |
| Every page's sections (texts, images, order, visibility), page titles, search descriptions and sharing images | Admin → Pages |
| Site name, URL, default page metadata (build-time) | `lib/site.ts` |
| Photos (upload, describe, see where used, delete) | Admin → Media library |
| Colours, fonts and design tokens | `app/globals.css` |

Public pages need the API at request time (`API_INTERNAL_URL`); `npm run build` does not.

## Before launch — please review

- **Placeholder figures**: statistics (factories, pieces per year, markets, capacity), testimonials (anonymised), and the certification list are representative. Replace them with verified MetaMax data in Admin → Website content.
- **Managing Director**: set the official portrait and details in Admin → Website content → Team (the featured member; image upload arrives in Phase 9); review the leadership message in Admin → Pages → Managing Director.
- **Logo**: `components/brand/logo.tsx` and `app/icon.svg` are an SVG redraw of the business-card monogram — swap in the official vector logo when available.
- **Inquiry e-mails**: the form sends to the API, which stores the inquiry and e-mails your team and the buyer. Set the SMTP mailbox and `INQUIRY_NOTIFY_TO` on the API before launch.
- **Photography**: stock images from Unsplash; replacing them with your own factory and product photos (Admin → Media library) will strengthen credibility. The library can also copy the Unsplash photos onto your own server.

## Structure

```
app/(site)/          public routes (home, about, managing-director, services, products/[slug],
                     custom-design, manufacturing, sustainability, partnerships, contact)
app/(admin)/admin/   admin panel (login, dashboard, profile, users, pages, content, navigation, catalog, settings) with its own root layout
app/api/revalidate/  signed cache-revalidation webhook from the API
app/media/           uploaded images (streams from the API; Nginx serves them directly in production)
app/global-not-found.tsx  404 for URLs outside both groups
components/admin/    admin shell, forms and UI primitives
components/motion/   reveal, animated headings, parallax, counters, slideshow, carousel, intro
components/page-sections/ one component per CMS section type (registry in page-view.tsx)
components/sections/ page hero and shared section blocks
components/forms/    inquiry form + accessible field helpers
lib/                 API client, content loaders, admin helpers, SEO helpers, validation
```
