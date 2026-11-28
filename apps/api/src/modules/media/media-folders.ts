import { z } from 'zod';
import type { Db } from '../../database/db-client.js';

/*
 * Every image belongs to one section of the admin panel ("folder"), so each editor only offers
 * its own images: the Team editor shows team photos, the catalog shows product photos, and so on.
 * Images uploaded in the Media library without a section are "general". The whole library stays
 * visible in Admin → Media library, where an image can be moved to another section.
 */
export const MEDIA_FOLDERS = ['general', 'pages', 'team', 'catalog', 'certifications', 'sustainability', 'site'] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];
export const mediaFolderSchema = z.enum(MEDIA_FOLDERS);

/**
 * Puts every "general" image that is used somewhere into the section of that place. Run after a
 * content import and by the migration that introduced sections. An image used in several places
 * goes to the most specific one (team, catalog, certifications, sustainability, site, then pages);
 * images an admin already moved (not "general") are left alone. Returns how many were sorted.
 */
export async function assignMediaFolders(db: Db): Promise<number> {
  const steps: [MediaFolder, string][] = [
    ['team', `SELECT portrait_id FROM team_member WHERE portrait_id IS NOT NULL`],
    [
      'catalog',
      `SELECT cover_id FROM product_category WHERE cover_id IS NOT NULL
       UNION SELECT media_id FROM category_gallery_image
       UNION SELECT image_id FROM product_style`,
    ],
    ['certifications', `SELECT logo_id FROM certification WHERE logo_id IS NOT NULL`],
    ['sustainability', `SELECT image_id FROM sustainability_pillar WHERE image_id IS NOT NULL`],
    [
      'site',
      `SELECT logo_id FROM site_settings WHERE logo_id IS NOT NULL
       UNION SELECT default_og_image_id FROM site_settings WHERE default_og_image_id IS NOT NULL
       UNION SELECT m.id FROM media_asset m JOIN site_block b ON b.data::text LIKE '%' || m.id::text || '%'`,
    ],
    [
      'pages',
      `SELECT og_image_id FROM page WHERE og_image_id IS NOT NULL
       UNION SELECT m.id FROM media_asset m JOIN page_section s ON s.data::text LIKE '%' || m.id::text || '%'`,
    ],
  ];
  let sorted = 0;
  for (const [folder, used] of steps) {
    sorted += await db.$executeRawUnsafe(
      `UPDATE media_asset SET folder = $1 WHERE folder = 'general' AND id IN (${used})`,
      folder,
    );
  }
  return sorted;
}
