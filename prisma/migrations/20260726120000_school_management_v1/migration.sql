-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DocumentType" ADD VALUE 'school_inquiry';
ALTER TYPE "DocumentType" ADD VALUE 'school_application';
ALTER TYPE "DocumentType" ADD VALUE 'school_student';
ALTER TYPE "DocumentType" ADD VALUE 'school_invoice';
ALTER TYPE "DocumentType" ADD VALUE 'school_payment';
ALTER TYPE "DocumentType" ADD VALUE 'school_refund';
ALTER TYPE "DocumentType" ADD VALUE 'school_report_card';
ALTER TYPE "DocumentType" ADD VALUE 'school_stock_issue';
ALTER TYPE "DocumentType" ADD VALUE 'school_library_issue';
ALTER TYPE "DocumentType" ADD VALUE 'school_health_note';
ALTER TYPE "DocumentType" ADD VALUE 'school_discipline';
ALTER TYPE "DocumentType" ADD VALUE 'school_leave_request';
ALTER TYPE "DocumentType" ADD VALUE 'school_contract';
ALTER TYPE "DocumentType" ADD VALUE 'school_ticket';

-- CreateTable
CREATE TABLE "school_tenant_profile" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "school_name" TEXT NOT NULL,
    "school_name_ar" TEXT,
    "school_type" TEXT NOT NULL DEFAULT 'k12',
    "curriculum" TEXT,
    "board_affiliation" TEXT,
    "registration_number" TEXT,
    "principal_staff_id" UUID,
    "email" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "address_line" TEXT,
    "city" TEXT,
    "country" TEXT,
    "logo_path" TEXT,
    "currency_code" TEXT NOT NULL DEFAULT 'USD',
    "week_start_day" INTEGER NOT NULL DEFAULT 1,
    "working_days" JSONB NOT NULL DEFAULT '[1,2,3,4,5]',
    "grading_system" TEXT NOT NULL DEFAULT 'percentage',
    "student_code_prefix" TEXT NOT NULL DEFAULT 'STU',
    "settings" JSONB NOT NULL DEFAULT '{}',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_tenant_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_campus" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "campus_type" TEXT NOT NULL DEFAULT 'main',
    "principal_staff_id" UUID,
    "location_id" UUID,
    "address_line" TEXT,
    "city" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "capacity" INTEGER,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_campus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_academic_year" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status_code" TEXT NOT NULL DEFAULT 'planning',
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "results_locked" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_academic_year_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_term" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status_code" TEXT NOT NULL DEFAULT 'planning',
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "weight_percent" DECIMAL(6,2),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_term_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_grade_level" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "stage_code" TEXT NOT NULL DEFAULT 'primary',
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "min_age" INTEGER,
    "max_age" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_grade_level_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_class" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "grade_level_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER,
    "class_teacher_staff_id" UUID,
    "status_code" TEXT NOT NULL DEFAULT 'active',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_class_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_section" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "room_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER,
    "enrolled_count" INTEGER NOT NULL DEFAULT 0,
    "class_teacher_staff_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_section_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_subject" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "grade_level_id" UUID,
    "department_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "subject_type" TEXT NOT NULL DEFAULT 'core',
    "is_elective" BOOLEAN NOT NULL DEFAULT false,
    "credit_hours" DECIMAL(6,2),
    "max_mark" DECIMAL(8,2) NOT NULL DEFAULT 100,
    "pass_mark" DECIMAL(8,2) NOT NULL DEFAULT 50,
    "weight_percent" DECIMAL(6,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_room" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "room_type" TEXT NOT NULL DEFAULT 'classroom',
    "floor_label" TEXT,
    "building" TEXT,
    "capacity" INTEGER,
    "is_bookable" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_bell_period" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "period_type" TEXT NOT NULL DEFAULT 'lesson',
    "applies_to_days" JSONB NOT NULL DEFAULT '[1,2,3,4,5]',
    "is_instructional" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_bell_period_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_calendar_event" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "academic_year_id" UUID,
    "term_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "event_type" TEXT NOT NULL DEFAULT 'event',
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "is_all_day" BOOLEAN NOT NULL DEFAULT true,
    "is_holiday" BOOLEAN NOT NULL DEFAULT false,
    "audience_code" TEXT NOT NULL DEFAULT 'all',
    "color_hex" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_calendar_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_grading_scale" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "grade_level_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scale_type" TEXT NOT NULL DEFAULT 'percentage',
    "pass_mark" DECIMAL(8,2) NOT NULL DEFAULT 50,
    "max_gpa" DECIMAL(6,2),
    "rounding_mode" TEXT NOT NULL DEFAULT 'half_up',
    "decimal_places" INTEGER NOT NULL DEFAULT 2,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_grading_scale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_grading_band" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "scale_id" UUID NOT NULL,
    "grade_label" TEXT NOT NULL,
    "min_percent" DECIMAL(8,2) NOT NULL,
    "max_percent" DECIMAL(8,2) NOT NULL,
    "gpa_point" DECIMAL(6,2),
    "remark" TEXT,
    "is_passing" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_grading_band_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_promotion_rule" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "grade_level_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "min_average_percent" DECIMAL(8,2) NOT NULL DEFAULT 50,
    "min_attendance_percent" DECIMAL(8,2) NOT NULL DEFAULT 75,
    "max_failed_subjects" INTEGER NOT NULL DEFAULT 2,
    "allow_conditional" BOOLEAN NOT NULL DEFAULT true,
    "requires_approval" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_promotion_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_inquiry_source" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel_code" TEXT NOT NULL DEFAULT 'direct',
    "crm_campaign_id" UUID,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_inquiry_source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_inquiry" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "inquiry_number" TEXT NOT NULL,
    "source_id" UUID,
    "crm_customer_id" UUID,
    "guardian_name" TEXT NOT NULL,
    "guardian_phone" TEXT,
    "guardian_email" TEXT,
    "student_name" TEXT NOT NULL,
    "student_date_of_birth" DATE,
    "gender_code" TEXT,
    "grade_level_id" UUID,
    "academic_year_id" UUID,
    "status_code" TEXT NOT NULL DEFAULT 'new',
    "priority_code" TEXT NOT NULL DEFAULT 'normal',
    "assigned_staff_id" UUID,
    "follow_up_at" TIMESTAMP(3),
    "last_contacted_at" TIMESTAMP(3),
    "converted_at" TIMESTAMP(3),
    "application_id" UUID,
    "lost_reason" TEXT,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_inquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_application" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "application_number" TEXT NOT NULL,
    "inquiry_id" UUID,
    "source_id" UUID,
    "academic_year_id" UUID NOT NULL,
    "grade_level_id" UUID NOT NULL,
    "preferred_section_id" UUID,
    "first_name" TEXT NOT NULL,
    "middle_name" TEXT,
    "last_name" TEXT NOT NULL,
    "name_ar" TEXT,
    "date_of_birth" DATE NOT NULL,
    "gender_code" TEXT NOT NULL,
    "nationality" TEXT,
    "national_id" TEXT,
    "blood_group" TEXT,
    "religion" TEXT,
    "previous_school" TEXT,
    "application_type" TEXT NOT NULL DEFAULT 'new',
    "guardian_name" TEXT NOT NULL,
    "guardian_relation" TEXT,
    "guardian_phone" TEXT,
    "guardian_email" TEXT,
    "address_line" TEXT,
    "city" TEXT,
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "stage_code" TEXT NOT NULL DEFAULT 'submitted',
    "documents_verified" BOOLEAN NOT NULL DEFAULT false,
    "reviewed_by_staff_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "decision_code" TEXT,
    "decision_reason" TEXT,
    "waitlist_rank" INTEGER,
    "submitted_at" TIMESTAMP(3),
    "enrolled_at" TIMESTAMP(3),
    "student_id" UUID,
    "form_data" JSONB NOT NULL DEFAULT '{}',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_application_document" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "document_type" TEXT NOT NULL,
    "document_name" TEXT NOT NULL,
    "file_path" TEXT,
    "file_size_bytes" INTEGER,
    "mime_type" TEXT,
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_by_staff_id" UUID,
    "verified_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "expires_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_application_document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_interview" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "interview_type" TEXT NOT NULL DEFAULT 'parent',
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "duration_minutes" INTEGER NOT NULL DEFAULT 30,
    "room_id" UUID,
    "interviewer_staff_id" UUID,
    "status_code" TEXT NOT NULL DEFAULT 'scheduled',
    "outcome_code" TEXT,
    "score" DECIMAL(8,2),
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_interview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_test" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "test_name" TEXT NOT NULL,
    "subject_id" UUID,
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "room_id" UUID,
    "invigilator_staff_id" UUID,
    "max_mark" DECIMAL(8,2) NOT NULL DEFAULT 100,
    "pass_mark" DECIMAL(8,2) NOT NULL DEFAULT 50,
    "obtained_mark" DECIMAL(8,2),
    "status_code" TEXT NOT NULL DEFAULT 'scheduled',
    "result_code" TEXT,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_test_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_enrollment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "application_id" UUID,
    "academic_year_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "grade_level_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "roll_number" TEXT,
    "enrollment_type" TEXT NOT NULL DEFAULT 'new',
    "enrolled_on" DATE NOT NULL,
    "left_on" DATE,
    "status_code" TEXT NOT NULL DEFAULT 'active',
    "fee_structure_id" UUID,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_application_status_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "from_stage" TEXT,
    "to_stage" TEXT,
    "changed_by_profile_id" UUID,
    "reason" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_application_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "student_code" TEXT NOT NULL,
    "admission_number" TEXT,
    "profile_id" UUID,
    "crm_customer_id" UUID,
    "first_name" TEXT NOT NULL,
    "middle_name" TEXT,
    "last_name" TEXT NOT NULL,
    "name_ar" TEXT,
    "date_of_birth" DATE NOT NULL,
    "gender_code" TEXT NOT NULL,
    "nationality" TEXT,
    "national_id" TEXT,
    "blood_group" TEXT,
    "religion" TEXT,
    "photo_path" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address_line" TEXT,
    "city" TEXT,
    "country" TEXT,
    "admission_date" DATE,
    "current_enrollment_id" UUID,
    "current_class_id" UUID,
    "current_section_id" UUID,
    "status_code" TEXT NOT NULL DEFAULT 'active',
    "has_portal_access" BOOLEAN NOT NULL DEFAULT false,
    "transport_required" BOOLEAN NOT NULL DEFAULT false,
    "medical_alert" TEXT,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_guardian" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "guardian_code" TEXT,
    "profile_id" UUID,
    "crm_customer_id" UUID,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "name_ar" TEXT,
    "relation_code" TEXT NOT NULL DEFAULT 'father',
    "national_id" TEXT,
    "occupation" TEXT,
    "employer" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "alt_phone" TEXT,
    "whatsapp_phone" TEXT,
    "address_line" TEXT,
    "city" TEXT,
    "preferred_language" TEXT NOT NULL DEFAULT 'en',
    "preferred_channel" TEXT NOT NULL DEFAULT 'email',
    "has_portal_access" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_guardian_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student_guardian" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "guardian_id" UUID NOT NULL,
    "relation_code" TEXT NOT NULL DEFAULT 'father',
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "is_emergency_contact" BOOLEAN NOT NULL DEFAULT false,
    "is_fee_payer" BOOLEAN NOT NULL DEFAULT false,
    "can_pickup" BOOLEAN NOT NULL DEFAULT true,
    "receives_notifications" BOOLEAN NOT NULL DEFAULT true,
    "priority_order" INTEGER NOT NULL DEFAULT 1,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_student_guardian_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student_document" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "document_type" TEXT NOT NULL,
    "document_name" TEXT NOT NULL,
    "document_number" TEXT,
    "file_path" TEXT,
    "file_size_bytes" INTEGER,
    "mime_type" TEXT,
    "issued_on" DATE,
    "expires_at" DATE,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_by_staff_id" UUID,
    "verified_at" TIMESTAMP(3),
    "is_confidential" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_student_document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student_health_profile" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "blood_group" TEXT,
    "height_cm" DECIMAL(8,2),
    "weight_kg" DECIMAL(8,2),
    "allergies" TEXT,
    "chronic_conditions" TEXT,
    "medications" TEXT,
    "disabilities" TEXT,
    "dietary_restrictions" TEXT,
    "physician_name" TEXT,
    "physician_phone" TEXT,
    "insurance_provider" TEXT,
    "insurance_number" TEXT,
    "emergency_contact_name" TEXT,
    "emergency_contact_phone" TEXT,
    "vaccination_status" TEXT,
    "last_checkup_on" DATE,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_student_health_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student_transfer" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "transfer_type" TEXT NOT NULL DEFAULT 'internal',
    "from_campus_id" UUID,
    "to_campus_id" UUID,
    "from_class_id" UUID,
    "to_class_id" UUID,
    "from_section_id" UUID,
    "to_section_id" UUID,
    "external_school_name" TEXT,
    "effective_on" DATE NOT NULL,
    "reason" TEXT,
    "status_code" TEXT NOT NULL DEFAULT 'pending',
    "approval_request_id" UUID,
    "approved_by_profile_id" UUID,
    "approved_at" TIMESTAMP(3),
    "clearance_complete" BOOLEAN NOT NULL DEFAULT false,
    "document_path" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_student_transfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student_status_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason_code" TEXT,
    "reason" TEXT,
    "effective_on" DATE NOT NULL,
    "changed_by_profile_id" UUID,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_student_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_attendance_session" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "term_id" UUID,
    "class_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "subject_id" UUID,
    "bell_period_id" UUID,
    "timetable_id" UUID,
    "session_date" DATE NOT NULL,
    "session_type" TEXT NOT NULL DEFAULT 'daily',
    "taken_by_staff_id" UUID,
    "status_code" TEXT NOT NULL DEFAULT 'open',
    "present_count" INTEGER NOT NULL DEFAULT 0,
    "absent_count" INTEGER NOT NULL DEFAULT 0,
    "late_count" INTEGER NOT NULL DEFAULT 0,
    "excused_count" INTEGER NOT NULL DEFAULT 0,
    "total_count" INTEGER NOT NULL DEFAULT 0,
    "locked_at" TIMESTAMP(3),
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_attendance_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student_attendance" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "enrollment_id" UUID,
    "section_id" UUID NOT NULL,
    "session_date" DATE NOT NULL,
    "status_code" TEXT NOT NULL DEFAULT 'present',
    "is_excused" BOOLEAN NOT NULL DEFAULT false,
    "minutes_late" INTEGER,
    "reason_code" TEXT,
    "reason" TEXT,
    "marked_by_staff_id" UUID,
    "marked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notified_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_student_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_staff_attendance" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "staff_profile_id" UUID NOT NULL,
    "employee_id" UUID,
    "campus_id" UUID,
    "attendance_date" DATE NOT NULL,
    "status_code" TEXT NOT NULL DEFAULT 'present',
    "check_in_at" TIMESTAMP(3),
    "check_out_at" TIMESTAMP(3),
    "minutes_late" INTEGER,
    "worked_minutes" INTEGER,
    "leave_request_id" UUID,
    "hr_daily_id" UUID,
    "reason" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_staff_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_attendance_exception" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID,
    "staff_profile_id" UUID,
    "section_id" UUID,
    "exception_type" TEXT NOT NULL DEFAULT 'excused_absence',
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,
    "reason_code" TEXT,
    "reason" TEXT,
    "document_path" TEXT,
    "status_code" TEXT NOT NULL DEFAULT 'pending',
    "approved_by_profile_id" UUID,
    "approved_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_attendance_exception_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_timetable" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "term_id" UUID,
    "class_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "teacher_staff_id" UUID,
    "room_id" UUID,
    "bell_period_id" UUID NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "effective_from" DATE,
    "effective_to" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_timetable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_timetable_substitution" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "timetable_id" UUID NOT NULL,
    "substitute_date" DATE NOT NULL,
    "original_staff_id" UUID,
    "substitute_staff_id" UUID NOT NULL,
    "room_id" UUID,
    "reason_code" TEXT,
    "reason" TEXT,
    "leave_request_id" UUID,
    "status_code" TEXT NOT NULL DEFAULT 'confirmed',
    "notified_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_timetable_substitution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_exam" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "term_id" UUID,
    "grade_level_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "exam_type" TEXT NOT NULL DEFAULT 'final',
    "grading_scale_id" UUID,
    "weight_percent" DECIMAL(6,2) NOT NULL DEFAULT 100,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "results_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),
    "published_by_profile_id" UUID,
    "instructions" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_exam_subject" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "class_id" UUID,
    "section_id" UUID,
    "room_id" UUID,
    "exam_date" DATE,
    "start_time" TEXT,
    "end_time" TEXT,
    "max_mark" DECIMAL(8,2) NOT NULL DEFAULT 100,
    "pass_mark" DECIMAL(8,2) NOT NULL DEFAULT 50,
    "weight_percent" DECIMAL(6,2) NOT NULL DEFAULT 100,
    "invigilator_staff_id" UUID,
    "status_code" TEXT NOT NULL DEFAULT 'scheduled',
    "marks_entered" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_exam_subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_assessment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "term_id" UUID,
    "class_id" UUID,
    "section_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "teacher_staff_id" UUID,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "assessment_type" TEXT NOT NULL DEFAULT 'assignment',
    "max_mark" DECIMAL(8,2) NOT NULL DEFAULT 100,
    "pass_mark" DECIMAL(8,2) NOT NULL DEFAULT 50,
    "weight_percent" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "assigned_on" DATE,
    "due_on" DATE,
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "marks_entered" BOOLEAN NOT NULL DEFAULT false,
    "instructions" TEXT,
    "attachment_path" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_grade_entry" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "term_id" UUID,
    "student_id" UUID NOT NULL,
    "enrollment_id" UUID,
    "section_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "exam_subject_id" UUID,
    "assessment_id" UUID,
    "source_type" TEXT NOT NULL DEFAULT 'exam',
    "max_mark" DECIMAL(8,2) NOT NULL DEFAULT 100,
    "obtained_mark" DECIMAL(8,2),
    "percentage" DECIMAL(8,2),
    "grade_label" TEXT,
    "gpa_point" DECIMAL(6,2),
    "weight_percent" DECIMAL(6,2) NOT NULL DEFAULT 100,
    "is_passing" BOOLEAN,
    "is_absent" BOOLEAN NOT NULL DEFAULT false,
    "is_exempt" BOOLEAN NOT NULL DEFAULT false,
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "remark" TEXT,
    "entered_by_staff_id" UUID,
    "entered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_grade_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_report_card" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "term_id" UUID,
    "exam_id" UUID,
    "student_id" UUID NOT NULL,
    "enrollment_id" UUID,
    "section_id" UUID NOT NULL,
    "card_number" TEXT NOT NULL,
    "grading_scale_id" UUID,
    "total_max" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_obtained" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "average_percent" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "gpa" DECIMAL(6,2),
    "grade_label" TEXT,
    "rank_in_section" INTEGER,
    "rank_in_grade" INTEGER,
    "subjects_passed" INTEGER NOT NULL DEFAULT 0,
    "subjects_failed" INTEGER NOT NULL DEFAULT 0,
    "attendance_percent" DECIMAL(8,2),
    "days_present" INTEGER,
    "days_absent" INTEGER,
    "result_code" TEXT,
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "teacher_remark" TEXT,
    "principal_remark" TEXT,
    "document_path" TEXT,
    "published_at" TIMESTAMP(3),
    "notified_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_report_card_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_report_card_line" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "report_card_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "subject_name" TEXT NOT NULL,
    "max_mark" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "obtained_mark" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "percentage" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "grade_label" TEXT,
    "gpa_point" DECIMAL(6,2),
    "is_passing" BOOLEAN NOT NULL DEFAULT true,
    "teacher_remark" TEXT,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "school_report_card_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_promotion_result" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "enrollment_id" UUID,
    "from_grade_level_id" UUID NOT NULL,
    "to_grade_level_id" UUID,
    "from_section_id" UUID,
    "to_section_id" UUID,
    "promotion_rule_id" UUID,
    "average_percent" DECIMAL(8,2),
    "attendance_percent" DECIMAL(8,2),
    "subjects_failed" INTEGER NOT NULL DEFAULT 0,
    "decision_code" TEXT NOT NULL DEFAULT 'pending',
    "is_overridden" BOOLEAN NOT NULL DEFAULT false,
    "override_reason" TEXT,
    "decided_by_profile_id" UUID,
    "decided_at" TIMESTAMP(3),
    "applied_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_promotion_result_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_fee_category" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "category_type" TEXT NOT NULL DEFAULT 'tuition',
    "frequency_code" TEXT NOT NULL DEFAULT 'term',
    "is_refundable" BOOLEAN NOT NULL DEFAULT false,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "is_taxable" BOOLEAN NOT NULL DEFAULT false,
    "tax_rate_id" UUID,
    "revenue_account_id" UUID,
    "receivable_account_id" UUID,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_fee_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_fee_structure" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "academic_year_id" UUID NOT NULL,
    "grade_level_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL DEFAULT 'USD',
    "billing_cycle" TEXT NOT NULL DEFAULT 'term',
    "installment_count" INTEGER NOT NULL DEFAULT 1,
    "total_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "due_day_of_month" INTEGER,
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "effective_from" DATE,
    "effective_to" DATE,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_fee_structure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_fee_structure_line" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "fee_structure_id" UUID NOT NULL,
    "fee_category_id" UUID NOT NULL,
    "term_id" UUID,
    "amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "frequency_code" TEXT NOT NULL DEFAULT 'term',
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "is_prorated" BOOLEAN NOT NULL DEFAULT false,
    "due_offset_days" INTEGER NOT NULL DEFAULT 0,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_fee_structure_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student_invoice" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "term_id" UUID,
    "student_id" UUID NOT NULL,
    "enrollment_id" UUID,
    "grade_level_id" UUID,
    "section_id" UUID,
    "fee_structure_id" UUID,
    "invoice_number" TEXT NOT NULL,
    "invoice_date" DATE NOT NULL,
    "due_date" DATE NOT NULL,
    "currency_code" TEXT NOT NULL DEFAULT 'USD',
    "subtotal_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "scholarship_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "penalty_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paid_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "refunded_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "balance_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "payment_status" TEXT NOT NULL DEFAULT 'unpaid',
    "fin_invoice_id" UUID,
    "journal_entry_id" UUID,
    "posted_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "notified_at" TIMESTAMP(3),
    "last_reminder_at" TIMESTAMP(3),
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_student_invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student_invoice_item" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "fee_category_id" UUID NOT NULL,
    "fee_structure_line_id" UUID,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL DEFAULT 1,
    "unit_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_rate_id" UUID,
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "line_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "revenue_account_id" UUID,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_student_invoice_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_fee_installment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "invoice_id" UUID,
    "fee_structure_id" UUID,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "due_date" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paid_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status_code" TEXT NOT NULL DEFAULT 'pending',
    "paid_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_fee_installment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_student_payment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "student_id" UUID NOT NULL,
    "invoice_id" UUID,
    "installment_id" UUID,
    "guardian_id" UUID,
    "payment_number" TEXT NOT NULL,
    "receipt_number" TEXT,
    "payment_date" DATE NOT NULL,
    "currency_code" TEXT NOT NULL DEFAULT 'USD',
    "amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "method_code" TEXT NOT NULL DEFAULT 'cash',
    "reference_number" TEXT,
    "bank_name" TEXT,
    "cheque_number" TEXT,
    "cheque_date" DATE,
    "status_code" TEXT NOT NULL DEFAULT 'confirmed',
    "cash_account_id" UUID,
    "fin_receipt_id" UUID,
    "journal_entry_id" UUID,
    "collected_by_profile_id" UUID,
    "receipt_path" TEXT,
    "notified_at" TIMESTAMP(3),
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_student_payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_scholarship" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID,
    "academic_year_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scholarship_type" TEXT NOT NULL DEFAULT 'merit',
    "sponsor_name" TEXT,
    "value_type" TEXT NOT NULL DEFAULT 'percentage',
    "value_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "max_amount" DECIMAL(14,2),
    "applies_to_category_id" UUID,
    "valid_from" DATE,
    "valid_to" DATE,
    "status_code" TEXT NOT NULL DEFAULT 'pending',
    "approval_request_id" UUID,
    "approved_by_profile_id" UUID,
    "approved_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "document_path" TEXT,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_scholarship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_discount_rule" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "discount_type" TEXT NOT NULL DEFAULT 'sibling',
    "value_type" TEXT NOT NULL DEFAULT 'percentage',
    "value_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "max_amount" DECIMAL(14,2),
    "applies_to_category_id" UUID,
    "grade_level_id" UUID,
    "min_siblings" INTEGER,
    "condition_json" JSONB NOT NULL DEFAULT '{}',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "is_stackable" BOOLEAN NOT NULL DEFAULT false,
    "requires_approval" BOOLEAN NOT NULL DEFAULT false,
    "valid_from" DATE,
    "valid_to" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_discount_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_fee_penalty_rule" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "applies_to_category_id" UUID,
    "grace_days" INTEGER NOT NULL DEFAULT 0,
    "value_type" TEXT NOT NULL DEFAULT 'fixed',
    "value_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "charge_frequency" TEXT NOT NULL DEFAULT 'once',
    "max_amount" DECIMAL(14,2),
    "is_automatic" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_fee_penalty_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_fee_refund" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "invoice_id" UUID,
    "payment_id" UUID,
    "refund_number" TEXT NOT NULL,
    "refund_date" DATE NOT NULL,
    "currency_code" TEXT NOT NULL DEFAULT 'USD',
    "amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "reason_code" TEXT,
    "reason" TEXT,
    "method_code" TEXT NOT NULL DEFAULT 'bank_transfer',
    "status_code" TEXT NOT NULL DEFAULT 'pending',
    "approval_request_id" UUID,
    "approved_by_profile_id" UUID,
    "approved_at" TIMESTAMP(3),
    "journal_entry_id" UUID,
    "processed_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_fee_refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_staff_profile" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "employee_id" UUID,
    "profile_id" UUID,
    "campus_id" UUID,
    "department_id" UUID,
    "staff_code" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "name_ar" TEXT,
    "staff_type" TEXT NOT NULL DEFAULT 'teacher',
    "designation" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "photo_path" TEXT,
    "qualification" TEXT,
    "specialization" TEXT,
    "experience_years" DECIMAL(6,2),
    "joined_on" DATE,
    "is_teaching" BOOLEAN NOT NULL DEFAULT true,
    "max_weekly_periods" INTEGER,
    "status_code" TEXT NOT NULL DEFAULT 'active',
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_staff_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_teacher_assignment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "staff_profile_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "term_id" UUID,
    "class_id" UUID,
    "section_id" UUID,
    "subject_id" UUID,
    "assignment_type" TEXT NOT NULL DEFAULT 'subject_teacher',
    "weekly_periods" INTEGER,
    "is_class_teacher" BOOLEAN NOT NULL DEFAULT false,
    "can_enter_grades" BOOLEAN NOT NULL DEFAULT true,
    "can_mark_attendance" BOOLEAN NOT NULL DEFAULT true,
    "effective_from" DATE,
    "effective_to" DATE,
    "status_code" TEXT NOT NULL DEFAULT 'active',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_teacher_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_staff_contract" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "staff_profile_id" UUID NOT NULL,
    "employee_id" UUID,
    "contract_number" TEXT NOT NULL,
    "contract_type" TEXT NOT NULL DEFAULT 'permanent',
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "probation_end_date" DATE,
    "currency_code" TEXT NOT NULL DEFAULT 'USD',
    "base_salary" DECIMAL(14,2),
    "weekly_hours" DECIMAL(6,2),
    "notice_period_days" INTEGER,
    "status_code" TEXT NOT NULL DEFAULT 'active',
    "document_path" TEXT,
    "renewed_from_id" UUID,
    "terminated_on" DATE,
    "termination_reason" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_staff_contract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_leave_request" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "staff_profile_id" UUID NOT NULL,
    "employee_id" UUID,
    "hr_leave_request_id" UUID,
    "request_number" TEXT NOT NULL,
    "leave_type_code" TEXT NOT NULL,
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,
    "days_count" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "reason" TEXT,
    "status_code" TEXT NOT NULL DEFAULT 'pending',
    "approval_request_id" UUID,
    "approved_by_profile_id" UUID,
    "approved_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "substitution_arranged" BOOLEAN NOT NULL DEFAULT false,
    "document_path" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_leave_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_payroll_link" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "staff_profile_id" UUID NOT NULL,
    "employee_id" UUID,
    "hr_payroll_run_id" UUID,
    "hr_payroll_detail_id" UUID,
    "period_code" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL DEFAULT 'USD',
    "gross_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "deduction_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "net_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "periods_taught" INTEGER,
    "days_present" DECIMAL(8,2),
    "days_absent" DECIMAL(8,2),
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "synced_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_payroll_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_stock_issue" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "issue_number" TEXT NOT NULL,
    "issue_date" DATE NOT NULL,
    "recipient_type" TEXT NOT NULL DEFAULT 'student',
    "student_id" UUID,
    "staff_profile_id" UUID,
    "section_id" UUID,
    "warehouse_id" UUID,
    "location_id" UUID,
    "purpose_code" TEXT NOT NULL DEFAULT 'issue',
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "total_quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "total_value" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "movement_id" UUID,
    "is_chargeable" BOOLEAN NOT NULL DEFAULT false,
    "invoice_id" UUID,
    "issued_by_profile_id" UUID,
    "issued_at" TIMESTAMP(3),
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_stock_issue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_item_usage" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "stock_issue_id" UUID,
    "product_id" UUID NOT NULL,
    "product_name" TEXT,
    "usage_type" TEXT NOT NULL DEFAULT 'issue',
    "campus_id" UUID,
    "section_id" UUID,
    "department_id" UUID,
    "student_id" UUID,
    "staff_profile_id" UUID,
    "quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "uom_id" UUID,
    "unit_cost" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "total_cost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "used_on" DATE NOT NULL,
    "is_damaged" BOOLEAN NOT NULL DEFAULT false,
    "is_lost" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_item_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_asset_assignment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "asset_id" UUID,
    "product_id" UUID,
    "asset_tag" TEXT NOT NULL,
    "asset_name" TEXT NOT NULL,
    "campus_id" UUID,
    "room_id" UUID,
    "assignee_type" TEXT NOT NULL DEFAULT 'room',
    "staff_profile_id" UUID,
    "student_id" UUID,
    "department_id" UUID,
    "assigned_on" DATE NOT NULL,
    "due_back_on" DATE,
    "returned_on" DATE,
    "condition_code" TEXT NOT NULL DEFAULT 'good',
    "status_code" TEXT NOT NULL DEFAULT 'assigned',
    "is_damaged" BOOLEAN NOT NULL DEFAULT false,
    "is_lost" BOOLEAN NOT NULL DEFAULT false,
    "charged_amount" DECIMAL(14,2),
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_asset_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_purchase_request_link" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "purchase_requisition_id" UUID,
    "campus_id" UUID,
    "department_id" UUID,
    "requested_by_staff_id" UUID,
    "purpose_code" TEXT NOT NULL DEFAULT 'supplies',
    "academic_year_id" UUID,
    "budget_amount" DECIMAL(14,2),
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "needed_on" DATE,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_purchase_request_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_message_template" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel_code" TEXT NOT NULL DEFAULT 'email',
    "language_code" TEXT NOT NULL DEFAULT 'en',
    "subject" TEXT,
    "body_template" TEXT NOT NULL,
    "category_code" TEXT NOT NULL DEFAULT 'general',
    "variables" JSONB NOT NULL DEFAULT '[]',
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_message_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_parent_message" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "guardian_id" UUID,
    "student_id" UUID,
    "section_id" UUID,
    "template_id" UUID,
    "campaign_link_id" UUID,
    "message_type" TEXT NOT NULL DEFAULT 'announcement',
    "channel_code" TEXT NOT NULL DEFAULT 'email',
    "direction_code" TEXT NOT NULL DEFAULT 'outbound',
    "recipient_name" TEXT,
    "recipient_address" TEXT,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "trigger_code" TEXT,
    "related_entity_type" TEXT,
    "related_entity_id" UUID,
    "status_code" TEXT NOT NULL DEFAULT 'queued',
    "sent_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "read_at" TIMESTAMP(3),
    "failure_reason" TEXT,
    "sent_by_profile_id" UUID,
    "notification_id" UUID,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_parent_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_campaign_link" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "crm_campaign_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "campaign_type" TEXT NOT NULL DEFAULT 'admissions',
    "audience_code" TEXT NOT NULL DEFAULT 'guardians',
    "template_id" UUID,
    "academic_year_id" UUID,
    "grade_level_id" UUID,
    "starts_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "status_code" TEXT NOT NULL DEFAULT 'draft',
    "target_count" INTEGER NOT NULL DEFAULT 0,
    "sent_count" INTEGER NOT NULL DEFAULT 0,
    "delivered_count" INTEGER NOT NULL DEFAULT 0,
    "response_count" INTEGER NOT NULL DEFAULT 0,
    "conversion_count" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_campaign_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_support_ticket_link" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_number" TEXT NOT NULL,
    "crm_ticket_id" UUID,
    "campus_id" UUID,
    "subject_type" TEXT NOT NULL DEFAULT 'student',
    "student_id" UUID,
    "guardian_id" UUID,
    "staff_profile_id" UUID,
    "category_code" TEXT NOT NULL DEFAULT 'general',
    "priority_code" TEXT NOT NULL DEFAULT 'normal',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status_code" TEXT NOT NULL DEFAULT 'open',
    "assigned_staff_id" UUID,
    "due_at" TIMESTAMP(3),
    "resolved_at" TIMESTAMP(3),
    "resolution_note" TEXT,
    "satisfaction_score" INTEGER,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_support_ticket_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_notification_rule" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "trigger_code" TEXT NOT NULL,
    "channel_codes" JSONB NOT NULL DEFAULT '["in_app"]',
    "template_id" UUID,
    "audience_code" TEXT NOT NULL DEFAULT 'guardians',
    "condition_json" JSONB NOT NULL DEFAULT '{}',
    "delay_minutes" INTEGER NOT NULL DEFAULT 0,
    "quiet_hours_from" TEXT,
    "quiet_hours_to" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_fired_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_notification_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_transport_route" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "direction_code" TEXT NOT NULL DEFAULT 'both',
    "distance_km" DECIMAL(10,2),
    "estimated_minutes" INTEGER,
    "departure_time" TEXT,
    "return_time" TEXT,
    "monthly_fee" DECIMAL(14,2),
    "fee_category_id" UUID,
    "capacity" INTEGER,
    "assigned_count" INTEGER NOT NULL DEFAULT 0,
    "status_code" TEXT NOT NULL DEFAULT 'active',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_transport_route_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_transport_stop" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "route_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "landmark" TEXT,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "pickup_time" TEXT,
    "drop_time" TEXT,
    "monthly_fee" DECIMAL(14,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_transport_stop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_bus" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "route_id" UUID,
    "bus_code" TEXT NOT NULL,
    "plate_number" TEXT NOT NULL,
    "model" TEXT,
    "manufacture_year" INTEGER,
    "seat_capacity" INTEGER NOT NULL DEFAULT 0,
    "driver_staff_id" UUID,
    "attendant_staff_id" UUID,
    "asset_id" UUID,
    "gps_device_id" TEXT,
    "insurance_expiry" DATE,
    "license_expiry" DATE,
    "last_service_on" DATE,
    "next_service_on" DATE,
    "status_code" TEXT NOT NULL DEFAULT 'active',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_bus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_transport_assignment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "academic_year_id" UUID,
    "route_id" UUID NOT NULL,
    "stop_id" UUID,
    "bus_id" UUID,
    "direction_code" TEXT NOT NULL DEFAULT 'both',
    "seat_number" TEXT,
    "monthly_fee" DECIMAL(14,2),
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "status_code" TEXT NOT NULL DEFAULT 'active',
    "last_boarded_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_transport_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_library_book" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "product_id" UUID,
    "accession_number" TEXT NOT NULL,
    "isbn" TEXT,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "publisher" TEXT,
    "edition" TEXT,
    "published_year" INTEGER,
    "language_code" TEXT NOT NULL DEFAULT 'en',
    "category_code" TEXT NOT NULL DEFAULT 'general',
    "dewey_code" TEXT,
    "shelf_location" TEXT,
    "total_copies" INTEGER NOT NULL DEFAULT 1,
    "available_copies" INTEGER NOT NULL DEFAULT 1,
    "issued_copies" INTEGER NOT NULL DEFAULT 0,
    "lost_copies" INTEGER NOT NULL DEFAULT 0,
    "damaged_copies" INTEGER NOT NULL DEFAULT 0,
    "unit_price" DECIMAL(14,2),
    "loan_days" INTEGER NOT NULL DEFAULT 14,
    "is_reference_only" BOOLEAN NOT NULL DEFAULT false,
    "cover_path" TEXT,
    "status_code" TEXT NOT NULL DEFAULT 'available',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_library_book_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_library_issue" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "borrower_type" TEXT NOT NULL DEFAULT 'student',
    "student_id" UUID,
    "staff_profile_id" UUID,
    "issue_number" TEXT NOT NULL,
    "issued_on" DATE NOT NULL,
    "due_on" DATE NOT NULL,
    "returned_on" DATE,
    "renew_count" INTEGER NOT NULL DEFAULT 0,
    "status_code" TEXT NOT NULL DEFAULT 'issued',
    "is_reservation" BOOLEAN NOT NULL DEFAULT false,
    "condition_on_return" TEXT,
    "late_days" INTEGER NOT NULL DEFAULT 0,
    "late_fee_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "damage_fee_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "fee_waived" BOOLEAN NOT NULL DEFAULT false,
    "invoice_id" UUID,
    "issued_by_staff_id" UUID,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_library_issue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_health_note" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "student_id" UUID,
    "staff_profile_id" UUID,
    "note_number" TEXT NOT NULL,
    "note_type" TEXT NOT NULL DEFAULT 'clinic_visit',
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "complaint" TEXT,
    "diagnosis" TEXT,
    "treatment" TEXT,
    "medication_given" TEXT,
    "dosage" TEXT,
    "temperature_c" DECIMAL(6,2),
    "blood_pressure" TEXT,
    "pulse_rate" INTEGER,
    "severity_code" TEXT NOT NULL DEFAULT 'low',
    "attended_by_staff_id" UUID,
    "outcome_code" TEXT NOT NULL DEFAULT 'returned_to_class',
    "referred_to" TEXT,
    "follow_up_on" DATE,
    "parent_notified" BOOLEAN NOT NULL DEFAULT false,
    "parent_notified_at" TIMESTAMP(3),
    "sent_home" BOOLEAN NOT NULL DEFAULT false,
    "document_path" TEXT,
    "is_confidential" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_health_note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_discipline_record" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "campus_id" UUID,
    "student_id" UUID NOT NULL,
    "section_id" UUID,
    "academic_year_id" UUID,
    "record_number" TEXT NOT NULL,
    "record_type" TEXT NOT NULL DEFAULT 'incident',
    "category_code" TEXT NOT NULL DEFAULT 'behavior',
    "severity_code" TEXT NOT NULL DEFAULT 'minor',
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "location" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "points_delta" INTEGER NOT NULL DEFAULT 0,
    "reported_by_staff_id" UUID,
    "witness_names" TEXT,
    "action_code" TEXT,
    "action_detail" TEXT,
    "action_from_date" DATE,
    "action_to_date" DATE,
    "counseling_notes" TEXT,
    "counselor_staff_id" UUID,
    "status_code" TEXT NOT NULL DEFAULT 'open',
    "parent_notified" BOOLEAN NOT NULL DEFAULT false,
    "parent_notified_at" TIMESTAMP(3),
    "parent_acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "resolved_at" TIMESTAMP(3),
    "document_path" TEXT,
    "is_confidential" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "school_discipline_record_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "school_tenant_profile_tenant_id_key" ON "school_tenant_profile"("tenant_id");

-- CreateIndex
CREATE INDEX "school_campus_tenant_active_idx" ON "school_campus"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "school_campus_tenant_code_unique" ON "school_campus"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_year_tenant_current_idx" ON "school_academic_year"("tenant_id", "is_current");

-- CreateIndex
CREATE UNIQUE INDEX "school_year_tenant_code_unique" ON "school_academic_year"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_term_tenant_year_idx" ON "school_term"("tenant_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_term_year_code_unique" ON "school_term"("tenant_id", "academic_year_id", "code");

-- CreateIndex
CREATE INDEX "school_grade_tenant_seq_idx" ON "school_grade_level"("tenant_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "school_grade_tenant_code_unique" ON "school_grade_level"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_class_campus_grade_idx" ON "school_class"("tenant_id", "campus_id", "grade_level_id");

-- CreateIndex
CREATE INDEX "school_class_tenant_year_idx" ON "school_class"("tenant_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_class_year_code_unique" ON "school_class"("tenant_id", "academic_year_id", "code");

-- CreateIndex
CREATE INDEX "school_section_tenant_class_idx" ON "school_section"("tenant_id", "class_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_section_class_code_unique" ON "school_section"("tenant_id", "class_id", "code");

-- CreateIndex
CREATE INDEX "school_subject_tenant_grade_idx" ON "school_subject"("tenant_id", "grade_level_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_subject_tenant_code_unique" ON "school_subject"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_room_tenant_campus_idx" ON "school_room"("tenant_id", "campus_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_room_campus_code_unique" ON "school_room"("tenant_id", "campus_id", "code");

-- CreateIndex
CREATE INDEX "school_bell_tenant_seq_idx" ON "school_bell_period"("tenant_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "school_bell_tenant_code_unique" ON "school_bell_period"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_calendar_tenant_start_idx" ON "school_calendar_event"("tenant_id", "start_date");

-- CreateIndex
CREATE INDEX "school_calendar_tenant_type_idx" ON "school_calendar_event"("tenant_id", "event_type");

-- CreateIndex
CREATE INDEX "school_grading_scale_default_idx" ON "school_grading_scale"("tenant_id", "is_default");

-- CreateIndex
CREATE UNIQUE INDEX "school_grading_scale_code_unique" ON "school_grading_scale"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_grading_band_scale_idx" ON "school_grading_band"("tenant_id", "scale_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_grading_band_unique" ON "school_grading_band"("tenant_id", "scale_id", "grade_label");

-- CreateIndex
CREATE INDEX "school_promotion_rule_grade_idx" ON "school_promotion_rule"("tenant_id", "grade_level_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_promotion_rule_code_unique" ON "school_promotion_rule"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "school_inquiry_source_code_unique" ON "school_inquiry_source"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_inquiry_tenant_status_idx" ON "school_inquiry"("tenant_id", "status_code");

-- CreateIndex
CREATE INDEX "school_inquiry_tenant_followup_idx" ON "school_inquiry"("tenant_id", "follow_up_at");

-- CreateIndex
CREATE UNIQUE INDEX "school_inquiry_number_unique" ON "school_inquiry"("tenant_id", "inquiry_number");

-- CreateIndex
CREATE INDEX "school_application_status_idx" ON "school_application"("tenant_id", "status_code");

-- CreateIndex
CREATE INDEX "school_application_year_grade_idx" ON "school_application"("tenant_id", "academic_year_id", "grade_level_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_application_number_unique" ON "school_application"("tenant_id", "application_number");

-- CreateIndex
CREATE INDEX "school_app_doc_application_idx" ON "school_application_document"("tenant_id", "application_id");

-- CreateIndex
CREATE INDEX "school_interview_application_idx" ON "school_interview"("tenant_id", "application_id");

-- CreateIndex
CREATE INDEX "school_interview_scheduled_idx" ON "school_interview"("tenant_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "school_test_application_idx" ON "school_test"("tenant_id", "application_id");

-- CreateIndex
CREATE INDEX "school_test_scheduled_idx" ON "school_test"("tenant_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "school_enrollment_section_status_idx" ON "school_enrollment"("tenant_id", "section_id", "status_code");

-- CreateIndex
CREATE INDEX "school_enrollment_student_current_idx" ON "school_enrollment"("tenant_id", "student_id", "is_current");

-- CreateIndex
CREATE UNIQUE INDEX "school_enrollment_student_year_unique" ON "school_enrollment"("tenant_id", "student_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "school_app_history_application_idx" ON "school_application_status_history"("tenant_id", "application_id");

-- CreateIndex
CREATE INDEX "school_student_tenant_status_idx" ON "school_student"("tenant_id", "status_code");

-- CreateIndex
CREATE INDEX "school_student_section_idx" ON "school_student"("tenant_id", "current_section_id");

-- CreateIndex
CREATE INDEX "school_student_name_idx" ON "school_student"("tenant_id", "last_name", "first_name");

-- CreateIndex
CREATE UNIQUE INDEX "school_student_code_unique" ON "school_student"("tenant_id", "student_code");

-- CreateIndex
CREATE INDEX "school_guardian_tenant_phone_idx" ON "school_guardian"("tenant_id", "phone");

-- CreateIndex
CREATE INDEX "school_guardian_tenant_name_idx" ON "school_guardian"("tenant_id", "last_name");

-- CreateIndex
CREATE INDEX "school_student_guardian_guardian_idx" ON "school_student_guardian"("tenant_id", "guardian_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_student_guardian_unique" ON "school_student_guardian"("tenant_id", "student_id", "guardian_id");

-- CreateIndex
CREATE INDEX "school_student_doc_student_idx" ON "school_student_document"("tenant_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_student_health_profile_student_id_key" ON "school_student_health_profile"("student_id");

-- CreateIndex
CREATE INDEX "school_health_profile_tenant_idx" ON "school_student_health_profile"("tenant_id");

-- CreateIndex
CREATE INDEX "school_transfer_student_idx" ON "school_student_transfer"("tenant_id", "student_id");

-- CreateIndex
CREATE INDEX "school_transfer_status_idx" ON "school_student_transfer"("tenant_id", "status_code");

-- CreateIndex
CREATE INDEX "school_student_history_student_idx" ON "school_student_status_history"("tenant_id", "student_id");

-- CreateIndex
CREATE INDEX "school_att_session_date_idx" ON "school_attendance_session"("tenant_id", "session_date");

-- CreateIndex
CREATE INDEX "school_att_session_section_idx" ON "school_attendance_session"("tenant_id", "section_id", "session_date");

-- CreateIndex
CREATE UNIQUE INDEX "school_att_session_unique" ON "school_attendance_session"("tenant_id", "section_id", "session_date", "bell_period_id");

-- CreateIndex
CREATE INDEX "school_student_att_student_idx" ON "school_student_attendance"("tenant_id", "student_id", "session_date");

-- CreateIndex
CREATE INDEX "school_student_att_date_status_idx" ON "school_student_attendance"("tenant_id", "session_date", "status_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_student_att_session_unique" ON "school_student_attendance"("tenant_id", "session_id", "student_id");

-- CreateIndex
CREATE INDEX "school_staff_att_date_idx" ON "school_staff_attendance"("tenant_id", "attendance_date");

-- CreateIndex
CREATE UNIQUE INDEX "school_staff_att_day_unique" ON "school_staff_attendance"("tenant_id", "staff_profile_id", "attendance_date");

-- CreateIndex
CREATE INDEX "school_att_exception_student_idx" ON "school_attendance_exception"("tenant_id", "student_id", "from_date");

-- CreateIndex
CREATE INDEX "school_att_exception_status_idx" ON "school_attendance_exception"("tenant_id", "status_code");

-- CreateIndex
CREATE INDEX "school_timetable_teacher_idx" ON "school_timetable"("tenant_id", "teacher_staff_id", "day_of_week");

-- CreateIndex
CREATE INDEX "school_timetable_room_idx" ON "school_timetable"("tenant_id", "room_id", "day_of_week");

-- CreateIndex
CREATE INDEX "school_timetable_year_term_idx" ON "school_timetable"("tenant_id", "academic_year_id", "term_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_timetable_slot_unique" ON "school_timetable"("tenant_id", "section_id", "day_of_week", "bell_period_id");

-- CreateIndex
CREATE INDEX "school_substitution_date_idx" ON "school_timetable_substitution"("tenant_id", "substitute_date");

-- CreateIndex
CREATE INDEX "school_substitution_staff_idx" ON "school_timetable_substitution"("tenant_id", "substitute_staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_substitution_unique" ON "school_timetable_substitution"("tenant_id", "timetable_id", "substitute_date");

-- CreateIndex
CREATE INDEX "school_exam_year_term_idx" ON "school_exam"("tenant_id", "academic_year_id", "term_id");

-- CreateIndex
CREATE INDEX "school_exam_status_idx" ON "school_exam"("tenant_id", "status_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_exam_tenant_code_unique" ON "school_exam"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_exam_subject_exam_idx" ON "school_exam_subject"("tenant_id", "exam_id");

-- CreateIndex
CREATE INDEX "school_exam_subject_date_idx" ON "school_exam_subject"("tenant_id", "exam_date");

-- CreateIndex
CREATE UNIQUE INDEX "school_exam_subject_unique" ON "school_exam_subject"("tenant_id", "exam_id", "subject_id", "section_id");

-- CreateIndex
CREATE INDEX "school_assessment_section_idx" ON "school_assessment"("tenant_id", "section_id", "subject_id");

-- CreateIndex
CREATE INDEX "school_assessment_due_idx" ON "school_assessment"("tenant_id", "due_on");

-- CreateIndex
CREATE UNIQUE INDEX "school_assessment_code_unique" ON "school_assessment"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_grade_entry_section_idx" ON "school_grade_entry"("tenant_id", "section_id", "subject_id");

-- CreateIndex
CREATE INDEX "school_grade_entry_student_idx" ON "school_grade_entry"("tenant_id", "student_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_grade_entry_exam_unique" ON "school_grade_entry"("tenant_id", "student_id", "exam_subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_grade_entry_assessment_unique" ON "school_grade_entry"("tenant_id", "student_id", "assessment_id");

-- CreateIndex
CREATE INDEX "school_report_card_section_idx" ON "school_report_card"("tenant_id", "section_id", "status_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_report_card_number_unique" ON "school_report_card"("tenant_id", "card_number");

-- CreateIndex
CREATE UNIQUE INDEX "school_report_card_student_exam_unique" ON "school_report_card"("tenant_id", "student_id", "exam_id");

-- CreateIndex
CREATE INDEX "school_report_card_line_card_idx" ON "school_report_card_line"("tenant_id", "report_card_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_report_card_line_unique" ON "school_report_card_line"("tenant_id", "report_card_id", "subject_id");

-- CreateIndex
CREATE INDEX "school_promotion_result_year_idx" ON "school_promotion_result"("tenant_id", "academic_year_id", "decision_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_promotion_result_unique" ON "school_promotion_result"("tenant_id", "student_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "school_fee_category_active_idx" ON "school_fee_category"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "school_fee_category_code_unique" ON "school_fee_category"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_fee_structure_year_idx" ON "school_fee_structure"("tenant_id", "academic_year_id", "grade_level_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_fee_structure_code_unique" ON "school_fee_structure"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_fee_line_structure_idx" ON "school_fee_structure_line"("tenant_id", "fee_structure_id");

-- CreateIndex
CREATE INDEX "school_invoice_student_idx" ON "school_student_invoice"("tenant_id", "student_id", "status_code");

-- CreateIndex
CREATE INDEX "school_invoice_due_status_idx" ON "school_student_invoice"("tenant_id", "due_date", "payment_status");

-- CreateIndex
CREATE INDEX "school_invoice_year_term_idx" ON "school_student_invoice"("tenant_id", "academic_year_id", "term_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_invoice_number_unique" ON "school_student_invoice"("tenant_id", "invoice_number");

-- CreateIndex
CREATE INDEX "school_invoice_item_invoice_idx" ON "school_student_invoice_item"("tenant_id", "invoice_id");

-- CreateIndex
CREATE INDEX "school_installment_student_idx" ON "school_fee_installment"("tenant_id", "student_id", "status_code");

-- CreateIndex
CREATE INDEX "school_installment_due_idx" ON "school_fee_installment"("tenant_id", "due_date");

-- CreateIndex
CREATE INDEX "school_payment_student_idx" ON "school_student_payment"("tenant_id", "student_id", "payment_date");

-- CreateIndex
CREATE INDEX "school_payment_invoice_idx" ON "school_student_payment"("tenant_id", "invoice_id");

-- CreateIndex
CREATE INDEX "school_payment_date_idx" ON "school_student_payment"("tenant_id", "payment_date");

-- CreateIndex
CREATE UNIQUE INDEX "school_payment_number_unique" ON "school_student_payment"("tenant_id", "payment_number");

-- CreateIndex
CREATE INDEX "school_scholarship_student_idx" ON "school_scholarship"("tenant_id", "student_id", "status_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_scholarship_code_unique" ON "school_scholarship"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_discount_rule_active_idx" ON "school_discount_rule"("tenant_id", "is_active", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "school_discount_rule_code_unique" ON "school_discount_rule"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_penalty_rule_active_idx" ON "school_fee_penalty_rule"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "school_penalty_rule_code_unique" ON "school_fee_penalty_rule"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_refund_student_idx" ON "school_fee_refund"("tenant_id", "student_id");

-- CreateIndex
CREATE INDEX "school_refund_status_idx" ON "school_fee_refund"("tenant_id", "status_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_refund_number_unique" ON "school_fee_refund"("tenant_id", "refund_number");

-- CreateIndex
CREATE INDEX "school_staff_status_type_idx" ON "school_staff_profile"("tenant_id", "status_code", "staff_type");

-- CreateIndex
CREATE INDEX "school_staff_employee_idx" ON "school_staff_profile"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "school_staff_profile_idx" ON "school_staff_profile"("tenant_id", "profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_staff_code_unique" ON "school_staff_profile"("tenant_id", "staff_code");

-- CreateIndex
CREATE INDEX "school_teacher_assign_staff_idx" ON "school_teacher_assignment"("tenant_id", "staff_profile_id", "status_code");

-- CreateIndex
CREATE INDEX "school_teacher_assign_section_idx" ON "school_teacher_assignment"("tenant_id", "section_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_teacher_assignment_unique" ON "school_teacher_assignment"("tenant_id", "staff_profile_id", "section_id", "subject_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "school_contract_staff_idx" ON "school_staff_contract"("tenant_id", "staff_profile_id", "status_code");

-- CreateIndex
CREATE INDEX "school_contract_end_idx" ON "school_staff_contract"("tenant_id", "end_date");

-- CreateIndex
CREATE UNIQUE INDEX "school_contract_number_unique" ON "school_staff_contract"("tenant_id", "contract_number");

-- CreateIndex
CREATE INDEX "school_leave_staff_idx" ON "school_leave_request"("tenant_id", "staff_profile_id", "status_code");

-- CreateIndex
CREATE INDEX "school_leave_from_idx" ON "school_leave_request"("tenant_id", "from_date");

-- CreateIndex
CREATE UNIQUE INDEX "school_leave_number_unique" ON "school_leave_request"("tenant_id", "request_number");

-- CreateIndex
CREATE INDEX "school_payroll_link_period_idx" ON "school_payroll_link"("tenant_id", "period_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_payroll_link_period_unique" ON "school_payroll_link"("tenant_id", "staff_profile_id", "period_code");

-- CreateIndex
CREATE INDEX "school_stock_issue_student_idx" ON "school_stock_issue"("tenant_id", "student_id");

-- CreateIndex
CREATE INDEX "school_stock_issue_date_idx" ON "school_stock_issue"("tenant_id", "issue_date");

-- CreateIndex
CREATE UNIQUE INDEX "school_stock_issue_number_unique" ON "school_stock_issue"("tenant_id", "issue_number");

-- CreateIndex
CREATE INDEX "school_item_usage_product_idx" ON "school_item_usage"("tenant_id", "product_id", "used_on");

-- CreateIndex
CREATE INDEX "school_item_usage_issue_idx" ON "school_item_usage"("tenant_id", "stock_issue_id");

-- CreateIndex
CREATE INDEX "school_asset_status_idx" ON "school_asset_assignment"("tenant_id", "status_code");

-- CreateIndex
CREATE INDEX "school_asset_location_idx" ON "school_asset_assignment"("tenant_id", "campus_id", "room_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_asset_tag_unique" ON "school_asset_assignment"("tenant_id", "asset_tag");

-- CreateIndex
CREATE INDEX "school_pr_link_status_idx" ON "school_purchase_request_link"("tenant_id", "status_code");

-- CreateIndex
CREATE INDEX "school_pr_link_req_idx" ON "school_purchase_request_link"("tenant_id", "purchase_requisition_id");

-- CreateIndex
CREATE INDEX "school_msg_template_category_idx" ON "school_message_template"("tenant_id", "category_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_msg_template_code_unique" ON "school_message_template"("tenant_id", "code", "language_code");

-- CreateIndex
CREATE INDEX "school_parent_msg_guardian_idx" ON "school_parent_message"("tenant_id", "guardian_id", "created_at");

-- CreateIndex
CREATE INDEX "school_parent_msg_student_idx" ON "school_parent_message"("tenant_id", "student_id");

-- CreateIndex
CREATE INDEX "school_parent_msg_status_idx" ON "school_parent_message"("tenant_id", "status_code");

-- CreateIndex
CREATE INDEX "school_campaign_status_idx" ON "school_campaign_link"("tenant_id", "status_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_campaign_code_unique" ON "school_campaign_link"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_ticket_status_idx" ON "school_support_ticket_link"("tenant_id", "status_code", "priority_code");

-- CreateIndex
CREATE INDEX "school_ticket_student_idx" ON "school_support_ticket_link"("tenant_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_ticket_number_unique" ON "school_support_ticket_link"("tenant_id", "ticket_number");

-- CreateIndex
CREATE INDEX "school_notification_rule_trigger_idx" ON "school_notification_rule"("tenant_id", "trigger_code", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "school_notification_rule_code_unique" ON "school_notification_rule"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_route_active_idx" ON "school_transport_route"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "school_route_code_unique" ON "school_transport_route"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "school_stop_route_seq_idx" ON "school_transport_stop"("tenant_id", "route_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "school_stop_route_code_unique" ON "school_transport_stop"("tenant_id", "route_id", "code");

-- CreateIndex
CREATE INDEX "school_bus_route_idx" ON "school_bus"("tenant_id", "route_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_bus_code_unique" ON "school_bus"("tenant_id", "bus_code");

-- CreateIndex
CREATE INDEX "school_transport_assign_route_idx" ON "school_transport_assignment"("tenant_id", "route_id", "status_code");

-- CreateIndex
CREATE INDEX "school_transport_assign_student_idx" ON "school_transport_assignment"("tenant_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_transport_assign_unique" ON "school_transport_assignment"("tenant_id", "student_id", "route_id", "start_date");

-- CreateIndex
CREATE INDEX "school_book_title_idx" ON "school_library_book"("tenant_id", "title");

-- CreateIndex
CREATE INDEX "school_book_category_idx" ON "school_library_book"("tenant_id", "category_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_book_accession_unique" ON "school_library_book"("tenant_id", "accession_number");

-- CreateIndex
CREATE INDEX "school_library_issue_book_idx" ON "school_library_issue"("tenant_id", "book_id", "status_code");

-- CreateIndex
CREATE INDEX "school_library_issue_student_idx" ON "school_library_issue"("tenant_id", "student_id", "status_code");

-- CreateIndex
CREATE INDEX "school_library_issue_due_idx" ON "school_library_issue"("tenant_id", "due_on", "status_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_library_issue_number_unique" ON "school_library_issue"("tenant_id", "issue_number");

-- CreateIndex
CREATE INDEX "school_health_note_student_idx" ON "school_health_note"("tenant_id", "student_id", "occurred_at");

-- CreateIndex
CREATE INDEX "school_health_note_date_idx" ON "school_health_note"("tenant_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "school_health_note_number_unique" ON "school_health_note"("tenant_id", "note_number");

-- CreateIndex
CREATE INDEX "school_discipline_student_idx" ON "school_discipline_record"("tenant_id", "student_id", "occurred_at");

-- CreateIndex
CREATE INDEX "school_discipline_status_idx" ON "school_discipline_record"("tenant_id", "status_code", "severity_code");

-- CreateIndex
CREATE UNIQUE INDEX "school_discipline_number_unique" ON "school_discipline_record"("tenant_id", "record_number");

-- AddForeignKey
ALTER TABLE "school_tenant_profile" ADD CONSTRAINT "school_tenant_profile_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_campus" ADD CONSTRAINT "school_campus_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_academic_year" ADD CONSTRAINT "school_academic_year_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_term" ADD CONSTRAINT "school_term_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_grade_level" ADD CONSTRAINT "school_grade_level_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_class" ADD CONSTRAINT "school_class_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_section" ADD CONSTRAINT "school_section_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_subject" ADD CONSTRAINT "school_subject_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_room" ADD CONSTRAINT "school_room_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_bell_period" ADD CONSTRAINT "school_bell_period_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_calendar_event" ADD CONSTRAINT "school_calendar_event_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_grading_scale" ADD CONSTRAINT "school_grading_scale_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_grading_band" ADD CONSTRAINT "school_grading_band_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_promotion_rule" ADD CONSTRAINT "school_promotion_rule_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_inquiry_source" ADD CONSTRAINT "school_inquiry_source_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_inquiry" ADD CONSTRAINT "school_inquiry_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_application" ADD CONSTRAINT "school_application_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_application_document" ADD CONSTRAINT "school_application_document_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_interview" ADD CONSTRAINT "school_interview_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_test" ADD CONSTRAINT "school_test_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_enrollment" ADD CONSTRAINT "school_enrollment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_application_status_history" ADD CONSTRAINT "school_application_status_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student" ADD CONSTRAINT "school_student_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_guardian" ADD CONSTRAINT "school_guardian_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student_guardian" ADD CONSTRAINT "school_student_guardian_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student_document" ADD CONSTRAINT "school_student_document_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student_health_profile" ADD CONSTRAINT "school_student_health_profile_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student_transfer" ADD CONSTRAINT "school_student_transfer_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student_status_history" ADD CONSTRAINT "school_student_status_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_attendance_session" ADD CONSTRAINT "school_attendance_session_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student_attendance" ADD CONSTRAINT "school_student_attendance_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_staff_attendance" ADD CONSTRAINT "school_staff_attendance_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_attendance_exception" ADD CONSTRAINT "school_attendance_exception_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_timetable" ADD CONSTRAINT "school_timetable_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_timetable_substitution" ADD CONSTRAINT "school_timetable_substitution_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_exam" ADD CONSTRAINT "school_exam_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_exam_subject" ADD CONSTRAINT "school_exam_subject_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_assessment" ADD CONSTRAINT "school_assessment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_grade_entry" ADD CONSTRAINT "school_grade_entry_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_report_card" ADD CONSTRAINT "school_report_card_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_report_card_line" ADD CONSTRAINT "school_report_card_line_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_promotion_result" ADD CONSTRAINT "school_promotion_result_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_fee_category" ADD CONSTRAINT "school_fee_category_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_fee_structure" ADD CONSTRAINT "school_fee_structure_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_fee_structure_line" ADD CONSTRAINT "school_fee_structure_line_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student_invoice" ADD CONSTRAINT "school_student_invoice_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student_invoice_item" ADD CONSTRAINT "school_student_invoice_item_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_fee_installment" ADD CONSTRAINT "school_fee_installment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_student_payment" ADD CONSTRAINT "school_student_payment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_scholarship" ADD CONSTRAINT "school_scholarship_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_discount_rule" ADD CONSTRAINT "school_discount_rule_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_fee_penalty_rule" ADD CONSTRAINT "school_fee_penalty_rule_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_fee_refund" ADD CONSTRAINT "school_fee_refund_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_staff_profile" ADD CONSTRAINT "school_staff_profile_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_teacher_assignment" ADD CONSTRAINT "school_teacher_assignment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_staff_contract" ADD CONSTRAINT "school_staff_contract_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_leave_request" ADD CONSTRAINT "school_leave_request_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_payroll_link" ADD CONSTRAINT "school_payroll_link_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_stock_issue" ADD CONSTRAINT "school_stock_issue_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_item_usage" ADD CONSTRAINT "school_item_usage_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_asset_assignment" ADD CONSTRAINT "school_asset_assignment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_purchase_request_link" ADD CONSTRAINT "school_purchase_request_link_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_message_template" ADD CONSTRAINT "school_message_template_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_parent_message" ADD CONSTRAINT "school_parent_message_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_campaign_link" ADD CONSTRAINT "school_campaign_link_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_support_ticket_link" ADD CONSTRAINT "school_support_ticket_link_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_notification_rule" ADD CONSTRAINT "school_notification_rule_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_transport_route" ADD CONSTRAINT "school_transport_route_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_transport_stop" ADD CONSTRAINT "school_transport_stop_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_bus" ADD CONSTRAINT "school_bus_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_transport_assignment" ADD CONSTRAINT "school_transport_assignment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_library_book" ADD CONSTRAINT "school_library_book_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_library_issue" ADD CONSTRAINT "school_library_issue_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_health_note" ADD CONSTRAINT "school_health_note_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_discipline_record" ADD CONSTRAINT "school_discipline_record_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

