-- A category's banner (cover) image is optional: the admin can remove it.
-- The foreign key keeps ON DELETE RESTRICT, so an image in use still cannot be deleted.
ALTER TABLE "product_category" ALTER COLUMN "cover_id" DROP NOT NULL;
