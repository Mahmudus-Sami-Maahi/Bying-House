import type { z } from 'zod';
import { dataSchemaFor, f, type SectionField } from './section-fields.js';

/*
 * The supported section types (design §10.3). A type is a content shape, not a
 * visual component: the website maps each type to a component (its section
 * registry), so a redesign writes new components for the same types and the
 * API does not change. Admins can add, reorder, hide and edit sections of
 * these types on the existing pages; this is not a free-form page builder.
 *
 * Changing a type: additive changes (a new optional field) keep
 * `SCHEMA_VERSION`. Anything else bumps it and ships a migration script for
 * the stored sections (never reinterpret old data silently).
 *
 * Text placeholders the website fills in: {company} (site name),
 * {categoryCount} / {categoryCountWord} (published categories, "12" / "Twelve"),
 * {mdName} (the featured team member).
 */

export const SCHEMA_VERSION = 1;

export interface SectionTypeDefinition {
  type: string;
  name: string;
  description: string;
  fields: readonly SectionField[];
}

// --- Reusable field groups ---------------------------------------------------------

const PLACEHOLDER_HINT = 'You can use {company}, {categoryCount}, {categoryCountWord} and {mdName}.';

const accent = f.lines('accent', 'Words shown in gold', {
  optional: true,
  max: 60,
  maxItems: 6,
  hint: 'Words of the title to highlight, one per line, written exactly as in the title.',
});

const heading = (opts: { title?: 'required' | 'optional'; description?: boolean } = {}): SectionField[] => [
  f.text('kicker', 'Small heading above the title', 120, { optional: true }),
  f.text('title', 'Title', 200, { optional: opts.title === 'optional', hint: PLACEHOLDER_HINT }),
  accent,
  ...(opts.description === false ? [] : [f.textarea('description', 'Introduction', 600, { optional: true })]),
];

const align = f.select(
  'align',
  'Heading alignment',
  [
    { value: 'left', label: 'Left' },
    { value: 'center', label: 'Centred' },
  ],
  'left',
);

const background = (options: ('default' | 'surface' | 'muted' | 'dark')[], defaultValue = options[0]) =>
  f.select(
    'background',
    'Background',
    options.map((value) => ({
      value,
      label: { default: 'Page colour', surface: 'White', muted: 'Light grey', dark: 'Dark' }[value],
    })),
    defaultValue,
  );

const buttonFields = [
  f.text('label', 'Button text', 60),
  f.href('href', 'Link'),
  f.select(
    'style',
    'Style',
    [
      { value: 'primary', label: 'Filled' },
      { value: 'secondary', label: 'Outline' },
    ],
    'primary',
  ),
];

const actions = (max: number) => f.list('actions', 'Buttons', 'Button', buttonFields, { max });

const cta = [
  f.text('ctaLabel', 'Link button text', 60, { optional: true }),
  f.href('ctaHref', 'Link button target', { optional: true }),
  f.select(
    'ctaStyle',
    'Link button style',
    [
      { value: 'primary', label: 'Filled' },
      { value: 'secondary', label: 'Outline' },
    ],
    'secondary',
  ),
];

const images = (max: number, min = 0) =>
  f.list(
    'images',
    'Images',
    'Image',
    [f.image('image', 'Image'), f.text('alt', 'Description for screen readers', 200, { optional: true })],
    { min, max },
  );

/** How much a section's photo drifts while scrolling (parallax). */
const motion = f.select(
  'motion',
  'Image motion',
  [
    { value: 'normal', label: 'Normal' },
    { value: 'subtle', label: 'Subtle' },
    { value: 'strong', label: 'Strong' },
    { value: 'off', label: 'Off (still image)' },
  ],
  'normal',
  { hint: 'How much the photo drifts while the page scrolls. Visitors who prefer reduced motion always see a still image.' },
);

const statsGroup = (name: string, label: string, withNone: boolean) =>
  f.select(
    name,
    label,
    [
      ...(withNone ? [{ value: 'none', label: 'None' }] : []),
      { value: 'HEADLINE', label: 'Headline figures' },
      { value: 'CAPACITY', label: 'Production capacity' },
    ],
    withNone ? 'none' : 'HEADLINE',
  );

// --- Types -------------------------------------------------------------------------------

