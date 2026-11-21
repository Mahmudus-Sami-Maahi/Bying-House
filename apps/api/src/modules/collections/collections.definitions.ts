import { z } from 'zod';
import {
  iconKeyField,
  optionalMediaId,
  optionalText,
  slugField,
  text,
  textList,
} from '../../common/content/schemas.js';
import { TAGS } from '../../infrastructure/revalidation/revalidation.service.js';
import { type CollectionDefinition, viewSchemaFor } from './collection.definition.js';

const emailField = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));

function define<Fields extends z.ZodRawShape>(
  def: Omit<CollectionDefinition<Fields>, 'view'> & { viewOverrides?: z.ZodRawShape },
): CollectionDefinition<Fields> {
  const { viewOverrides, ...rest } = def;
  return { ...rest, view: viewSchemaFor(def.fields, def.mediaRelations, viewOverrides) };
}

const services = define({
  key: 'services',
  name: 'Service',
  model: 'service',
  entityType: 'service',
  tag: TAGS.services,
  uniqueFields: ['slug'],
  fields: z.strictObject({
    slug: slugField,
    iconKey: iconKeyField,
    title: text(120),
    body: text(1000),
    points: textList(200, 10),
  }),
});

const testimonials = define({
  key: 'testimonials',
  name: 'Testimonial',
  model: 'testimonial',
  entityType: 'testimonial',
  tag: TAGS.testimonials,
  fields: z.strictObject({
    quote: text(1000),
    authorRole: text(120),
    company: text(160),
  }),
});

const statGroup = z.enum(['HEADLINE', 'CAPACITY']);
const stats = define({
  key: 'stats',
  name: 'Stat',
  model: 'stat',
  entityType: 'stat',
  tag: TAGS.stats,
  positionScope: { field: 'group', schema: statGroup },
  filters: { group: statGroup },
  fields: z.strictObject({
    group: statGroup,
    value: z.number().nonnegative().max(9_999_999_999),
    decimals: z.number().int().min(0).max(2).default(0),
    prefix: z.string().trim().max(8).default(''),
    suffix: z.string().trim().max(8).default(''),
    label: text(120),
    detail: optionalText(255).default(null),
  }),
  // Prisma returns Decimal; the website wants a number.
  toView: (row) => ({ ...row, value: Number(row.value) }),
});

const certifications = define({
  key: 'certifications',
  name: 'Certification',
  model: 'certification',
  entityType: 'certification',
  tag: TAGS.certifications,
  uniqueFields: ['name'],
  mediaRelations: { logoId: 'logo' },
  fields: z.strictObject({
    name: text(120),
    note: text(255),
    logoId: optionalMediaId.default(null),
  }),
});

const markets = define({
  key: 'markets',
  name: 'Market',
  model: 'market',
  entityType: 'market',
  tag: TAGS.markets,
  uniqueFields: ['name'],
  fields: z.strictObject({ name: text(120) }),
});

const step = z.strictObject({ title: text(120), body: text(1000) });

const processSteps = define({
  key: 'process-steps',
  name: 'Process step',
  model: 'processStep',
  entityType: 'process_step',
  tag: TAGS.processSteps,
  fields: step,
});

const qualitySteps = define({
  key: 'quality-steps',
  name: 'Quality step',
  model: 'qualityStep',
  entityType: 'quality_step',
  tag: TAGS.qualitySteps,
  fields: step,
});

const iconItem = z.strictObject({ iconKey: iconKeyField, title: text(120), body: text(1000) });

const capabilities = define({
  key: 'capabilities',
  name: 'Manufacturing capability',
  model: 'manufacturingCapability',
  entityType: 'manufacturing_capability',
  tag: TAGS.capabilities,
  fields: iconItem,
});

const sustainabilityPillars = define({
  key: 'sustainability-pillars',
  name: 'Sustainability pillar',
  model: 'sustainabilityPillar',
  entityType: 'sustainability_pillar',
  tag: TAGS.sustainabilityPillars,
  mediaRelations: { imageId: 'image' },
  fields: iconItem.extend({ imageId: optionalMediaId.default(null) }),
});

const values = define({
  key: 'values',
  name: 'Company value',
  model: 'companyValue',
  entityType: 'company_value',
  tag: TAGS.values,
  fields: iconItem,
});

const team = define({
  key: 'team',
  name: 'Team member',
  model: 'teamMember',
  entityType: 'team_member',
  tag: TAGS.team,
  mediaRelations: { portraitId: 'portrait' },
  filters: { featured: z.enum(['true', 'false']) },
  fields: z.strictObject({
    name: text(120),
    nickname: optionalText(60).default(null),
    jobTitle: text(120),
    email: emailField.nullable().default(null),
    portraitId: optionalMediaId.default(null),
    bio: optionalText(4000).default(null),
    isFeatured: z.boolean().default(false),
  }),
});

export const COLLECTIONS: readonly CollectionDefinition[] = [
  services,
  testimonials,
  stats,
  certifications,
  markets,
  processSteps,
  qualitySteps,
  capabilities,
  sustainabilityPillars,
  values,
  team,
] as unknown as CollectionDefinition[];

/** `?featured=true` on the team list means `isFeatured = true` (the only filter whose name differs from its column). */
export const FILTER_COLUMNS: Record<string, Record<string, (value: string) => Record<string, unknown>>> = {
  team: { featured: (value) => ({ isFeatured: value === 'true' }) },
};
