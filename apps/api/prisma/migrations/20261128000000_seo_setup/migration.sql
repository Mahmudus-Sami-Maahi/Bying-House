-- SEO setup: hide single pages and categories from search engines, and two new site blocks
-- ("search": indexing switch and verification codes; "organization": company profiles for Google).
ALTER TABLE "page" ADD COLUMN "no_index" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "product_category" ADD COLUMN "no_index" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "site_block" DROP CONSTRAINT "site_block_key_chk";
ALTER TABLE "site_block" ADD CONSTRAINT "site_block_key_chk" CHECK ("key" IN ('header', 'footer', 'intro', 'theme', 'search', 'organization'));
