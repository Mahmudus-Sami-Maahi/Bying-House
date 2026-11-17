#!/usr/bin/env node
/**
 * One-time extraction of the website's current content into
 * src/database/import/web-content.snapshot.ts (Phase 4).
 *
 * Reads apps/web/lib/{site,content,catalog,images}.ts directly (Node strips
 * the TypeScript types), and adds the few values that live inline in page
 * components (page SEO, footer menus, capacity figures, site keywords); those
 * are transcribed below with the file they come from.
 *
 * Run from apps/api (needs `npm install` in apps/web for lucide-react):
 *   node tools/extract-web-content.mjs
 *
 * The output is committed. The API image never needs apps/web.
 */
import { registerHooks } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const webLib = resolve(apiRoot, '../web/lib');
const outFile = resolve(apiRoot, 'src/database/import/web-content.snapshot.ts');

// The website imports siblings without an extension ("./images"); resolve them to .ts.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL?.endsWith('.ts')) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const load = (name) => import(pathToFileURL(resolve(webLib, `${name}.ts`)).href);
const { site, mapsQuery } = await load('site');
const { img } = await load('images');
const content = await load('content');
const { categories } = await load('catalog');

// --- Images -----------------------------------------------------------------
// Only images referenced by imported content are included. Alt text comes from
// the first place an image is used.
const idToKey = new Map(Object.entries(img).map(([key, id]) => [id, key]));
const images = {};
function useImage(photoId, alt) {
  const key = idToKey.get(photoId);
  if (!key) throw new Error(`Unknown photo id ${photoId}`);
  images[key] ??= { url: `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&q=80`, alt };
  return key;
}

/** Lucide component → kebab-case icon key ("SearchCheck" → "search-check"). */
function iconKey(icon) {
  const name = icon?.displayName;
  if (!name) throw new Error('Icon without displayName');
  return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').toLowerCase();
}

// --- Settings -----------------------------------------------------------------
// Transcribed from apps/web/app/layout.tsx (defaultTitle, keywords).
const defaultSeoTitle = `${site.name} — Garments Buying House & Apparel Sourcing in Bangladesh`;
const seoKeywords = [
  'garments buying house',
  'buying house Bangladesh',
  'apparel sourcing Bangladesh',
  'clothing manufacturer Bangladesh',
  'private label clothing',
  'OEM apparel manufacturing',
  'knitwear sourcing',
  'denim manufacturing',
  'garment sourcing agent Dhaka',
];

const settings = {
  siteName: site.name,
  shortName: site.shortName,
  legalName: site.legalName,
  tagline: site.tagline,
  description: site.description,
  primaryEmail: site.email,
  secondaryEmail: site.altEmail,
  whatsappNumber: site.whatsapp,
  addressLine1: site.address.lines[0],
  addressLine2: site.address.lines[1],
  city: site.address.city,
  postalCode: site.address.postalCode,
  country: site.address.country,
  countryCode: site.address.countryCode,
  mapQuery: decodeURIComponent(mapsQuery),
  businessHours: site.hours,
  defaultSeoTitle,
  defaultSeoDescription: site.description,
  seoKeywords,
  phones: site.phones.map((p) => ({ display: p.display, e164: p.tel })),
};

// --- Navigation ---------------------------------------------------------------
const toNavItem = (item) => ({
  label: item.label,
  ...(item.href ? { href: item.href } : {}),
  ...(item.description ? { description: item.description } : {}),
  ...(item.children ? { children: item.children.map(toNavItem) } : {}),
});
const navigation = {
  header: content.nav.map(toNavItem),
  // Transcribed from apps/web/components/layout/site-footer.tsx.
  footer_company: [
    { label: 'About Us', href: '/about' },
    { label: 'Managing Director', href: '/managing-director' },
    { label: 'Sustainability', href: '/sustainability' },
    { label: 'Global Partnerships', href: '/partnerships' },
    { label: 'Contact', href: '/contact' },
  ],
  footer_expertise: [
    { label: 'Services', href: '/services' },
    { label: 'Design & Development', href: '/custom-design' },
    { label: 'Manufacturing & Quality', href: '/manufacturing' },
    { label: 'Request a Sample', href: '/contact?type=sample' },
    { label: 'Request a Quotation', href: '/contact?type=quotation' },
  ],
};

// --- Catalog --------------------------------------------------------------------
const catalog = categories.map((c) => ({
  slug: c.slug,
  name: c.name,
  shortName: c.short,
  tagline: c.tagline,
  description: c.description,
  cover: useImage(c.cover, `${c.name} collection`),
  gallery: [],
  fabrics: [...c.fabrics],
  finishes: [...c.finishes],
  moq: c.moq,
  leadTime: c.leadTime,
  sizes: c.sizes,
  // Same text as generateMetadata in apps/web/app/products/[slug]/page.tsx.
  seoTitle: `${c.name} Manufacturer & Sourcing in Bangladesh`,
  seoDescription: `${c.description} MOQ ${c.moq}, lead time ${c.leadTime}.`,
  styles: c.styles.map((s) => ({ name: s.name, image: useImage(s.image, s.name), fabric: s.fabric, detail: s.detail })),
}));
// Gallery second, so covers and styles give images their (more specific) alt text first.
categories.forEach((c, i) => {
  catalog[i].gallery = c.gallery.map((id) => useImage(id, `${c.name}: sample garment`));
});

