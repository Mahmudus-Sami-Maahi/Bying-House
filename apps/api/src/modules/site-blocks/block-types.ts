import { z } from 'zod';
import { dataSchemaFor, f, type SectionField } from '../pages/section-fields.js';
import { THEME_DEFAULTS, THEME_FIELDS } from './theme.js';

/*
 * Site-wide editable blocks ("chunks") outside the pages: the header, the footer, the
 * first-visit intro screen and the website's colours (theme). Each block lists its fields once with the same field language as
 * page sections (section-fields.ts): the API validates `site_block.data` with it and the admin
 * panel draws the editor from it. Every field has a default equal to the website as designed,
 * so a block that was never saved shows exactly the original site.
 */

export const SOCIAL_PLATFORMS = [
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'x', label: 'X (Twitter)' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'website', label: 'Other website' },
] as const;

export interface BlockType {
  key: 'header' | 'footer' | 'intro' | 'theme' | 'search' | 'organization';
  name: string;
  description: string;
  fields: readonly SectionField[];
  /** The original website: used for fields that were never saved. */
  defaults: Record<string, unknown>;
}

const optionalText = (max: number) => ({ optional: true, max });

export const BLOCK_TYPES: readonly BlockType[] = [
  {
    key: 'header',
    name: 'Header',
    description: 'Logo, the header button, the mobile menu extras and the floating WhatsApp button. Menu links are edited under Navigation.',
    fields: [
      f.select(
        'logoMode',
        'Logo',
        [
          { value: 'builtin', label: 'Built-in MetaMax Fashions logo' },
          { value: 'image', label: 'Uploaded logo image' },
        ],
        'builtin',
        { hint: 'Also used in the footer and on the intro screen.' },
      ),
      f.image('logoLight', 'Logo for dark backgrounds (light version)', {
        optional: true,
        hint: 'Shown over photos at the top of pages and in the footer. A transparent PNG or WebP works best.',
      }),
      f.image('logoDark', 'Logo for light backgrounds (dark version)', {
        optional: true,
        hint: 'Shown once the page scrolls and the header turns light. Leave empty to use the light version.',
      }),
      f.boolean('showCta', 'Show the header button', true),
      f.text('ctaLabel', 'Header button text', 40, optionalText(40)),
      f.href('ctaHref', 'Header button link', { optional: true }),
      f.boolean('showMobileContacts', 'Show e-mail, phone and WhatsApp in the mobile menu', true),
      f.text('mobileWhatsappLabel', 'WhatsApp text in the mobile menu', 40, optionalText(40)),
      f.boolean('showWhatsappButton', 'Show the floating WhatsApp button', true),
      f.text('whatsappButtonLabel', 'Floating WhatsApp button text', 40, optionalText(40)),
      f.textarea('whatsappMessage', 'Pre-filled WhatsApp message', 300, {
        optional: true,
        hint: 'The text a visitor’s WhatsApp opens with (header, footer and floating button).',
      }),
    ],
    defaults: {
      logoMode: 'builtin',
      logoLight: null,
      logoDark: null,
      showCta: true,
      ctaLabel: 'Request a Quote',
      ctaHref: '/contact?type=quotation',
      showMobileContacts: true,
      mobileWhatsappLabel: 'WhatsApp us',
      showWhatsappButton: true,
      whatsappButtonLabel: 'WhatsApp',
      whatsappMessage: 'Hello MetaMax Fashions, I would like to discuss a sourcing inquiry.',
    },
  },
  {
    key: 'footer',
    name: 'Footer',
    description: 'Tagline, button, column headings, social media links and the bottom line. Footer links are edited under Navigation.',
    fields: [
      f.boolean('showTagline', 'Show the large tagline and round button', true),
      f.text('tagline', 'Tagline', 120, optionalText(120)),
      f.text('taglineHighlight', 'Tagline ending (gold italics)', 120, optionalText(120)),
      f.boolean('showCta', 'Show the round button', true),
      f.text('ctaLabel', 'Round button text', 30, optionalText(30)),
      f.href('ctaHref', 'Round button link', { optional: true }),
      f.text('companyHeading', 'Heading of the first link column', 40, optionalText(40)),
      f.text('expertiseHeading', 'Heading of the second link column', 40, optionalText(40)),
      f.text('officeHeading', 'Heading of the address column', 40, optionalText(40)),
      f.text('whatsappLabel', 'WhatsApp link text', 40, optionalText(40)),
      f.boolean('showSocial', 'Show social media links', true),
      f.list(
        'social',
        'Social media links',
        'Link',
        [f.select('platform', 'Network', SOCIAL_PLATFORMS, 'facebook'), f.href('url', 'Profile address')],
        { max: 8, hint: 'Shown as icons in the footer and the mobile menu.' },
      ),
      f.boolean('showCollections', 'Show the row of collection links', true),
      f.text('copyright', 'Copyright text (after the year and legal name)', 120, optionalText(120)),
      f.text('bottomNote', 'Small text at the bottom right', 120, optionalText(120)),
    ],
    defaults: {
      showTagline: true,
      tagline: 'Reliable apparel sourcing,',
      taglineHighlight: 'from Bangladesh to the world.',
      showCta: true,
      ctaLabel: 'Start a project',
      ctaHref: '/contact',
      companyHeading: 'Company',
      expertiseHeading: 'Expertise',
      officeHeading: 'Head office',
      whatsappLabel: 'WhatsApp Business',
      showSocial: true,
      social: [],
      showCollections: true,
      copyright: 'All rights reserved.',
      bottomNote: 'Garments Buying House · Dhaka, Bangladesh',
    },
  },
  {
    key: 'intro',
    name: 'Intro screen',
    description: 'The branded screen shown once per visit before the website appears (skipped for visitors who prefer reduced motion).',
    fields: [
      f.boolean('enabled', 'Show the intro screen', true),
      f.image('logo', 'Intro logo', {
        optional: true,
        hint: 'Leave empty to use the header logo (or the built-in mark).',
      }),
      f.text('text', 'Text under the logo', 80, optionalText(80)),
      f.select(
        'duration',
        'How long it shows',
        [
          { value: 'short', label: 'Short (about 1.5 seconds)' },
          { value: 'normal', label: 'Normal (about 2.4 seconds)' },
          { value: 'long', label: 'Long (about 3.5 seconds)' },
        ],
        'normal',
      ),
    ],
    defaults: { enabled: true, logo: null, text: 'MetaMax Fashions', duration: 'normal' },
  },
  {
    key: 'theme',
    name: 'Theme colours',
    description: 'The colours of the public website. Pick a colour scheme, or choose your own; combinations that would be hard to read are refused. The admin panel keeps its own colours.',
    fields: THEME_FIELDS,
    defaults: THEME_DEFAULTS,
  },
  {
    key: 'search',
    name: 'Search engines',
    description:
      'Whether Google, Bing and other search engines may list this website, and the codes that prove to their webmaster tools that the site is yours.',
    fields: [
      f.boolean('allowIndexing', 'Let search engines list this website', true, {
        hint: 'Turn off only for a test copy or before launch: every page then asks search engines not to list it, and robots.txt keeps them out.',
      }),
      f.text('googleVerification', 'Google Search Console verification', 200, {
        optional: true,
        hint: 'In Search Console choose "HTML tag" and paste the tag, or just the code in content="…".',
      }),
      f.text('bingVerification', 'Bing Webmaster Tools verification', 200, {
        optional: true,
        hint: 'In Bing Webmaster Tools choose "Meta tag" and paste the tag, or just the code.',
      }),
    ],
    defaults: { allowIndexing: true, googleVerification: '', bingVerification: '' },
  },
  {
    key: 'organization',
    name: 'Company profiles for Google',
    description:
      'Company details search engines read from every page (structured data): what kind of business this is and where else it can be found online. Name, logo, address and phone come from Site settings.',
    fields: [
      f.select(
        'type',
        'Kind of business',
        [
          { value: 'Organization', label: 'Company (works mostly with buyers abroad)' },
          { value: 'LocalBusiness', label: 'Local business (an office visitors come to)' },
        ],
        'Organization',
      ),
      f.boolean('useFooterSocial', 'Include the social media links of the footer', true),
      f.list('profiles', 'Other profiles', 'Profile', [f.href('url', 'Profile address')], {
        max: 10,
        hint: 'Pages about the company elsewhere, e.g. Google Business Profile, a trade directory or a LinkedIn page that is not in the footer. https:// addresses.',
      }),
    ],
    defaults: { type: 'Organization', useFooterSocial: true, profiles: [] },
  },
];

export type BlockKey = BlockType['key'];
export const BLOCK_KEYS = BLOCK_TYPES.map((b) => b.key) as [BlockKey, ...BlockKey[]];

export function blockType(key: string): BlockType | undefined {
  return BLOCK_TYPES.find((b) => b.key === key);
}

/**
 * Validates block data. Missing or empty optional texts fall back to the original wording, so a
 * cleared field never leaves a gap (switch the part off instead).
 */
export function blockDataSchema(key: BlockKey): z.ZodType<Record<string, unknown>> {
  const type = blockType(key)!;
  return dataSchemaFor(type.fields) as unknown as z.ZodType<Record<string, unknown>>;
}

/** Stored data merged over the defaults (empty strings count as "not set"). */
export function withDefaults(key: BlockKey, data: Record<string, unknown>): Record<string, unknown> {
  const type = blockType(key)!;
  const merged: Record<string, unknown> = { ...type.defaults };
  for (const [name, value] of Object.entries(data)) {
    if (value === '' && typeof type.defaults[name] === 'string') continue;
    if (value !== undefined) merged[name] = value;
  }
  return merged;
}
