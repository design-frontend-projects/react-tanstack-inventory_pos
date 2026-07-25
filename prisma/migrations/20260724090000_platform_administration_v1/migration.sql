-- Migration: Platform Administration module (Super Owner / SaaS tier) - v1
-- 27 Plat* enums + 23 plat_ tables + additive columns on tenant_accounts and
-- owner_subscription_plans / owner_tenant_subscriptions.
-- Generated via 'prisma migrate diff --from-schema <HEAD> --to-schema <new>' so it
-- contains ONLY platform changes (no pre-existing drift). Apply with 'migrate deploy'.

-- CreateEnum
CREATE TYPE "PlatUserStatus" AS ENUM ('active', 'suspended', 'disabled');

-- CreateEnum
CREATE TYPE "PlatDomainStatus" AS ENUM ('pending', 'verified', 'disabled');

-- CreateEnum
CREATE TYPE "PlatModuleStatus" AS ENUM ('active', 'beta', 'coming_soon', 'deprecated');

-- CreateEnum
CREATE TYPE "PlatModuleTier" AS ENUM ('standard', 'premium');

-- CreateEnum
CREATE TYPE "PlatTenantModuleState" AS ENUM ('enabled', 'disabled', 'trial');

-- CreateEnum
CREATE TYPE "PlatSubscriptionEventType" AS ENUM ('created', 'renewed', 'upgraded', 'downgraded', 'canceled', 'paused', 'resumed', 'extended', 'refunded', 'trial_started', 'trial_ended', 'status_changed');

-- CreateEnum
CREATE TYPE "PlatInvoiceStatus" AS ENUM ('draft', 'issued', 'paid', 'overdue', 'void', 'refunded');

-- CreateEnum
CREATE TYPE "PlatPaymentMethod" AS ENUM ('manual', 'bank_transfer', 'card', 'cash', 'other');

-- CreateEnum
CREATE TYPE "PlatPaymentStatus" AS ENUM ('pending', 'completed', 'failed', 'refunded');

-- CreateEnum
CREATE TYPE "PlatSettingValueType" AS ENUM ('string', 'number', 'boolean', 'json', 'secret');

-- CreateEnum
CREATE TYPE "PlatFlagScopeType" AS ENUM ('tenant', 'plan', 'country');

-- CreateEnum
CREATE TYPE "PlatFlagEnvironment" AS ENUM ('all', 'production', 'staging', 'development');

-- CreateEnum
CREATE TYPE "PlatTicketStatus" AS ENUM ('open', 'in_progress', 'pending_customer', 'escalated', 'resolved', 'closed');