// --- Pages (SEO) ------------------------------------------------------------------
// Transcribed from `export const metadata = pageMetadata({...})` in each apps/web/app/*/page.tsx.
const pages = [
  { slug: 'home', title: 'Home', seoTitle: defaultSeoTitle, seoDescription: site.description },
  {
    slug: 'about',
    title: 'About Us',
    seoDescription: `Learn about ${site.name}, a Dhaka-based garments buying house: our history, mission, vision, values and why international brands choose us as their sourcing partner.`,
    ogImage: useImage(img.factoryFloor, 'Garment factory floor in Bangladesh'),
  },
  {
    slug: 'managing-director',
    title: `${site.md.name}, Managing Director`,
    seoDescription: `A message from ${site.md.name} (${site.md.nickname}), Managing Director of ${site.name}, on leadership, quality and the future of international apparel sourcing from Bangladesh.`,
    ogImage: useImage(img.sewingFactory, 'Sewing line in a garment factory'),
  },
  {
    slug: 'services',
    title: 'Services',
    seoDescription:
      'End-to-end garment sourcing services: apparel sourcing, manufacturing coordination, design, product development, fabric sourcing, sampling, merchandising, production management, QA, compliance and shipping.',
    ogImage: useImage(img.sewingMan, 'Garment worker at a sewing machine'),
  },
  {
    slug: 'products',
    title: 'Products & Apparel Collections',
    seoDescription:
      'Explore apparel we source and manufacture in Bangladesh: T-shirts, polos, shirts, knitwear, wovens, denim, outerwear, sweaters, hoodies, trousers, activewear, kidswear and fashion wear.',
    ogImage: useImage(img.rackShowroom, 'Clothing rack in a showroom'),
  },
  {
    slug: 'custom-design',
    title: 'Custom Design & Development',
    seoDescription:
      'Custom apparel design, fashion concept development, fabric and colour selection, print and embroidery, tech packs, sampling and private-label / OEM clothing solutions.',
    ogImage: useImage(img.rackStudio, 'Clothing rack in a design studio'),
  },
  {
    slug: 'manufacturing',
    title: 'Manufacturing & Quality',
    seoDescription:
      'Manufacturing capabilities, factory network, production capacity, quality inspection, QA standards, certifications and ethical manufacturing practices at MetaMax Fashions.',
    ogImage: useImage(img.factoryFloor, 'Garment factory floor in Bangladesh'),
  },
  {
    slug: 'sustainability',
    title: 'Sustainability',
    seoDescription:
      'Responsible sourcing, sustainable fabrics, eco-conscious production, ethical labour practices and environmental responsibility at MetaMax Fashions.',
    ogImage: useImage(img.whiteTextile, 'White cotton textile'),
  },
  {
    slug: 'partnerships',
    title: 'Global Partnerships',
    seoDescription:
      'Partner with MetaMax Fashions: international buyers, sourcing offices, private label and OEM programmes, worldwide shipment coordination and long-term B2B collaboration.',
    ogImage: useImage(img.port, 'Container port'),
  },
  {
    slug: 'contact',
    title: 'Contact & Inquiry',
    seoDescription: `Request a quotation, request a sample or start a sourcing partnership with ${site.name}. Email ${site.email}, call ${site.phones[0].display} or message us on WhatsApp.`,
    ogImage: useImage(img.shirtsTable, 'Shirts laid out on a table'),
  },
];

// --- Collections -------------------------------------------------------------------
const stats = [
  ...content.stats.map((s) => ({
    group: 'HEADLINE',
    value: s.value,
    decimals: s.decimals ?? 0,
    suffix: s.suffix,
    label: s.label,
    detail: s.detail,
  })),
  // Transcribed from `const capacity` in apps/web/app/manufacturing/page.tsx.
  ...[
    { value: 40, suffix: '+', label: 'Partner factories' },
    { value: 250, suffix: 'K+', label: 'Pieces per month capacity' },
    { value: 600, suffix: '+', label: 'Sewing lines across the network' },
    { value: 30, suffix: '+', label: 'In-house QA & merchandising staff' },
  ].map((s) => ({ group: 'CAPACITY', decimals: 0, ...s })),
];

const iconItem = (item) => ({ iconKey: iconKey(item.icon), title: item.title, body: item.body });

const snapshot = {
  formatVersion: 1,
  images,
  settings,
  navigation,
  pages,
  categories: catalog,
  services: content.services.map((s) => ({ slug: s.slug, ...iconItem(s), points: [...s.points] })),
  testimonials: content.testimonials.map((t) => ({ quote: t.quote, authorRole: t.name, company: t.company })),
  stats,
  certifications: content.standards.map((s) => ({ name: s.name, note: s.note })),
  markets: [...content.markets],
  processSteps: content.process.map((s) => ({ title: s.title, body: s.body })),
  qualitySteps: content.qualitySteps.map((s) => ({ title: s.title, body: s.body })),
  capabilities: content.manufacturing.map(iconItem),
  sustainabilityPillars: content.sustainability.map((p) => ({ ...iconItem(p), image: useImage(p.image, p.title) })),
  values: content.values.map(iconItem),
  team: [
    {
      name: site.md.name,
      nickname: site.md.nickname,
      jobTitle: site.md.title,
      email: site.md.email,
      isFeatured: true,
    },
  ],
};

const header = `/*
 * GENERATED by tools/extract-web-content.mjs from apps/web — do not edit by hand.
 * One-time snapshot of the website's content for the content import (Phase 4).
 */
import type { WebContentSnapshot } from './web-content.schema.js';

export const webContentSnapshot = `;
writeFileSync(outFile, `${header}${JSON.stringify(snapshot, null, 2)} satisfies WebContentSnapshot;\n`, 'utf8');
console.log(`Wrote ${outFile} (${Object.keys(images).length} images, ${catalog.length} categories)`);
