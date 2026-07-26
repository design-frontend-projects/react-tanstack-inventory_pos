-- School announcement board.
-- The announcement is the notice itself (draft → published → expired, pinned,
-- scheduled). school_parent_message stays the per-recipient delivery log and now
-- carries announcement_id so every delivery traces back to its notice.

ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'school_announcement';

CREATE TABLE "school_announcement" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "academic_year_id" UUID,
    "announcement_number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "category_code" TEXT NOT NULL DEFAULT 'general',
    "audience_code" TEXT NOT NULL DEFAULT 'all',
    "grade_level_id" UUID,
    "section_id" UUID,
    "template_id" UUID,
    "channel_codes" JSONB NOT NULL DEFAULT '["in_app"]',
    "priority_code" TEXT NOT NULL DEFAULT 'normal',
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "attachment_path" TEXT,
    "publish_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "recipient_count" INTEGER NOT NULL DEFAULT 0,
    "delivered_count" INTEGER NOT NULL DEFAULT 0,
    "read_count" INTEGER NOT NULL DEFAULT 0,
    "published_at" TIMESTAMP(3),
    "published_by_profile_id" UUID,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_announcement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "school_announcement_number_unique" ON "school_announcement"("tenant_id", "announcement_number");
CREATE INDEX "school_announcement_status_idx" ON "school_announcement"("tenant_id", "status_code", "publish_at");
CREATE INDEX "school_announcement_audience_idx" ON "school_announcement"("tenant_id", "audience_code");

ALTER TABLE "school_announcement" ADD CONSTRAINT "school_announcement_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "school_parent_message" ADD COLUMN "announcement_id" UUID;
CREATE INDEX "school_parent_msg_announcement_idx" ON "school_parent_message"("tenant_id", "announcement_id");
