-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "content_status" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "media_source" AS ENUM ('UPLOAD', 'EXTERNAL');

-- CreateEnum
CREATE TYPE "stat_group" AS ENUM ('HEADLINE', 'CAPACITY');

-- CreateEnum
CREATE TYPE "inquiry_type" AS ENUM ('QUOTATION', 'SAMPLE', 'PARTNERSHIP', 'GENERAL');

-- CreateEnum
CREATE TYPE "inquiry_status" AS ENUM ('NEW', 'IN_PROGRESS', 'QUOTED', 'CLOSED_WON', 'CLOSED_LOST', 'SPAM');

-- CreateEnum
CREATE TYPE "email_kind" AS ENUM ('INQUIRY_NOTIFICATION', 'INQUIRY_ACKNOWLEDGEMENT');

-- CreateEnum
CREATE TYPE "email_status" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "role" (
    "id" UUID NOT NULL,
    "key" VARCHAR(32) NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "description" VARCHAR(255),
    "permissions" VARCHAR(64)[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_user" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "last_login_at" TIMESTAMPTZ(6),
    "password_changed_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "admin_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" INET,
    "user_agent" VARCHAR(512),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID,
    "action" VARCHAR(64) NOT NULL,
    "entity_type" VARCHAR(64) NOT NULL,
    "entity_id" VARCHAR(64),
    "changes" JSONB,
    "ip" INET,
    "request_id" VARCHAR(128),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_asset" (
    "id" UUID NOT NULL,
    "source" "media_source" NOT NULL,
    "storage_key" VARCHAR(255),
    "external_url" VARCHAR(2048),
    "original_filename" VARCHAR(255),
    "mime_type" VARCHAR(100),
    "size_bytes" INTEGER,
    "width" INTEGER,
    "height" INTEGER,
    "alt_text" VARCHAR(300) NOT NULL DEFAULT '',
    "uploaded_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "media_asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_settings" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "site_name" VARCHAR(120) NOT NULL,
    "short_name" VARCHAR(60) NOT NULL,
    "legal_name" VARCHAR(160) NOT NULL,
    "tagline" VARCHAR(255) NOT NULL,
    "description" VARCHAR(1000) NOT NULL,
    "primary_email" VARCHAR(254) NOT NULL,
    "secondary_email" VARCHAR(254),
    "whatsapp_number" VARCHAR(20),
    "address_line1" VARCHAR(200) NOT NULL,
    "address_line2" VARCHAR(200),
    "city" VARCHAR(100) NOT NULL,
    "postal_code" VARCHAR(20),
    "country" VARCHAR(100) NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "map_query" VARCHAR(255),
    "business_hours" VARCHAR(255),
    "default_seo_title" VARCHAR(160) NOT NULL,
    "default_seo_description" VARCHAR(320) NOT NULL,
    "seo_keywords" VARCHAR(100)[],
    "logo_id" UUID,
    "default_og_image_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_phone" (
    "id" UUID NOT NULL,
    "settings_id" SMALLINT NOT NULL DEFAULT 1,
    "display" VARCHAR(40) NOT NULL,
    "e164" VARCHAR(16) NOT NULL,
    "label" VARCHAR(60),
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "site_phone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nav_menu" (
    "id" UUID NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "nav_menu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nav_item" (
    "id" UUID NOT NULL,
    "menu_id" UUID NOT NULL,
    "parent_id" UUID,
    "label" VARCHAR(80) NOT NULL,
    "href" VARCHAR(500),
    "description" VARCHAR(200),
    "position" INTEGER NOT NULL,
    "is_visible" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "nav_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "path" VARCHAR(200) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "seo_title" VARCHAR(160),
    "seo_description" VARCHAR(320),
    "og_image_id" UUID,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page_section" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "position" INTEGER NOT NULL,
    "is_visible" BOOLEAN NOT NULL DEFAULT true,
    "data" JSONB NOT NULL DEFAULT '{}',
    "schema_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "page_section_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_category" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "short_name" VARCHAR(60) NOT NULL,
    "tagline" VARCHAR(255) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "cover_id" UUID NOT NULL,
    "fabrics" VARCHAR(120)[],
    "finishes" VARCHAR(120)[],
    "moq" VARCHAR(80) NOT NULL,
    "lead_time" VARCHAR(80) NOT NULL,
    "sizes" VARCHAR(120) NOT NULL,
    "seo_title" VARCHAR(160),
    "seo_description" VARCHAR(320),
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "product_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "category_gallery_image" (
    "id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "media_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "category_gallery_image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_style" (
    "id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "image_id" UUID NOT NULL,
    "fabric" VARCHAR(160) NOT NULL,
    "detail" VARCHAR(255) NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "product_style_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "icon_key" VARCHAR(64) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "points" VARCHAR(200)[],
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "testimonial" (
    "id" UUID NOT NULL,
    "quote" VARCHAR(1000) NOT NULL,
    "author_role" VARCHAR(120) NOT NULL,
    "company" VARCHAR(160) NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "testimonial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stat" (
    "id" UUID NOT NULL,
    "group" "stat_group" NOT NULL,
    "value" DECIMAL(12,2) NOT NULL,
    "decimals" SMALLINT NOT NULL DEFAULT 0,
    "prefix" VARCHAR(8) NOT NULL DEFAULT '',
    "suffix" VARCHAR(8) NOT NULL DEFAULT '',
    "label" VARCHAR(120) NOT NULL,
    "detail" VARCHAR(255),
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "stat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certification" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "note" VARCHAR(255) NOT NULL,
    "logo_id" UUID,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "certification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "market_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "process_step" (
    "id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "process_step_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quality_step" (
    "id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "quality_step_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manufacturing_capability" (
    "id" UUID NOT NULL,
    "icon_key" VARCHAR(64) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "manufacturing_capability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sustainability_pillar" (
    "id" UUID NOT NULL,
    "icon_key" VARCHAR(64) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "image_id" UUID,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sustainability_pillar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_value" (
    "id" UUID NOT NULL,
    "icon_key" VARCHAR(64) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "company_value_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_member" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "nickname" VARCHAR(60),
    "job_title" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254),
    "portrait_id" UUID,
    "bio" VARCHAR(4000),
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "team_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inquiry" (
    "id" UUID NOT NULL,
    "type" "inquiry_type" NOT NULL,
    "status" "inquiry_status" NOT NULL DEFAULT 'NEW',
    "name" VARCHAR(120) NOT NULL,
    "company" VARCHAR(160),
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(40),
    "country" VARCHAR(100),
    "category_id" UUID,
    "category_snapshot" VARCHAR(120),
    "quantity" VARCHAR(120),
    "message" VARCHAR(5000) NOT NULL,
    "consent_at" TIMESTAMPTZ(6) NOT NULL,
    "consent_text_version" VARCHAR(32) NOT NULL,
    "source_path" VARCHAR(500),
    "ip_hash" CHAR(64),
    "user_agent" VARCHAR(512),
    "idempotency_key" VARCHAR(128),
    "handled_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "inquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inquiry_note" (
    "id" UUID NOT NULL,
    "inquiry_id" UUID NOT NULL,
    "author_id" UUID,
    "body" VARCHAR(5000) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "inquiry_note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_outbox" (
    "id" UUID NOT NULL,
    "kind" "email_kind" NOT NULL,
    "to_addresses" VARCHAR(254)[],
    "subject" VARCHAR(255) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "email_status" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" VARCHAR(1000),
    "sent_at" TIMESTAMPTZ(6),
    "inquiry_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "email_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "role_key_key" ON "role"("key");

-- CreateIndex
CREATE UNIQUE INDEX "admin_user_email_key" ON "admin_user"("email");

-- CreateIndex
CREATE INDEX "admin_user_role_id_idx" ON "admin_user"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_hash_key" ON "session"("token_hash");

-- CreateIndex
CREATE INDEX "session_admin_user_id_idx" ON "session"("admin_user_id");

-- CreateIndex
CREATE INDEX "session_expires_at_idx" ON "session"("expires_at");

-- CreateIndex
CREATE INDEX "audit_log_entity_type_entity_id_idx" ON "audit_log"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_created_at_idx" ON "audit_log"("created_at");

-- CreateIndex
CREATE INDEX "audit_log_admin_user_id_idx" ON "audit_log"("admin_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "media_asset_storage_key_key" ON "media_asset"("storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "media_asset_external_url_key" ON "media_asset"("external_url");

-- CreateIndex
CREATE INDEX "media_asset_uploaded_by_id_idx" ON "media_asset"("uploaded_by_id");

-- CreateIndex
CREATE INDEX "media_asset_created_at_idx" ON "media_asset"("created_at");

-- CreateIndex
CREATE INDEX "site_settings_logo_id_idx" ON "site_settings"("logo_id");

-- CreateIndex
CREATE INDEX "site_settings_default_og_image_id_idx" ON "site_settings"("default_og_image_id");

-- CreateIndex
CREATE UNIQUE INDEX "site_phone_settings_id_position_key" ON "site_phone"("settings_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "nav_menu_key_key" ON "nav_menu"("key");

-- CreateIndex
CREATE INDEX "nav_item_parent_id_idx" ON "nav_item"("parent_id");

-- CreateIndex
-- Hand-edited: NULLS NOT DISTINCT so top-level items (parent_id IS NULL) also get unique positions.
CREATE UNIQUE INDEX "nav_item_menu_id_parent_id_position_key" ON "nav_item"("menu_id", "parent_id", "position") NULLS NOT DISTINCT;

-- CreateIndex
CREATE UNIQUE INDEX "page_slug_key" ON "page"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "page_path_key" ON "page"("path");

-- CreateIndex
CREATE INDEX "page_og_image_id_idx" ON "page"("og_image_id");

-- CreateIndex
CREATE INDEX "page_status_idx" ON "page"("status");

-- CreateIndex
CREATE UNIQUE INDEX "page_section_page_id_key_key" ON "page_section"("page_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "page_section_page_id_position_key" ON "page_section"("page_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "product_category_slug_key" ON "product_category"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "product_category_position_key" ON "product_category"("position");

-- CreateIndex
CREATE INDEX "product_category_cover_id_idx" ON "product_category"("cover_id");

-- CreateIndex
CREATE INDEX "product_category_status_position_idx" ON "product_category"("status", "position");

-- CreateIndex
CREATE INDEX "category_gallery_image_media_id_idx" ON "category_gallery_image"("media_id");

-- CreateIndex
CREATE UNIQUE INDEX "category_gallery_image_category_id_position_key" ON "category_gallery_image"("category_id", "position");

-- CreateIndex
CREATE INDEX "product_style_image_id_idx" ON "product_style"("image_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_style_category_id_position_key" ON "product_style"("category_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "service_slug_key" ON "service"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "service_position_key" ON "service"("position");

-- CreateIndex
CREATE INDEX "service_status_position_idx" ON "service"("status", "position");

-- CreateIndex
CREATE UNIQUE INDEX "testimonial_position_key" ON "testimonial"("position");

-- CreateIndex
CREATE INDEX "testimonial_status_position_idx" ON "testimonial"("status", "position");

-- CreateIndex
CREATE UNIQUE INDEX "stat_group_position_key" ON "stat"("group", "position");

-- CreateIndex
CREATE UNIQUE INDEX "certification_name_key" ON "certification"("name");

-- CreateIndex
CREATE UNIQUE INDEX "certification_position_key" ON "certification"("position");

-- CreateIndex
CREATE INDEX "certification_logo_id_idx" ON "certification"("logo_id");

-- CreateIndex
CREATE UNIQUE INDEX "market_name_key" ON "market"("name");

-- CreateIndex
CREATE UNIQUE INDEX "market_position_key" ON "market"("position");

-- CreateIndex
CREATE UNIQUE INDEX "process_step_position_key" ON "process_step"("position");

-- CreateIndex
CREATE UNIQUE INDEX "quality_step_position_key" ON "quality_step"("position");

-- CreateIndex
CREATE UNIQUE INDEX "manufacturing_capability_position_key" ON "manufacturing_capability"("position");

-- CreateIndex
CREATE UNIQUE INDEX "sustainability_pillar_position_key" ON "sustainability_pillar"("position");

-- CreateIndex
CREATE INDEX "sustainability_pillar_image_id_idx" ON "sustainability_pillar"("image_id");

-- CreateIndex
CREATE UNIQUE INDEX "company_value_position_key" ON "company_value"("position");

-- CreateIndex
CREATE UNIQUE INDEX "team_member_position_key" ON "team_member"("position");

-- CreateIndex
CREATE INDEX "team_member_portrait_id_idx" ON "team_member"("portrait_id");

-- CreateIndex
CREATE UNIQUE INDEX "inquiry_idempotency_key_key" ON "inquiry"("idempotency_key");

-- CreateIndex
CREATE INDEX "inquiry_status_created_at_idx" ON "inquiry"("status", "created_at");

-- CreateIndex
CREATE INDEX "inquiry_type_created_at_idx" ON "inquiry"("type", "created_at");

-- CreateIndex
CREATE INDEX "inquiry_email_idx" ON "inquiry"("email");

-- CreateIndex
CREATE INDEX "inquiry_created_at_idx" ON "inquiry"("created_at");

-- CreateIndex
CREATE INDEX "inquiry_category_id_idx" ON "inquiry"("category_id");

-- CreateIndex
CREATE INDEX "inquiry_handled_by_id_idx" ON "inquiry"("handled_by_id");

-- CreateIndex
CREATE INDEX "inquiry_note_inquiry_id_created_at_idx" ON "inquiry_note"("inquiry_id", "created_at");

-- CreateIndex
CREATE INDEX "inquiry_note_author_id_idx" ON "inquiry_note"("author_id");

-- CreateIndex
CREATE INDEX "email_outbox_status_next_attempt_at_idx" ON "email_outbox"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "email_outbox_inquiry_id_idx" ON "email_outbox"("inquiry_id");

-- AddForeignKey
ALTER TABLE "admin_user" ADD CONSTRAINT "admin_user_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "admin_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_logo_id_fkey" FOREIGN KEY ("logo_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_default_og_image_id_fkey" FOREIGN KEY ("default_og_image_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_phone" ADD CONSTRAINT "site_phone_settings_id_fkey" FOREIGN KEY ("settings_id") REFERENCES "site_settings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nav_item" ADD CONSTRAINT "nav_item_menu_id_fkey" FOREIGN KEY ("menu_id") REFERENCES "nav_menu"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nav_item" ADD CONSTRAINT "nav_item_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "nav_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page" ADD CONSTRAINT "page_og_image_id_fkey" FOREIGN KEY ("og_image_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_section" ADD CONSTRAINT "page_section_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_category" ADD CONSTRAINT "product_category_cover_id_fkey" FOREIGN KEY ("cover_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_gallery_image" ADD CONSTRAINT "category_gallery_image_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "product_category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_gallery_image" ADD CONSTRAINT "category_gallery_image_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_style" ADD CONSTRAINT "product_style_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "product_category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_style" ADD CONSTRAINT "product_style_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certification" ADD CONSTRAINT "certification_logo_id_fkey" FOREIGN KEY ("logo_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sustainability_pillar" ADD CONSTRAINT "sustainability_pillar_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_portrait_id_fkey" FOREIGN KEY ("portrait_id") REFERENCES "media_asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiry" ADD CONSTRAINT "inquiry_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "product_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiry" ADD CONSTRAINT "inquiry_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "admin_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiry_note" ADD CONSTRAINT "inquiry_note_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiry_note" ADD CONSTRAINT "inquiry_note_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "admin_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "inquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ===========================================================================
-- CHECK constraints (hand-written; Prisma schema cannot express these).
-- Prisma does not manage CHECK constraints, so later migrations keep them.
-- Each one is a last line of defence: the API validates the same rules first.
-- ===========================================================================

-- Shared patterns
--   slug / icon key: lowercase words joined by single hyphens, e.g. "denim-jeans"
--   section key / type: lowercase snake_case, e.g. "hero", "feature_list"

-- Access control
ALTER TABLE "role" ADD CONSTRAINT "role_key_format_chk" CHECK ("key" ~ '^[A-Z][A-Z_]*$');
ALTER TABLE "admin_user" ADD CONSTRAINT "admin_user_email_lowercase_chk" CHECK ("email" = lower("email"));
ALTER TABLE "admin_user" ADD CONSTRAINT "admin_user_failed_login_count_chk" CHECK ("failed_login_count" >= 0);
ALTER TABLE "session" ADD CONSTRAINT "session_token_hash_format_chk" CHECK ("token_hash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "session" ADD CONSTRAINT "session_expiry_chk" CHECK ("expires_at" > "created_at");

-- Media: an upload needs a storage key, an external asset needs a URL.
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_source_chk" CHECK (
  ("source" = 'UPLOAD' AND "storage_key" IS NOT NULL AND "external_url" IS NULL)
  OR ("source" = 'EXTERNAL' AND "external_url" IS NOT NULL AND "storage_key" IS NULL)
);
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_external_url_https_chk" CHECK ("external_url" IS NULL OR "external_url" ~ '^https://');
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_dimensions_chk" CHECK (
  ("size_bytes" IS NULL OR "size_bytes" >= 0) AND ("width" IS NULL OR "width" > 0) AND ("height" IS NULL OR "height" > 0)
);

-- Site settings: exactly one row.
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_singleton_chk" CHECK ("id" = 1);
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_country_code_chk" CHECK ("country_code" ~ '^[A-Z]{2}$');
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_whatsapp_chk" CHECK ("whatsapp_number" IS NULL OR "whatsapp_number" ~ '^[1-9][0-9]{6,14}$');
ALTER TABLE "site_phone" ADD CONSTRAINT "site_phone_e164_chk" CHECK ("e164" ~ '^\+[1-9][0-9]{6,14}$');
ALTER TABLE "site_phone" ADD CONSTRAINT "site_phone_position_chk" CHECK ("position" >= 0);

-- Navigation
ALTER TABLE "nav_menu" ADD CONSTRAINT "nav_menu_key_format_chk" CHECK ("key" ~ '^[a-z][a-z0-9_]*$');
ALTER TABLE "nav_item" ADD CONSTRAINT "nav_item_position_chk" CHECK ("position" >= 0);
ALTER TABLE "nav_item" ADD CONSTRAINT "nav_item_not_own_parent_chk" CHECK ("parent_id" IS NULL OR "parent_id" <> "id");
ALTER TABLE "nav_item" ADD CONSTRAINT "nav_item_href_chk" CHECK ("href" IS NULL OR "href" ~ '^(/|https://)');

-- Pages and sections
ALTER TABLE "page" ADD CONSTRAINT "page_slug_format_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "page" ADD CONSTRAINT "page_path_format_chk" CHECK ("path" ~ '^/');
ALTER TABLE "page" ADD CONSTRAINT "page_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "page_section" ADD CONSTRAINT "page_section_key_format_chk" CHECK ("key" ~ '^[a-z][a-z0-9_]*$');
ALTER TABLE "page_section" ADD CONSTRAINT "page_section_type_format_chk" CHECK ("type" ~ '^[a-z][a-z0-9_]*$');
ALTER TABLE "page_section" ADD CONSTRAINT "page_section_position_chk" CHECK ("position" >= 0);
ALTER TABLE "page_section" ADD CONSTRAINT "page_section_schema_version_chk" CHECK ("schema_version" >= 1);
ALTER TABLE "page_section" ADD CONSTRAINT "page_section_data_object_chk" CHECK (jsonb_typeof("data") = 'object');

-- Catalog
ALTER TABLE "product_category" ADD CONSTRAINT "product_category_slug_format_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "product_category" ADD CONSTRAINT "product_category_position_chk" CHECK ("position" >= 0);
ALTER TABLE "product_category" ADD CONSTRAINT "product_category_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "category_gallery_image" ADD CONSTRAINT "category_gallery_image_position_chk" CHECK ("position" >= 0);
ALTER TABLE "product_style" ADD CONSTRAINT "product_style_position_chk" CHECK ("position" >= 0);
ALTER TABLE "product_style" ADD CONSTRAINT "product_style_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);

-- Shared collections
ALTER TABLE "service" ADD CONSTRAINT "service_slug_format_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "service" ADD CONSTRAINT "service_icon_key_format_chk" CHECK ("icon_key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "service" ADD CONSTRAINT "service_position_chk" CHECK ("position" >= 0);
ALTER TABLE "service" ADD CONSTRAINT "service_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "testimonial" ADD CONSTRAINT "testimonial_position_chk" CHECK ("position" >= 0);
ALTER TABLE "testimonial" ADD CONSTRAINT "testimonial_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "stat" ADD CONSTRAINT "stat_decimals_chk" CHECK ("decimals" BETWEEN 0 AND 2);
ALTER TABLE "stat" ADD CONSTRAINT "stat_position_chk" CHECK ("position" >= 0);
ALTER TABLE "stat" ADD CONSTRAINT "stat_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "certification" ADD CONSTRAINT "certification_position_chk" CHECK ("position" >= 0);
ALTER TABLE "certification" ADD CONSTRAINT "certification_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "market" ADD CONSTRAINT "market_position_chk" CHECK ("position" >= 0);
ALTER TABLE "market" ADD CONSTRAINT "market_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "process_step" ADD CONSTRAINT "process_step_position_chk" CHECK ("position" >= 0);
ALTER TABLE "process_step" ADD CONSTRAINT "process_step_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "quality_step" ADD CONSTRAINT "quality_step_position_chk" CHECK ("position" >= 0);
ALTER TABLE "quality_step" ADD CONSTRAINT "quality_step_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "manufacturing_capability" ADD CONSTRAINT "manufacturing_capability_icon_key_format_chk" CHECK ("icon_key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "manufacturing_capability" ADD CONSTRAINT "manufacturing_capability_position_chk" CHECK ("position" >= 0);
ALTER TABLE "manufacturing_capability" ADD CONSTRAINT "manufacturing_capability_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "sustainability_pillar" ADD CONSTRAINT "sustainability_pillar_icon_key_format_chk" CHECK ("icon_key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "sustainability_pillar" ADD CONSTRAINT "sustainability_pillar_position_chk" CHECK ("position" >= 0);
ALTER TABLE "sustainability_pillar" ADD CONSTRAINT "sustainability_pillar_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "company_value" ADD CONSTRAINT "company_value_icon_key_format_chk" CHECK ("icon_key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "company_value" ADD CONSTRAINT "company_value_position_chk" CHECK ("position" >= 0);
ALTER TABLE "company_value" ADD CONSTRAINT "company_value_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_position_chk" CHECK ("position" >= 0);
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_published_at_chk" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL);

-- Inquiries and email
ALTER TABLE "inquiry" ADD CONSTRAINT "inquiry_ip_hash_format_chk" CHECK ("ip_hash" IS NULL OR "ip_hash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_attempts_chk" CHECK ("attempts" >= 0);
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_recipients_chk" CHECK (cardinality("to_addresses") >= 1);

