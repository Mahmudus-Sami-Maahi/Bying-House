-- Site-wide editable blocks (header, footer, first-visit intro screen).
CREATE TABLE "site_block" (
    "key" VARCHAR(32) NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "site_block_pkey" PRIMARY KEY ("key")
);

-- Only the known blocks, and data must be a JSON object.
ALTER TABLE "site_block" ADD CONSTRAINT "site_block_key_chk" CHECK ("key" IN ('header', 'footer', 'intro'));
ALTER TABLE "site_block" ADD CONSTRAINT "site_block_data_object_chk" CHECK (jsonb_typeof("data") = 'object');