export const SECTION_TYPES: readonly SectionTypeDefinition[] = [
  {
    type: 'hero',
    name: 'Hero',
    description: 'The large banner at the top of a page.',
    fields: [
      f.select(
        'variant',
        'Size',
        [
          { value: 'page', label: 'Inner page banner' },
          { value: 'home', label: 'Full screen with slideshow (home page)' },
        ],
        'page',
      ),
      f.text('eyebrow', 'Small heading above the title', 120, { optional: true }),
      f.text('title', 'Title', 200, { hint: PLACEHOLDER_HINT }),
      accent,
      f.textarea('description', 'Introduction', 600, { optional: true, hint: PLACEHOLDER_HINT }),
      f.list(
        'slides',
        'Background images',
        'Image',
        [f.image('image', 'Image'), f.text('alt', 'Description for screen readers', 200, { optional: true })],
        { min: 1, max: 6, hint: 'Inner page banners use the first image; the home page cycles through them.' },
      ),
      f.select(
        'slideEffect',
        'Slideshow effect (home page)',
        [
          { value: 'fade-zoom', label: 'Fade with slow zoom' },
          { value: 'fade', label: 'Fade' },
          { value: 'slide', label: 'Slide sideways' },
        ],
        'fade-zoom',
      ),
      f.number('slideSeconds', 'Seconds per image (home page)', 3, 20, { optional: true, hint: 'Default 6 seconds.' }),
      f.boolean('autoplay', 'Change images automatically (home page)', true, {
        hint: 'When off, visitors change images with the dots.',
      }),
      motion,
      f.text('breadcrumb', 'Breadcrumb label', 80, { optional: true, hint: 'Defaults to the page title.' }),
      actions(3),
      f.select(
        'jumpLinks',
        'Shortcuts below the text',
        [
          { value: 'none', label: 'None' },
          { value: 'services', label: 'One link per service' },
        ],
        'none',
      ),
      f.boolean('scrollCue', 'Show a "Scroll" cue to the next section', false),
    ],
  },
  {
    type: 'marquee',
    name: 'Scrolling words',
    description: 'A band of words that scrolls slowly across the page.',
    fields: [
      f.text('label', 'What the list is (read to screen readers)', 120),
      f.select(
        'source',
        'Words',
        [
          { value: 'custom', label: 'The words below' },
          { value: 'markets', label: 'Markets (from Website content)' },
        ],
        'custom',
      ),
      f.lines('items', 'Words', { optional: true, max: 80, maxItems: 30 }),
    ],
  },
  {
    type: 'split',
    name: 'Image and text',
    description: 'A large image beside a heading, text and an optional list, figures or buttons.',
    fields: [
      ...heading(),
      f.paragraphs('paragraphs', 'Text', { optional: true, hint: 'The first paragraph is shown larger. Separate paragraphs with a blank line. ' + PLACEHOLDER_HINT }),
      f.image('image', 'Image'),
      f.text('imageAlt', 'Image description for screen readers', 200, { optional: true }),
      motion,
      f.select(
        'imageSide',
        'Image position',
        [
          { value: 'left', label: 'Left' },
          { value: 'right', label: 'Right' },
        ],
        'left',
      ),
      background(['default', 'surface', 'muted']),
      f.select(
        'badgeStyle',
        'Badge on the image',
        [
          { value: 'none', label: 'None' },
          { value: 'card', label: 'Dark card with a figure' },
          { value: 'pill', label: 'Small label' },
        ],
        'none',
      ),
      f.text('badgeValue', 'Badge figure', 40, { optional: true, hint: 'For the dark card, e.g. {categoryCount}.' }),
      f.text('badgeText', 'Badge text', 200, { optional: true }),
      f.select(
        'listSource',
        'List',
        [
          { value: 'none', label: 'No list' },
          { value: 'custom', label: 'The items below' },
          { value: 'values', label: 'Company values (from Website content)' },
          { value: 'quality-steps', label: 'Quality steps (from Website content)' },
        ],
        'none',
      ),
      f.select(
        'listStyle',
        'List style',
        [
          { value: 'checks', label: 'Ticks' },
          { value: 'check-cards', label: 'Ticked boxes' },
          { value: 'numbered', label: 'Numbered rows' },
          { value: 'step-cards', label: 'Step cards' },
          { value: 'cards', label: 'Cards' },
        ],
        'checks',
      ),
      f.number('listLimit', 'Show at most', 1, 20, { optional: true }),
      f.list(
        'listItems',
        'List items',
        'Item',
        [f.text('title', 'Title', 200), f.textarea('body', 'Text', 500, { optional: true })],
        { max: 20 },
      ),
      f.list('facts', 'Key figures', 'Figure', [f.text('value', 'Figure', 20), f.text('label', 'Label', 80)], { max: 4 }),
      ...cta,
      f.text('certificationsCaption', 'Certifications strip caption', 120, {
        optional: true,
        hint: 'When filled in, the certifications from Website content are listed below.',
      }),
    ],
  },
  {
    type: 'category_grid',
    name: 'Product categories',
    description: 'Cards for the published product categories (from Catalog).',
    fields: [
      ...heading(),
      f.select(
        'layout',
        'Layout',
        [
          { value: 'all', label: 'Three columns' },
          { value: 'featured', label: 'Featured mosaic (two wide cards)' },
        ],
        'all',
      ),
      f.number('limit', 'Show at most', 1, 50, { optional: true }),
      ...cta,
      background(['default', 'surface'], 'surface'),
    ],
  },
  {
    type: 'style_gallery',
    name: 'Style gallery',
    description: 'All published styles, filterable by category (from Catalog).',
    fields: heading({ description: false }),
  },
  {
    type: 'showcase',
    name: 'Stage showcase',
    description: 'A dark section listing stages; selecting one shows its image.',
    fields: [
      ...heading(),
      ...cta,
      f.list(
        'stages',
        'Stages',
        'Stage',
        [
          f.text('title', 'Title', 120),
          f.textarea('body', 'Text', 500),
          f.image('image', 'Image'),
          f.text('alt', 'Image description for screen readers', 200, { optional: true }),
        ],
        { min: 1, max: 8 },
      ),
    ],
  },
  {
    type: 'feature_list',
    name: 'Feature cards',
    description: 'A grid of cards with an icon, title and text.',
    fields: [
      ...heading(),
      align,
      f.select(
        'source',
        'Cards',
        [
          { value: 'custom', label: 'The cards below' },
          { value: 'capabilities', label: 'Manufacturing capabilities (from Website content)' },
          { value: 'values', label: 'Company values (from Website content)' },
        ],
        'custom',
      ),
      f.list('items', 'Cards', 'Card', [f.icon(), f.text('title', 'Title', 120), f.textarea('body', 'Text', 600)], {
        max: 16,
      }),
      f.select(
        'columns',
        'Columns',
        [
          { value: '2', label: 'Two' },
          { value: '3', label: 'Three' },
          { value: '4', label: 'Four' },
        ],
        '3',
      ),
      f.boolean('numbered', 'Number the cards', false),
      f.select(
        'layout',
        'Layout',
        [
          { value: 'stacked', label: 'Heading above the cards' },
          { value: 'side', label: 'Heading beside the cards' },
        ],
        'stacked',
      ),
      ...cta,
      background(['default', 'surface']),
      statsGroup('statsPanel', 'Figures panel below', true),
    ],
  },
  {
    type: 'steps',
    name: 'Process steps',
    description: 'The production process steps (from Website content).',
    fields: [
      ...heading({ description: false }),
      align,
      f.select(
        'style',
        'Style',
        [
          { value: 'dark', label: 'Dark section' },
          { value: 'grid', label: 'Light grid' },
        ],
        'grid',
      ),
      ...cta,
    ],
  },
  {
    type: 'numbered_cards',
    name: 'Numbered cards',
    description: 'Short numbered items: milestones, principles, partnership models…',
    fields: [
      ...heading({ description: false }),
      align,
      f.select(
        'style',
        'Style',
        [
          { value: 'joined', label: 'Joined grid' },
          { value: 'cards', label: 'Separate cards' },
          { value: 'link-cards', label: 'Cards with a link' },
        ],
        'cards',
      ),
      f.list('items', 'Items', 'Item', [f.text('title', 'Title', 120), f.textarea('body', 'Text', 500)], {
        min: 1,
        max: 12,
      }),
      f.text('linkLabel', 'Link text on each card', 60, { optional: true }),
      f.href('linkHref', 'Link target', { optional: true }),
      background(['default', 'surface']),
    ],
  },
  {
    type: 'pillars',
    name: 'Sustainability pillars',
    description: 'The sustainability pillars (from Website content).',
    fields: [
      ...heading({ title: 'optional', description: false }),
      f.select(
        'layout',
        'Layout',
        [
          { value: 'cards', label: 'Three cards' },
          { value: 'alternating', label: 'Large alternating rows' },
        ],
        'cards',
      ),
      f.number('limit', 'Show at most', 1, 20, { optional: true }),
      ...cta,
    ],
  },
  {
    type: 'stats',
    name: 'Key figures',
    description: 'Animated figures (from Website content → Key figures).',
    fields: [
      statsGroup('group', 'Figures', false),
      f.select(
        'variant',
        'Style',
        [
          { value: 'band', label: 'Light band' },
          { value: 'feature', label: 'Dark section with heading and photo' },
        ],
        'band',
      ),
      ...heading({ title: 'optional' }),
      f.image('image', 'Background photo', { optional: true }),
      motion,
      f.boolean('showMarkets', 'Show the markets as scrolling words', false),
      f.textarea('closingText', 'Closing text', 300, { optional: true }),
      ...cta,
    ],
  },
  {
    type: 'gallery',
    name: 'Image gallery',
    description: 'Several images in a mosaic, or three tall images beside text.',
    fields: [
      ...heading(),
      align,
      f.select(
        'layout',
        'Layout',
        [
          { value: 'mosaic', label: 'Mosaic (up to 5 images)' },
          { value: 'triptych', label: 'Three tall images beside the text' },
        ],
        'mosaic',
      ),
      images(8, 1),
      motion,
      actions(2),
      background(['default', 'muted']),
    ],
  },
  {
    type: 'palette',
    name: 'Colour palette',
    description: 'A dark section with colour swatches and up to three images.',
    fields: [
      ...heading(),
      f.list('colours', 'Colours', 'Colour', [f.text('name', 'Name', 40), f.color('hex', 'Colour code')], {
        max: 12,
      }),
      images(3),
      motion,
    ],
  },
  {
    type: 'region_list',
    name: 'Regions',
    description: 'A dark section listing places with a short note each, beside up to three images.',
    fields: [
      ...heading({ description: false }),
      f.list('regions', 'Regions', 'Region', [f.text('name', 'Name', 80), f.text('detail', 'Note', 200)], {
        min: 1,
        max: 12,
      }),
      images(3),
      motion,
    ],
  },
  {
    type: 'testimonials',
    name: 'Testimonials',
    description: 'The client testimonials carousel (from Website content).',
    fields: [
      f.text('kicker', 'Small heading above the title', 120, { optional: true }),
      f.text('title', 'Title', 200),
      f.textarea('description', 'Introduction', 600, { optional: true }),
      f.select(
        'variant',
        'Style',
        [
          { value: 'ink', label: 'Heading beside the carousel' },
          { value: 'night', label: 'Figures above, button below' },
        ],
        'ink',
      ),
      statsGroup('statsGroup', 'Figures', true),
      ...cta,
    ],
  },
  {
    type: 'cta',
    name: 'Inquiry banner',
    description: 'The dark "start an inquiry" banner with the quotation and WhatsApp buttons.',
    fields: [
      f.text('kicker', 'Small heading above the title', 120, { optional: true }),
      f.text('title', 'Title', 200),
      accent,
      f.textarea('description', 'Text', 600),
      f.image('image', 'Background photo'),
      motion,
    ],
  },
  {
    type: 'intro',
    name: 'Heading and text',
    description: 'A heading beside one or more paragraphs.',
    fields: [...heading({ description: false }), f.paragraphs('paragraphs', 'Text')],
  },
  {
    type: 'statement_cards',
    name: 'Statement cards',
    description: 'Large statements on dark cards, e.g. mission and vision.',
    fields: [
      f.list(
        'items',
        'Cards',
        'Card',
        [f.icon(), f.text('label', 'Label', 80), f.textarea('text', 'Statement', 600)],
        { min: 1, max: 4 },
      ),
    ],
  },
  {
    type: 'statement',
    name: 'Statement',
    description: 'A heading beside one large statement, on a dark background.',
    fields: [...heading({ description: false }), f.textarea('text', 'Statement', 800)],
  },
  {
    type: 'principles',
    name: 'Principles',
    description: 'A heading and button beside a list of short principles.',
    fields: [
      ...heading(),
      f.lines('items', 'Principles', { max: 300, maxItems: 10 }),
      ...cta,
    ],
  },
  {
    type: 'md_profile',
    name: 'Managing Director profile',
    description:
      'Portrait, name and contact links of the featured team member. The photo itself is chosen on the team member (Website content → Team); how it is shown is set here.',
    fields: [
      f.text('eyebrow', 'Small heading above the name', 120, { optional: true }),
      f.textarea('intro', 'Introduction', 800, { hint: PLACEHOLDER_HINT }),
      f.select(
        'imagePosition',
        'Part of the photo to keep in view',
        [
          { value: 'top', label: 'Top (for a photo with the face near the top)' },
          { value: 'center', label: 'Centre' },
          { value: 'bottom', label: 'Bottom' },
        ],
        'center',
        { hint: 'The frame is tall (4:5): a wide photo is trimmed on the sides, a very tall one at the top or bottom.' },
      ),
      f.text('imageAlt', 'Photo description', 200, {
        optional: true,
        hint: 'What the photo shows, for screen readers and search engines. Empty: "Portrait of" and the name.',
      }),
      f.text('caption', 'Caption under the photo', 160, { optional: true, hint: PLACEHOLDER_HINT }),
      f.boolean('showBadge', 'Show the badge on the photo', true),
      f.text('badgeLabel', 'Badge: small line', 40, { optional: true }),
      f.text('badgeTitle', 'Badge: large line', 60, { optional: true, hint: 'Empty: the website name.' }),
    ],
  },
  {
    type: 'md_message',
    name: 'Leadership message',
    description: "A quoted message signed by the featured team member.",
    fields: [f.textarea('headline', 'Quote', 400), f.paragraphs('paragraphs', 'Message')],
  },
  {
    type: 'service_list',
    name: 'Service details',
    description: 'Every published service with its points (from Website content → Services).',
    fields: [],
  },
  {
    type: 'materials',
    name: 'Materials',
    description: 'A dark section with scrolling material names and key commitments.',
    fields: [
      ...heading({ description: false }),
      f.lines('items', 'Materials', { max: 80, maxItems: 30 }),
      f.list('facts', 'Commitments', 'Commitment', [f.text('value', 'Headline', 40), f.text('label', 'Text', 200)], {
        max: 8,
      }),
    ],
  },
  {
    type: 'certifications',
    name: 'Certifications',
    description: 'The certifications and standards (from Website content).',
    fields: heading(),
  },
  {
    type: 'contact_form',
    name: 'Inquiry form and office details',
    description: 'The inquiry form beside the head office details (from Site settings).',
    fields: [f.text('title', 'Form title', 120), f.text('note', 'Note under the title', 200, { optional: true })],
  },
  {
    type: 'map',
    name: 'Office map',
    description: 'A map of the office (address from Site settings → map search).',
    fields: [],
  },
  {
    type: 'rich_text',
    name: 'Text',
    description: 'Headings and paragraphs, e.g. a privacy policy.',
    fields: [
      ...heading({ title: 'optional', description: false }),
      f.paragraphs('intro', 'Introduction', { optional: true }),
      f.list(
        'blocks',
        'Parts',
        'Part',
        [f.text('heading', 'Heading', 200, { optional: true }), f.paragraphs('paragraphs', 'Text')],
        { max: 40 },
      ),
    ],
  },
];

const BY_TYPE = new Map(SECTION_TYPES.map((definition) => [definition.type, definition]));
const SCHEMAS = new Map(SECTION_TYPES.map((definition) => [definition.type, dataSchemaFor(definition.fields)]));

export function sectionType(type: string): SectionTypeDefinition | undefined {
  return BY_TYPE.get(type);
}

export function sectionDataSchema(type: string): z.ZodObject | undefined {
  return SCHEMAS.get(type);
}

export const SECTION_TYPE_KEYS = SECTION_TYPES.map((definition) => definition.type) as [string, ...string[]];