-- CreateEnum
CREATE TYPE "PlatTicketPriority" AS ENUM ('low', 'medium', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "PlatTicketType" AS ENUM ('question', 'incident', 'problem', 'feature_request', 'billing');

-- CreateEnum
CREATE TYPE "PlatMessageAuthorType" AS ENUM ('platform', 'customer', 'system');

-- CreateEnum
CREATE TYPE "PlatKbArticleStatus" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "PlatInquiryType" AS ENUM ('sales', 'demo', 'support', 'feature_request', 'partnership', 'contact', 'reseller', 'consultation');

-- CreateEnum
CREATE TYPE "PlatInquiryStatus" AS ENUM ('new', 'in_review', 'qualified', 'converted', 'closed', 'spam');

-- CreateEnum
CREATE TYPE "PlatNotificationChannel" AS ENUM ('email', 'sms', 'push', 'whatsapp', 'in_app', 'webhook');

-- CreateEnum
CREATE TYPE "PlatCampaignAudience" AS ENUM ('all_tenants', 'plan', 'tenant_list', 'platform_users');

-- CreateEnum
CREATE TYPE "PlatCampaignStatus" AS ENUM ('draft', 'scheduled', 'sending', 'sent', 'canceled', 'failed');

-- CreateEnum
CREATE TYPE "PlatDeliveryStatus" AS ENUM ('pending', 'sent', 'failed', 'read');

-- CreateEnum
CREATE TYPE "PlatIpRuleType" AS ENUM ('allow', 'block');

-- CreateEnum
CREATE TYPE "PlatLoginEventType" AS ENUM ('sign_in', 'sign_out', 'failed', 'password_reset', 'forced_logout');

-- CreateEnum
CREATE TYPE "PlatSecuritySeverity" AS ENUM ('info', 'warning', 'critical');

-- CreateEnum
CREATE TYPE "PlatSecurityCategory" AS ENUM ('auth', 'access', 'config', 'data', 'threat');

-- AlterTable
ALTER TABLE "tenant_accounts" ADD COLUMN     "archived_at" TIMESTAMP(3),
ADD COLUMN     "contact_email" TEXT,
ADD COLUMN     "contact_phone" TEXT,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "default_currency" TEXT,
ADD COLUMN     "default_locale" TEXT,
ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "industry" TEXT,
ADD COLUMN     "logo_url" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "registration_number" TEXT,
ADD COLUMN     "suspend_reason" TEXT,
ADD COLUMN     "suspended_at" TIMESTAMP(3),
ADD COLUMN     "tax_number" TEXT,
ADD COLUMN     "website" TEXT;

-- AlterTable
ALTER TABLE "owner_subscription_plans" ADD COLUMN     "badge" TEXT,
ADD COLUMN     "is_archived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_public" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "owner_tenant_subscriptions" ADD COLUMN     "auto_renew" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "cancel_reason" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "paused_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "plat_users" (
    "id" UUID NOT NULL,
    "profile_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "status" "PlatUserStatus" NOT NULL DEFAULT 'active',
    "is_owner" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "last_seen_at" TIMESTAMP(3),
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_user_permissions" (
    "id" UUID NOT NULL,
    "plat_user_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "is_allowed" BOOLEAN NOT NULL,
    "assigned_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plat_user_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_tenant_domains" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "domain" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "status" "PlatDomainStatus" NOT NULL DEFAULT 'pending',
    "verified_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_tenant_domains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_tenant_limit_overrides" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "limit_code" TEXT NOT NULL,
    "limit_value" INTEGER,
    "note" TEXT,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plat_tenant_limit_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_tenant_usage_snapshots" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "snapshot_date" DATE NOT NULL,
    "users_count" INTEGER NOT NULL DEFAULT 0,
    "products_count" INTEGER NOT NULL DEFAULT 0,
    "orders_count" INTEGER NOT NULL DEFAULT 0,
    "employees_count" INTEGER NOT NULL DEFAULT 0,
    "storage_bytes" BIGINT NOT NULL DEFAULT 0,
    "api_calls" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plat_tenant_usage_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_impersonation_sessions" (
    "id" UUID NOT NULL,
    "plat_user_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reason" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plat_impersonation_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_subscription_events" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "event_type" "PlatSubscriptionEventType" NOT NULL,
    "from_plan_id" UUID,
    "to_plan_id" UUID,
    "effective_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amount" DECIMAL(12,2),
    "currency" TEXT,
    "notes" TEXT,
    "actor_profile_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plat_subscription_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_invoices" (
    "id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "tenant_id" UUID NOT NULL,
    "subscription_id" UUID,
    "status" "PlatInvoiceStatus" NOT NULL DEFAULT 'draft',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "amount_paid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "issue_date" TIMESTAMP(3),
    "due_date" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "period_start" TIMESTAMP(3),
    "period_end" TIMESTAMP(3),
    "notes" TEXT,
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_invoice_lines" (
    "id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL DEFAULT 1,
    "unit_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plat_invoice_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_payments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "invoice_id" UUID,
    "method" "PlatPaymentMethod" NOT NULL DEFAULT 'manual',
    "status" "PlatPaymentStatus" NOT NULL DEFAULT 'completed',
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "reference" TEXT,
    "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "refunded_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_modules" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "description" TEXT,
    "category" TEXT,
    "icon" TEXT,
    "status" "PlatModuleStatus" NOT NULL DEFAULT 'active',
    "tier" "PlatModuleTier" NOT NULL DEFAULT 'standard',
    "is_mandatory" BOOLEAN NOT NULL DEFAULT false,
    "is_globally_enabled" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_tenant_modules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "plat_module_id" UUID NOT NULL,
    "state" "PlatTenantModuleState" NOT NULL DEFAULT 'enabled',
    "trial_ends_at" TIMESTAMP(3),
    "scheduled_enable_at" TIMESTAMP(3),
    "scheduled_disable_at" TIMESTAMP(3),
    "note" TEXT,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plat_tenant_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_plan_modules" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "plat_module_id" UUID NOT NULL,
    "is_included" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plat_plan_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_settings" (
    "id" UUID NOT NULL,
    "group_key" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL DEFAULT 'null',
    "value_type" "PlatSettingValueType" NOT NULL DEFAULT 'string',
    "is_secret" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plat_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_feature_flags" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "rollout_percentage" INTEGER NOT NULL DEFAULT 100,
    "environment" "PlatFlagEnvironment" NOT NULL DEFAULT 'all',
    "min_version" TEXT,
    "scheduled_enable_at" TIMESTAMP(3),
    "scheduled_disable_at" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_feature_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_feature_flag_assignments" (
    "id" UUID NOT NULL,
    "flag_id" UUID NOT NULL,
    "scope_type" "PlatFlagScopeType" NOT NULL,
    "scope_value" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plat_feature_flag_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_support_tickets" (
    "id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "tenant_id" UUID,
    "requester_profile_id" UUID,
    "requester_email" TEXT,
    "requester_name" TEXT,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "type" "PlatTicketType" NOT NULL DEFAULT 'question',
    "priority" "PlatTicketPriority" NOT NULL DEFAULT 'medium',
    "status" "PlatTicketStatus" NOT NULL DEFAULT 'open',
    "assigned_plat_user_id" UUID,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "first_response_at" TIMESTAMP(3),
    "escalated_at" TIMESTAMP(3),
    "resolved_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_support_messages" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_type" "PlatMessageAuthorType" NOT NULL DEFAULT 'platform',
    "author_profile_id" UUID,
    "author_name" TEXT,
    "body" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "attachments" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plat_support_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_kb_articles" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "category" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "PlatKbArticleStatus" NOT NULL DEFAULT 'draft',
    "author_profile_id" UUID,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_kb_articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_inquiries" (
    "id" UUID NOT NULL,
    "type" "PlatInquiryType" NOT NULL DEFAULT 'contact',
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "company" TEXT,
    "country" TEXT,
    "subject" TEXT,
    "message" TEXT NOT NULL,
    "status" "PlatInquiryStatus" NOT NULL DEFAULT 'new',
    "source" TEXT,
    "assigned_plat_user_id" UUID,
    "converted_entity_type" TEXT,
    "converted_entity_id" UUID,
    "converted_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_notification_templates" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel" "PlatNotificationChannel" NOT NULL DEFAULT 'in_app',
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "variables" JSONB NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_notification_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_campaigns" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "channel" "PlatNotificationChannel" NOT NULL DEFAULT 'in_app',
    "template_id" UUID,
    "subject" TEXT,
    "body" TEXT,
    "audience_type" "PlatCampaignAudience" NOT NULL DEFAULT 'all_tenants',
    "audience_filter" JSONB NOT NULL DEFAULT '{}',
    "status" "PlatCampaignStatus" NOT NULL DEFAULT 'draft',
    "scheduled_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "total_recipients" INTEGER NOT NULL DEFAULT 0,
    "sent_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_notification_deliveries" (
    "id" UUID NOT NULL,
    "campaign_id" UUID,
    "channel" "PlatNotificationChannel" NOT NULL DEFAULT 'in_app',
    "tenant_id" UUID,
    "recipient_profile_id" UUID,
    "recipient_address" TEXT,
    "title" TEXT,
    "body" TEXT NOT NULL,
    "status" "PlatDeliveryStatus" NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "sent_at" TIMESTAMP(3),
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plat_notification_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_api_keys" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "hashed_key" TEXT NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "last_used_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plat_api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_ip_rules" (
    "id" UUID NOT NULL,
    "type" "PlatIpRuleType" NOT NULL DEFAULT 'block',
    "cidr" TEXT NOT NULL,
    "reason" TEXT,
    "expires_at" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "plat_ip_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_login_events" (
    "id" UUID NOT NULL,
    "profile_id" UUID,
    "email" TEXT NOT NULL,
    "event_type" "PlatLoginEventType" NOT NULL DEFAULT 'sign_in',
    "ip_address" TEXT,
    "user_agent" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plat_login_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plat_security_events" (
    "id" UUID NOT NULL,
    "severity" "PlatSecuritySeverity" NOT NULL DEFAULT 'info',
    "category" "PlatSecurityCategory" NOT NULL DEFAULT 'auth',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "profile_id" UUID,
    "tenant_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "resolved_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plat_security_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plat_users_profile_id_key" ON "plat_users"("profile_id");

-- CreateIndex
CREATE INDEX "plat_users_role_idx" ON "plat_users"("role_id");

-- CreateIndex
CREATE INDEX "plat_users_status_idx" ON "plat_users"("status");

-- CreateIndex
CREATE INDEX "plat_user_permissions_permission_idx" ON "plat_user_permissions"("permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "plat_user_permissions_user_permission_unique" ON "plat_user_permissions"("plat_user_id", "permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "plat_tenant_domains_domain_key" ON "plat_tenant_domains"("domain");

-- CreateIndex
CREATE INDEX "plat_tenant_domains_tenant_status_idx" ON "plat_tenant_domains"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "plat_tenant_limit_overrides_tenant_code_unique" ON "plat_tenant_limit_overrides"("tenant_id", "limit_code");

-- CreateIndex
CREATE INDEX "plat_tenant_usage_snapshots_date_idx" ON "plat_tenant_usage_snapshots"("snapshot_date");

-- CreateIndex
CREATE UNIQUE INDEX "plat_tenant_usage_snapshots_tenant_date_unique" ON "plat_tenant_usage_snapshots"("tenant_id", "snapshot_date");

-- CreateIndex
CREATE INDEX "plat_impersonation_sessions_user_ended_idx" ON "plat_impersonation_sessions"("plat_user_id", "ended_at");

-- CreateIndex
CREATE INDEX "plat_impersonation_sessions_tenant_idx" ON "plat_impersonation_sessions"("tenant_id");

-- CreateIndex
CREATE INDEX "plat_subscription_events_subscription_created_idx" ON "plat_subscription_events"("subscription_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "plat_invoices_number_key" ON "plat_invoices"("number");

-- CreateIndex
CREATE INDEX "plat_invoices_tenant_status_idx" ON "plat_invoices"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "plat_invoices_status_due_idx" ON "plat_invoices"("status", "due_date");

-- CreateIndex
CREATE INDEX "plat_invoice_lines_invoice_idx" ON "plat_invoice_lines"("invoice_id");

-- CreateIndex
CREATE INDEX "plat_payments_tenant_paid_idx" ON "plat_payments"("tenant_id", "paid_at");

-- CreateIndex
CREATE INDEX "plat_payments_status_paid_idx" ON "plat_payments"("status", "paid_at");

-- CreateIndex
CREATE UNIQUE INDEX "plat_modules_code_key" ON "plat_modules"("code");

-- CreateIndex
CREATE INDEX "plat_modules_status_order_idx" ON "plat_modules"("status", "sort_order");

-- CreateIndex
CREATE INDEX "plat_tenant_modules_module_state_idx" ON "plat_tenant_modules"("plat_module_id", "state");

-- CreateIndex
CREATE UNIQUE INDEX "plat_tenant_modules_tenant_module_unique" ON "plat_tenant_modules"("tenant_id", "plat_module_id");

-- CreateIndex
CREATE INDEX "plat_plan_modules_module_idx" ON "plat_plan_modules"("plat_module_id");

-- CreateIndex
CREATE UNIQUE INDEX "plat_plan_modules_plan_module_unique" ON "plat_plan_modules"("plan_id", "plat_module_id");

-- CreateIndex
CREATE INDEX "plat_settings_group_idx" ON "plat_settings"("group_key");

-- CreateIndex
CREATE UNIQUE INDEX "plat_settings_group_key_unique" ON "plat_settings"("group_key", "key");

-- CreateIndex
CREATE UNIQUE INDEX "plat_feature_flags_key_key" ON "plat_feature_flags"("key");

-- CreateIndex
CREATE UNIQUE INDEX "plat_feature_flag_assignments_flag_scope_unique" ON "plat_feature_flag_assignments"("flag_id", "scope_type", "scope_value");

-- CreateIndex
CREATE UNIQUE INDEX "plat_support_tickets_number_key" ON "plat_support_tickets"("number");

-- CreateIndex
CREATE INDEX "plat_support_tickets_status_priority_idx" ON "plat_support_tickets"("status", "priority", "created_at");

-- CreateIndex
CREATE INDEX "plat_support_tickets_tenant_created_idx" ON "plat_support_tickets"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "plat_support_tickets_assignee_status_idx" ON "plat_support_tickets"("assigned_plat_user_id", "status");

-- CreateIndex
CREATE INDEX "plat_support_messages_ticket_created_idx" ON "plat_support_messages"("ticket_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "plat_kb_articles_slug_key" ON "plat_kb_articles"("slug");

-- CreateIndex
CREATE INDEX "plat_kb_articles_status_category_idx" ON "plat_kb_articles"("status", "category");

-- CreateIndex
CREATE INDEX "plat_inquiries_status_type_idx" ON "plat_inquiries"("status", "type", "created_at");

-- CreateIndex
CREATE INDEX "plat_inquiries_email_idx" ON "plat_inquiries"("email");

-- CreateIndex
CREATE UNIQUE INDEX "plat_notification_templates_key_key" ON "plat_notification_templates"("key");

-- CreateIndex
CREATE INDEX "plat_campaigns_status_scheduled_idx" ON "plat_campaigns"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "plat_notification_deliveries_recipient_idx" ON "plat_notification_deliveries"("recipient_profile_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "plat_notification_deliveries_campaign_idx" ON "plat_notification_deliveries"("campaign_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "plat_api_keys_hashed_key_key" ON "plat_api_keys"("hashed_key");

-- CreateIndex
CREATE INDEX "plat_api_keys_prefix_idx" ON "plat_api_keys"("prefix");

-- CreateIndex
CREATE INDEX "plat_ip_rules_type_idx" ON "plat_ip_rules"("type");

-- CreateIndex
CREATE INDEX "plat_login_events_email_created_idx" ON "plat_login_events"("email", "created_at");

-- CreateIndex
CREATE INDEX "plat_login_events_created_idx" ON "plat_login_events"("created_at");

-- CreateIndex
CREATE INDEX "plat_security_events_severity_created_idx" ON "plat_security_events"("severity", "created_at");

-- CreateIndex
CREATE INDEX "plat_security_events_category_created_idx" ON "plat_security_events"("category", "created_at");

-- AddForeignKey
ALTER TABLE "plat_users" ADD CONSTRAINT "plat_users_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_users" ADD CONSTRAINT "plat_users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_user_permissions" ADD CONSTRAINT "plat_user_permissions_plat_user_id_fkey" FOREIGN KEY ("plat_user_id") REFERENCES "plat_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_user_permissions" ADD CONSTRAINT "plat_user_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_tenant_domains" ADD CONSTRAINT "plat_tenant_domains_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_tenant_limit_overrides" ADD CONSTRAINT "plat_tenant_limit_overrides_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_tenant_usage_snapshots" ADD CONSTRAINT "plat_tenant_usage_snapshots_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_impersonation_sessions" ADD CONSTRAINT "plat_impersonation_sessions_plat_user_id_fkey" FOREIGN KEY ("plat_user_id") REFERENCES "plat_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_impersonation_sessions" ADD CONSTRAINT "plat_impersonation_sessions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_subscription_events" ADD CONSTRAINT "plat_subscription_events_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "owner_tenant_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_invoices" ADD CONSTRAINT "plat_invoices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_invoices" ADD CONSTRAINT "plat_invoices_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "owner_tenant_subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_invoice_lines" ADD CONSTRAINT "plat_invoice_lines_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "plat_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_payments" ADD CONSTRAINT "plat_payments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_payments" ADD CONSTRAINT "plat_payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "plat_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_tenant_modules" ADD CONSTRAINT "plat_tenant_modules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_tenant_modules" ADD CONSTRAINT "plat_tenant_modules_plat_module_id_fkey" FOREIGN KEY ("plat_module_id") REFERENCES "plat_modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_plan_modules" ADD CONSTRAINT "plat_plan_modules_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "owner_subscription_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_plan_modules" ADD CONSTRAINT "plat_plan_modules_plat_module_id_fkey" FOREIGN KEY ("plat_module_id") REFERENCES "plat_modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_feature_flag_assignments" ADD CONSTRAINT "plat_feature_flag_assignments_flag_id_fkey" FOREIGN KEY ("flag_id") REFERENCES "plat_feature_flags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_support_tickets" ADD CONSTRAINT "plat_support_tickets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_support_tickets" ADD CONSTRAINT "plat_support_tickets_assigned_plat_user_id_fkey" FOREIGN KEY ("assigned_plat_user_id") REFERENCES "plat_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_support_messages" ADD CONSTRAINT "plat_support_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "plat_support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_inquiries" ADD CONSTRAINT "plat_inquiries_assigned_plat_user_id_fkey" FOREIGN KEY ("assigned_plat_user_id") REFERENCES "plat_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_campaigns" ADD CONSTRAINT "plat_campaigns_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "plat_notification_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_notification_deliveries" ADD CONSTRAINT "plat_notification_deliveries_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "plat_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_notification_deliveries" ADD CONSTRAINT "plat_notification_deliveries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plat_security_events" ADD CONSTRAINT "plat_security_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
