import { z } from 'zod';
import { auditFields, mediaViewSchema, publishable } from '../../common/content/schemas.js';

/*
 * A "collection" is a small, ordered, publishable list that several pages
 * share (services, testimonials, markets…). They all get the same endpoints,
 * generated from one definition each (design §7.3 "Collections").
 */

export interface CollectionDefinition<Fields extends z.ZodRawShape = z.ZodRawShape> {
  /** URL segment and tag name, e.g. "services" → /admin/services, /public/services. */
  key: string;
  /** Singular, human: "Service". */
  name: string;
  /** Prisma delegate name: `prisma[model]`. */
  model: string;
  /** Audit entity type (table name). */
  entityType: string;
  /** Website cache tag invalidated after a write. */
  tag: string;
  /** Editable fields (everything except id, position, status, publishedAt, timestamps). */
  fields: z.ZodObject<Fields>;
  /** Field → relation name, for image references, e.g. { imageId: 'image' }. */
  mediaRelations?: Record<string, string>;
  /** Fields with a unique constraint: a duplicate becomes a 422 on that field. */
  uniqueFields?: string[];
  /**
   * Positions are unique within this scope (default: the whole table).
   * Returns the `where` for a row's scope from its data, e.g. ({ group }) → { group }.
   */
  positionScope?: { field: string; schema: z.ZodTypeAny };
  /** Extra `?field=value` filters for list endpoints (admin and public). */
  filters?: Record<string, z.ZodTypeAny>;
  /** Last-moment conversion of a database row for responses (e.g. Decimal → number). */
  toView?: (row: Record<string, unknown>) => Record<string, unknown>;
  /** Response schema of one item (for OpenAPI). */
  view: z.ZodObject<z.ZodRawShape>;
}

/** Builds the response schema: editable fields + image views + publish and audit fields. */
export function viewSchemaFor<Fields extends z.ZodRawShape>(
  fields: z.ZodObject<Fields>,
  mediaRelations: Record<string, string> = {},
  overrides: z.ZodRawShape = {},
) {
  const images = Object.fromEntries(
    Object.values(mediaRelations).map((relation) => [relation, mediaViewSchema.nullable()]),
  );
  return z.object({ id: z.uuid(), ...fields.shape, ...images, ...publishable, ...auditFields, ...overrides });
}

/** PascalCase from "process-steps" → "ProcessSteps" (for operation IDs). */
export function pascal(key: string): string {
  return key
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}
