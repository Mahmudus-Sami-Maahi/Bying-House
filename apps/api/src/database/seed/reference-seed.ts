import { DEFAULT_ROLES } from '../../modules/access-control/permissions.js';
import type { Db } from '../db-client.js';
import { SYSTEM_MENUS, SYSTEM_PAGES } from './reference-data.js';

export interface ReferenceSeedResult {
  rolesCreated: number;
  menusCreated: number;
  pagesCreated: number;
}

/**
 * Creates the roles, menus and page rows that are missing. Safe to run any
 * number of times, in any environment: existing rows are never changed, so
 * edits made in the admin panel are kept.
 */
export async function seedReferenceData(
  db: Db,
  now: Date = new Date(),
): Promise<ReferenceSeedResult> {
  const rolesCreated = await createMissing(
    DEFAULT_ROLES.map((role) => role.key),
    async (keys) =>
      (
        await db.role.findMany({
          where: { key: { in: keys } },
          select: { key: true },
        })
      ).map((r) => r.key),
    (missing) =>
      db.role.createMany({
        skipDuplicates: true,
        data: DEFAULT_ROLES.filter((role) => missing.has(role.key)).map(
          (role) => ({
            key: role.key,
            name: role.name,
            description: role.description,
            permissions: [...role.permissions],
          }),
        ),
      }),
  );

  const menusCreated = await createMissing(
    SYSTEM_MENUS.map((menu) => menu.key),
    async (keys) =>
      (
        await db.navMenu.findMany({
          where: { key: { in: keys } },
          select: { key: true },
        })
      ).map((m) => m.key),
    (missing) =>
      db.navMenu.createMany({
        skipDuplicates: true,
        data: SYSTEM_MENUS.filter((menu) => missing.has(menu.key)),
      }),
  );

  const pagesCreated = await createMissing(
    SYSTEM_PAGES.map((page) => page.slug),
    async (slugs) =>
      (
        await db.page.findMany({
          where: { slug: { in: slugs } },
          select: { slug: true },
        })
      ).map((p) => p.slug),
    (missing) =>
      db.page.createMany({
        skipDuplicates: true,
        // Existing routes are live today, so their rows start published;
        // pages added later (e.g. the privacy policy) can start as drafts.
        data: SYSTEM_PAGES.filter((page) => missing.has(page.slug)).map(
          ({ draft, ...page }) => ({
            ...page,
            status: draft ? ('DRAFT' as const) : ('PUBLISHED' as const),
            publishedAt: draft ? null : now,
          }),
        ),
      }),
  );

  return { rolesCreated, menusCreated, pagesCreated };
}

async function createMissing(
  wanted: string[],
  findExisting: (keys: string[]) => Promise<string[]>,
  create: (missing: Set<string>) => Promise<{ count: number }>,
): Promise<number> {
  const existing = new Set(await findExisting(wanted));
  const missing = new Set(wanted.filter((key) => !existing.has(key)));
  if (missing.size === 0) return 0;
  const { count } = await create(missing);
  return count;
}
