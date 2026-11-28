-- Every image belongs to one section of the admin panel (media-folders.ts), so each editor only
-- offers its own images. Existing images are sorted by where they are used today.
ALTER TABLE "media_asset" ADD COLUMN "folder" VARCHAR(32) NOT NULL DEFAULT 'general';
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_folder_chk"
  CHECK ("folder" IN ('general', 'pages', 'team', 'catalog', 'certifications', 'sustainability', 'site'));
CREATE INDEX "media_asset_folder_created_at_idx" ON "media_asset" ("folder", "created_at");

UPDATE "media_asset" SET "folder" = 'team' WHERE "folder" = 'general' AND "id" IN (
  SELECT portrait_id FROM team_member WHERE portrait_id IS NOT NULL
);

UPDATE "media_asset" SET "folder" = 'catalog' WHERE "folder" = 'general' AND "id" IN (
  SELECT cover_id FROM product_category WHERE cover_id IS NOT NULL
  UNION SELECT media_id FROM category_gallery_image
  UNION SELECT image_id FROM product_style
);

UPDATE "media_asset" SET "folder" = 'certifications' WHERE "folder" = 'general' AND "id" IN (
  SELECT logo_id FROM certification WHERE logo_id IS NOT NULL
);

UPDATE "media_asset" SET "folder" = 'sustainability' WHERE "folder" = 'general' AND "id" IN (
  SELECT image_id FROM sustainability_pillar WHERE image_id IS NOT NULL
);

UPDATE "media_asset" SET "folder" = 'site' WHERE "folder" = 'general' AND "id" IN (
  SELECT logo_id FROM site_settings WHERE logo_id IS NOT NULL
  UNION SELECT default_og_image_id FROM site_settings WHERE default_og_image_id IS NOT NULL
  UNION SELECT m.id FROM media_asset m JOIN site_block b ON b.data::text LIKE '%' || m.id::text || '%'
);

UPDATE "media_asset" SET "folder" = 'pages' WHERE "folder" = 'general' AND "id" IN (
  SELECT og_image_id FROM page WHERE og_image_id IS NOT NULL
  UNION SELECT m.id FROM media_asset m JOIN page_section s ON s.data::text LIKE '%' || m.id::text || '%'
);
