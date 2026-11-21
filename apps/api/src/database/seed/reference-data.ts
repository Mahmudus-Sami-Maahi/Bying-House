/**
 * Reference data that every environment needs (development, test, production).
 * Content (texts, images, catalog) is NOT here: it comes from the one-time
 * content import (src/database/import).
 */

export interface MenuDefinition {
  key: string;
  name: string;
}

/** Navigation menus used by the site layout. Items are added by the content import or the admin. */
export const SYSTEM_MENUS: readonly MenuDefinition[] = [
  { key: 'header', name: 'Header navigation' },
  { key: 'footer_company', name: 'Footer: Company' },
  { key: 'footer_expertise', name: 'Footer: Expertise' },
];

export interface PageDefinition {
  slug: string;
  path: string;
  title: string;
  /** New pages whose content is not final start as drafts (hidden until published). */
  draft?: boolean;
}

/** One row per existing public route. Category pages (/products/{slug}) are catalog rows, not pages. */
export const SYSTEM_PAGES: readonly PageDefinition[] = [
  { slug: 'home', path: '/', title: 'Home' },
  { slug: 'about', path: '/about', title: 'About Us' },
  {
    slug: 'managing-director',
    path: '/managing-director',
    title: 'Managing Director',
  },
  { slug: 'services', path: '/services', title: 'Services' },
  {
    slug: 'products',
    path: '/products',
    title: 'Products & Apparel Collections',
  },
  {
    slug: 'custom-design',
    path: '/custom-design',
    title: 'Custom Design & Development',
  },
  {
    slug: 'manufacturing',
    path: '/manufacturing',
    title: 'Manufacturing & Quality',
  },
  { slug: 'sustainability', path: '/sustainability', title: 'Sustainability' },
  { slug: 'partnerships', path: '/partnerships', title: 'Global Partnerships' },
  { slug: 'contact', path: '/contact', title: 'Contact & Inquiry' },
  /** Added in Phase 8 (Phase 1 Q11); stays a draft until MetaMax supplies the text. */
  { slug: 'privacy', path: '/privacy', title: 'Privacy Policy', draft: true },
];
