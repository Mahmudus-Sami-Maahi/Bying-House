-- The website colours become a fourth site block ("theme").
ALTER TABLE "site_block" DROP CONSTRAINT "site_block_key_chk";
ALTER TABLE "site_block" ADD CONSTRAINT "site_block_key_chk" CHECK ("key" IN ('header', 'footer', 'intro', 'theme'));
