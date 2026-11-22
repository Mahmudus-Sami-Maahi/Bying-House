import { f, type SectionField } from '../pages/section-fields.js';

/*
 * Website colours ("Theme" block). The website's design tokens (apps/web/app/globals.css) are CSS
 * variables; the theme overrides them on the public site only. Owners pick a preset or "Custom"
 * colours; every combination is checked for readability before it is saved.
 */

export const COLOR_KEYS = [
  'canvas',
  'surface',
  'surfaceMuted',
  'ink',
  'inkSoft',
  'muted',
  'line',
  'gold',
  'goldBright',
  'goldSoft',
  'night',
  'nightSoft',
] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];
export type Palette = Record<ColorKey, string>;

/** The website's CSS variable for each colour. */
export const CSS_VARIABLE: Record<ColorKey, string> = {
  canvas: '--canvas',
  surface: '--surface',
  surfaceMuted: '--surface-muted',
  ink: '--ink',
  inkSoft: '--ink-soft',
  muted: '--muted',
  line: '--line',
  gold: '--gold',
  goldBright: '--gold-bright',
  goldSoft: '--gold-soft',
  night: '--night',
  nightSoft: '--night-soft',
};

export const PRESETS: Record<'original' | 'navy' | 'forest' | 'rose' | 'burgundy', { label: string; palette: Palette }> = {
  original: {
    label: 'Original — ivory & champagne gold',
    palette: {
      canvas: '#f7f4ee', surface: '#fffdf9', surfaceMuted: '#efe9de', ink: '#12161c', inkSoft: '#3a4049', muted: '#6c6760',
      line: '#e1d8c9', gold: '#a9834c', goldBright: '#d2b07a', goldSoft: '#f1e7d4', night: '#0c1015', nightSoft: '#151b22',
    },
  },
  navy: {
    label: 'Navy & steel blue',
    palette: {
      canvas: '#f5f6f8', surface: '#ffffff', surfaceMuted: '#e8ecf2', ink: '#0f1a2b', inkSoft: '#36435a', muted: '#5f6a80',
      line: '#d7dde7', gold: '#3d6a9e', goldBright: '#9cc1ea', goldSoft: '#e3edf8', night: '#0b1626', nightSoft: '#13233a',
    },
  },
  forest: {
    label: 'Forest green & brass',
    palette: {
      canvas: '#f4f3ec', surface: '#fffef9', surfaceMuted: '#e7e6da', ink: '#14201a', inkSoft: '#354a3e', muted: '#5f6858',
      line: '#d9dacb', gold: '#82672b', goldBright: '#cfae63', goldSoft: '#efe6cc', night: '#0f1d16', nightSoft: '#172a20',
    },
  },
  rose: {
    label: 'Charcoal & dusty rose',
    palette: {
      canvas: '#f7f3f2', surface: '#fffdfc', surfaceMuted: '#efe6e4', ink: '#1a1517', inkSoft: '#463b3f', muted: '#6e6165',
      line: '#e4d8d6', gold: '#9a5864', goldBright: '#e3a7b0', goldSoft: '#f5e3e5', night: '#141113', nightSoft: '#1e1a1c',
    },
  },
  burgundy: {
    label: 'Burgundy & blush',
    palette: {
      canvas: '#f8f4f1', surface: '#fffdfb', surfaceMuted: '#efe5df', ink: '#1b1214', inkSoft: '#45343a', muted: '#6d5f5a',
      line: '#e3d6cf', gold: '#8e2f3c', goldBright: '#e29aa3', goldSoft: '#f3dfe1', night: '#1a0d11', nightSoft: '#26141a',
    },
  },
};

const LABELS: Record<ColorKey, [string, string]> = {
  canvas: ['Page background', 'The main background of every page.'],
  surface: ['Card background', 'Cards, forms and panels.'],
  surfaceMuted: ['Soft background', 'Image placeholders and quieter bands.'],
  ink: ['Text', 'Headings and body text.'],
  inkSoft: ['Secondary text', 'Navigation and supporting text.'],
  muted: ['Muted text', 'Captions and small print.'],
  line: ['Lines and borders', 'Dividers and card borders.'],
  gold: ['Accent', 'Small headings, links and highlights on light backgrounds.'],
  goldBright: ['Accent on dark backgrounds', 'Highlights in the dark sections, header and footer.'],
  goldSoft: ['Soft accent background', 'Pale accent backgrounds.'],
  night: ['Dark sections', 'The dark hero, footer and feature sections (white text is shown on it).'],
  nightSoft: ['Dark sections, lighter shade', 'Cards inside dark sections.'],
};

export const THEME_FIELDS: readonly SectionField[] = [
  f.select(
    'preset',
    'Colour scheme',
    [...Object.entries(PRESETS).map(([value, p]) => ({ value, label: p.label })), { value: 'custom', label: 'Custom colours (below)' }],
    'original',
    { hint: 'Choosing a scheme also fills the colours below; switch to “Custom colours” to fine-tune them.' },
  ),
  ...COLOR_KEYS.map((key) => f.color(key, LABELS[key][0], { default: PRESETS.original.palette[key], hint: LABELS[key][1] })),
];

export const THEME_DEFAULTS: Record<string, unknown> = { preset: 'original', ...PRESETS.original.palette };

/** The colours in effect: the preset's, or the custom ones. */
export function resolvePalette(data: Record<string, unknown>): Palette {
  const preset = data.preset as keyof typeof PRESETS | 'custom';
  if (preset !== 'custom' && preset in PRESETS) return { ...PRESETS[preset as keyof typeof PRESETS].palette };
  const palette = { ...PRESETS.original.palette };
  for (const key of COLOR_KEYS) if (typeof data[key] === 'string') palette[key] = data[key] as string;
  return palette;
}

/** Saving a preset stores its colours too, so "Custom colours" starts from it. */
export function normaliseTheme(data: Record<string, unknown>): Record<string, unknown> {
  return data.preset === 'custom' ? data : { ...data, ...resolvePalette(data) };
}

// --- Readability (WCAG contrast) ------------------------------------------------------------------

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Pairs the website relies on, with the minimum contrast each needs (4.5 = normal text, 3 = large/accents). */
const RULES: { field: ColorKey; on: ColorKey | '#ffffff'; min: number; message: string }[] = [
  { field: 'ink', on: 'canvas', min: 4.5, message: 'Text is hard to read on the page background. Make one darker or lighter.' },
  { field: 'ink', on: 'surface', min: 4.5, message: 'Text is hard to read on the card background.' },
  { field: 'inkSoft', on: 'canvas', min: 4.5, message: 'Secondary text is hard to read on the page background.' },
  { field: 'muted', on: 'canvas', min: 3, message: 'Muted text is too faint on the page background.' },
  { field: 'gold', on: 'canvas', min: 3, message: 'The accent is too faint on the page background.' },
  { field: 'night', on: '#ffffff', min: 7, message: 'Dark sections must be dark enough for white text.' },
  { field: 'goldBright', on: 'night', min: 4.5, message: 'The accent on dark backgrounds is hard to read on the dark sections.' },
];

/** Problems with a custom palette (empty when it reads well). Paths point at `data.<colour>`. */
export function themeProblems(palette: Palette): { path: string; message: string }[] {
  return RULES.filter((r) => contrast(palette[r.field], r.on === '#ffffff' ? r.on : palette[r.on]) < r.min).map((r) => ({
    path: `data.${r.field}`,
    message: `${r.message} (contrast ${contrast(palette[r.field], r.on === '#ffffff' ? r.on : palette[r.on]).toFixed(1)}:1, needs ${r.min}:1)`,
  }));
}
