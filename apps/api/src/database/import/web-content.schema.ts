import { z } from 'zod';

/**
 * Shape of the website-content snapshot (web-content.snapshot.ts).
 *
 * The snapshot is extracted once from apps/web (tools/extract-web-content.mjs)
 * so the API never imports website code. The importer validates it with this
 * schema before writing anything, so a bad extraction fails loudly instead of
 * producing half-imported content.
 */

const text = (max: number) => z.string().trim().min(1).max(max);
const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be a lowercase-hyphen slug');
const iconKey = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be a lowercase-hyphen icon key');
/** Key into `images`. */
const imageRef = z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/);
const href = z
  .string()
  .regex(/^(\/|https:\/\/)/, 'must be a site path or https URL')
  .max(500);

const navItem = z.object({
  label: text(80),
  href: href.optional(),
  description: text(200).optional(),
  get children() {
    return z.array(navItem).optional();
  },
});
export type SnapshotNavItem = z.infer<typeof navItem>;

const iconItem = z.object({ iconKey, title: text(120), body: text(1000) });
const step = z.object({ title: text(120), body: text(1000) });

export const webContentSnapshotSchema = z
  .object({
    formatVersion: z.literal(1),
    images: z.record(
      imageRef,
      z.object({
        url: z.url({ protocol: /^https$/ }).max(2048),
        alt: text(300),
      }),
    ),
    settings: z.object({
      siteName: text(120),
      shortName: text(60),
      legalName: text(160),
      tagline: text(255),
      description: text(1000),
      primaryEmail: z.email().max(254),
      secondaryEmail: z.email().max(254).optional(),
      whatsappNumber: z.string().regex(/^[1-9][0-9]{6,14}$/),
      addressLine1: text(200),
      addressLine2: text(200).optional(),
      city: text(100),
      postalCode: text(20).optional(),
      country: text(100),
      countryCode: z.string().regex(/^[A-Z]{2}$/),
      mapQuery: text(255).optional(),
      businessHours: text(255).optional(),
      defaultSeoTitle: text(160),
      defaultSeoDescription: text(320),
      seoKeywords: z.array(text(100)),
      phones: z
        .array(
          z.object({
            display: text(40),
            e164: z.string().regex(/^\+[1-9][0-9]{6,14}$/),
          }),
        )
        .min(1),
    }),
    navigation: z.record(
      z.string().regex(/^[a-z][a-z0-9_]*$/),
      z.array(navItem),
    ),
    pages: z.array(
      z.object({
        slug,
        title: text(160),
        seoTitle: text(160).optional(),
        seoDescription: text(320),
        ogImage: imageRef.optional(),
      }),
    ),
    categories: z.array(
      z.object({
        slug,
        name: text(120),
        shortName: text(60),
        tagline: text(255),
        description: text(2000),
        cover: imageRef,
        gallery: z.array(imageRef),
        fabrics: z.array(text(120)),
        finishes: z.array(text(120)),
        moq: text(80),
        leadTime: text(80),
        sizes: text(120),
        seoTitle: text(160),
        seoDescription: text(320),
        styles: z.array(
          z.object({
            name: text(120),
            image: imageRef,
            fabric: text(160),
            detail: text(255),
          }),
        ),
      }),
    ),
    services: z.array(iconItem.extend({ slug, points: z.array(text(200)) })),
    testimonials: z.array(
      z.object({
        quote: text(1000),
        authorRole: text(120),
        company: text(160),
      }),
    ),
    stats: z.array(
      z.object({
        group: z.enum(['HEADLINE', 'CAPACITY']),
        value: z.number().nonnegative(),
        decimals: z.number().int().min(0).max(2),
        suffix: z.string().max(8),
        label: text(120),
        detail: text(255).optional(),
      }),
    ),
    certifications: z.array(z.object({ name: text(120), note: text(255) })),
    markets: z.array(text(120)),
    processSteps: z.array(step),
    qualitySteps: z.array(step),
    capabilities: z.array(iconItem),
    sustainabilityPillars: z.array(iconItem.extend({ image: imageRef })),
    values: z.array(iconItem),
    team: z.array(
      z.object({
        name: text(120),
        nickname: text(60).optional(),
        jobTitle: text(120),
        email: z.email().max(254).optional(),
        isFeatured: z.boolean(),
      }),
    ),
  })
  .superRefine((snapshot, ctx) => {
    // Every image reference must exist in `images`.
    const known = new Set(Object.keys(snapshot.images));
    const check = (ref: string | undefined, path: (string | number)[]) => {
      if (ref !== undefined && !known.has(ref)) {
        ctx.addIssue({
          code: 'custom',
          message: `unknown image "${ref}"`,
          path,
        });
      }
    };
    snapshot.pages.forEach((page, i) =>
      check(page.ogImage, ['pages', i, 'ogImage']),
    );
    snapshot.categories.forEach((category, i) => {
      check(category.cover, ['categories', i, 'cover']);
      category.gallery.forEach((ref, j) =>
        check(ref, ['categories', i, 'gallery', j]),
      );
      category.styles.forEach((style, j) =>
        check(style.image, ['categories', i, 'styles', j, 'image']),
      );
    });
    snapshot.sustainabilityPillars.forEach((pillar, i) =>
      check(pillar.image, ['sustainabilityPillars', i, 'image']),
    );
  });

export type WebContentSnapshot = z.input<typeof webContentSnapshotSchema>;
export type ParsedWebContentSnapshot = z.output<
  typeof webContentSnapshotSchema
>;
