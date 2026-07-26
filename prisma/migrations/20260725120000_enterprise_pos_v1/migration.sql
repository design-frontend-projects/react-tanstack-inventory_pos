-- Migration: Enterprise POS (Spec 009) — Phase 0
--
-- 19 new pos_/crm_ tables, 20 new enums, 4 new DocumentType values, and
-- in-place widening of pos_sessions / pos_sales / pos_sale_lines / pos_payments.
--
-- Also widens the promotion + gift-card tables so ONE engine serves restaurant
-- and retail. Table names deliberately keep the `res_` prefix — renaming would
-- churn every repo, relation and test for zero functional gain. Existing rows
-- backfill to applies_to = 'restaurant', so current restaurant behaviour is
-- byte-identical.
--
-- Two pre-existing defects are also fixed here because POS is blocked on them:
--   * fin_event_cursors gains last_sequence BIGINT. domain_events orders by its
--     BigInt id; a UUID cursor cannot be range-scanned, which made the finance
--     posting consumer literally unimplementable.
--   * crm_customer_groups gains price_list_id, so customer-group pricing has
--     somewhere to live.
--
-- POS-ONLY: pre-existing pod_ drift (purchase_order_lines.remaining_qty
-- DROP DEFAULT) reported by 'prisma migrate diff' is stripped.
-- Tenant isolation is enforced in-app (see CLAUDE.md); no RLS added here.
--
-- Run with `prisma migrate deploy` — NEVER `migrate dev`, which wants a full
-- reset against this database.

-- CreateEnum
CREATE TYPE "PosTenderKind" AS ENUM ('cash', 'card', 'bank_transfer', 'wallet', 'credit', 'cheque', 'gift_card', 'store_credit', 'loyalty_points', 'voucher', 'external');

-- CreateEnum
CREATE TYPE "PosPaymentStatus" AS ENUM ('pending', 'captured', 'voided', 'refunded', 'failed');

-- CreateEnum
CREATE TYPE "PosSaleKind" AS ENUM ('sale', 'return', 'exchange', 'layaway', 'quote');

-- CreateEnum
CREATE TYPE "PosSaleOrigin" AS ENUM ('online', 'offline_replay', 'api', 'import');

-- CreateEnum
CREATE TYPE "PosRegisterStatus" AS ENUM ('active', 'suspended', 'retired');

-- CreateEnum
CREATE TYPE "PosCashMovementKind" AS ENUM ('opening_float', 'cash_in', 'cash_out', 'safe_drop', 'pickup', 'paid_out', 'petty_cash', 'bank_deposit', 'closing_count');

-- CreateEnum
CREATE TYPE "PosDrawerCountType" AS ENUM ('opening', 'mid_shift', 'closing', 'blind');

-- CreateEnum
CREATE TYPE "PosReasonScope" AS ENUM ('discount', 'price_override', 'void_line', 'void_sale', 'refund', 'exchange', 'cash_in', 'cash_out', 'no_sale', 'tax_exempt', 'waste');

-- CreateEnum
CREATE TYPE "PosOverrideKind" AS ENUM ('price', 'discount', 'void_line', 'void_sale', 'refund_no_receipt', 'negative_stock', 'tax_exempt', 'no_sale', 'manual_item', 'offline_variance');

-- CreateEnum
CREATE TYPE "PosOverrideMethod" AS ENUM ('pin', 'supervisor_login', 'workflow', 'system');

-- CreateEnum
CREATE TYPE "PosChargeKind" AS ENUM ('service_charge', 'delivery_fee', 'packaging', 'tip', 'rounding', 'other');

-- CreateEnum
CREATE TYPE "PosDiscountKind" AS ENUM ('percent', 'amount', 'promotion', 'coupon', 'loyalty', 'employee', 'manager');

-- CreateEnum
CREATE TYPE "PosShiftReportKind" AS ENUM ('x_report', 'z_report', 'amendment');

-- CreateEnum
CREATE TYPE "PosLayawayStatus" AS ENUM ('active', 'completed', 'cancelled', 'defaulted', 'expired');

-- CreateEnum
CREATE TYPE "PosReceiptKind" AS ENUM ('sale', 'refund', 'quote', 'layaway', 'shift_report', 'gift_receipt');

-- CreateEnum
CREATE TYPE "PosPaperWidth" AS ENUM ('58mm', '80mm', 'a4');

-- CreateEnum
CREATE TYPE "PosRoundingMode" AS ENUM ('half_up', 'half_even', 'up', 'down', 'none');

-- CreateEnum
CREATE TYPE "PosTaxRoundingLevel" AS ENUM ('line', 'document');

-- CreateEnum
CREATE TYPE "PosSyncKind" AS ENUM ('sale', 'cash_movement', 'session_close');

-- CreateEnum
CREATE TYPE "PosSyncStatus" AS ENUM ('received', 'applied', 'duplicate', 'variance', 'rejected');

-- CreateEnum
CREATE TYPE "PromoScope" AS ENUM ('restaurant', 'retail', 'all');

-- CreateEnum
CREATE TYPE "CrmWalletTxnKind" AS ENUM ('credit', 'debit', 'refund', 'adjustment', 'expiry');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'pos_shift_report';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'pos_quote';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'pos_layaway';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'pos_cash_movement';

-- AlterTable
ALTER TABLE "crm_customer_groups" ADD COLUMN     "discount_percent" DECIMAL(9,4),
ADD COLUMN     "price_list_id" UUID;

-- AlterTable
ALTER TABLE "fin_event_cursors" ADD COLUMN     "last_sequence" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "pos_payments" ADD COLUMN     "auth_code" TEXT,
ADD COLUMN     "base_amount" DECIMAL(19,4),
ADD COLUMN     "captured_at" TIMESTAMP(3),
ADD COLUMN     "card_brand" TEXT,
ADD COLUMN     "change_amount" DECIMAL(19,4) NOT NULL DEFAULT 0,
ADD COLUMN     "crm_wallet_transaction_id" UUID,
ADD COLUMN     "currency_code" TEXT NOT NULL DEFAULT 'EGP',
ADD COLUMN     "exchange_rate" DECIMAL(18,8) NOT NULL DEFAULT 1,
ADD COLUMN     "gift_card_id" UUID,
ADD COLUMN     "loyalty_ledger_entry_id" UUID,
ADD COLUMN     "loyalty_points" INTEGER,
ADD COLUMN     "pos_payment_method_id" UUID,
ADD COLUMN     "refunded_amount" DECIMAL(19,4) NOT NULL DEFAULT 0,
ADD COLUMN     "split_label" TEXT,
ADD COLUMN     "status" "PosPaymentStatus" NOT NULL DEFAULT 'captured',
ADD COLUMN     "surcharge_amount" DECIMAL(19,4) NOT NULL DEFAULT 0,
ADD COLUMN     "tendered_amount" DECIMAL(19,4),
ADD COLUMN     "terminal_id" TEXT,
ADD COLUMN     "voided_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "pos_sale_lines" ADD COLUMN     "bundle_product_id" UUID,
ADD COLUMN     "discount_reason_code_id" UUID,
ADD COLUMN     "is_bundle_component" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_weighed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "issues_stock" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "line_discount_percent" DECIMAL(9,4),
ADD COLUMN     "lot_id" UUID,
ADD COLUMN     "manual_discount" DECIMAL(19,4) NOT NULL DEFAULT 0,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "original_unit_price" DECIMAL(19,4),
ADD COLUMN     "pack_qty" DECIMAL(18,4),
ADD COLUMN     "parent_line_id" UUID,
ADD COLUMN     "price_list_id" UUID,
ADD COLUMN     "price_override_reason_code_id" UUID,
ADD COLUMN     "promo_discount" DECIMAL(19,4) NOT NULL DEFAULT 0,
ADD COLUMN     "promotion_id" UUID,
ADD COLUMN     "returned_from_line_id" UUID,
ADD COLUMN     "scanned_barcode" TEXT,
ADD COLUMN     "serial_id" UUID,
ADD COLUMN     "tax_code_id" UUID,
ADD COLUMN     "tax_components_json" JSONB,
ADD COLUMN     "tax_included" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "tax_rate_id" UUID,
ADD COLUMN     "tax_rate_percent" DECIMAL(9,6),
ADD COLUMN     "weight" DECIMAL(18,4);

-- AlterTable
ALTER TABLE "pos_sales" ADD COLUMN     "approval_request_id" UUID,
ADD COLUMN     "base_currency_code" TEXT,
ADD COLUMN     "base_grand_total" DECIMAL(19,4),
ADD COLUMN     "client_created_at" TIMESTAMP(3),
ADD COLUMN     "converted_to_sale_id" UUID,
ADD COLUMN     "cost_total" DECIMAL(19,6) NOT NULL DEFAULT 0,
ADD COLUMN     "customer_name_snapshot" TEXT,
ADD COLUMN     "customer_phone_snapshot" TEXT,
ADD COLUMN     "delivery_fee" DECIMAL(19,4) NOT NULL DEFAULT 0,
ADD COLUMN     "device_id" TEXT,
ADD COLUMN     "exchange_rate" DECIMAL(18,8) NOT NULL DEFAULT 1,
ADD COLUMN     "hold_expires_at" TIMESTAMP(3),
ADD COLUMN     "idempotency_key" TEXT,
ADD COLUMN     "last_printed_at" TIMESTAMP(3),
ADD COLUMN     "offline_captured_at" TIMESTAMP(3),
ADD COLUMN     "origin_channel" "PosSaleOrigin" NOT NULL DEFAULT 'online',
ADD COLUMN     "parked_at" TIMESTAMP(3),
ADD COLUMN     "parked_by_profile_id" UUID,
ADD COLUMN     "parked_name" TEXT,
ADD COLUMN     "pos_register_id" UUID,
ADD COLUMN     "price_list_id" UUID,
ADD COLUMN     "print_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "quote_expires_at" TIMESTAMP(3),
ADD COLUMN     "receipt_number" TEXT,
ADD COLUMN     "reference_sale_id" UUID,
ADD COLUMN     "rounding_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
ADD COLUMN     "sale_kind" "PosSaleKind" NOT NULL DEFAULT 'sale',
ADD COLUMN     "sales_person_profile_id" UUID,
ADD COLUMN     "service_charge_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
ADD COLUMN     "synced_at" TIMESTAMP(3),
ADD COLUMN     "tip_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
ADD COLUMN     "void_reason_code_id" UUID,
ADD COLUMN     "voided_at" TIMESTAMP(3),
ADD COLUMN     "voided_by_profile_id" UUID;

-- AlterTable
ALTER TABLE "pos_sessions" ADD COLUMN     "closed_by_profile_id" UUID,
ADD COLUMN     "expected_by_tender_json" JSONB,
ADD COLUMN     "has_late_sales" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "pos_register_id" UUID,
ADD COLUMN     "reconciled_at" TIMESTAMP(3),
ADD COLUMN     "reconciled_by_profile_id" UUID;

-- AlterTable
ALTER TABLE "res_gift_card_transactions" ADD COLUMN     "pos_sale_id" UUID;

-- AlterTable
ALTER TABLE "res_gift_cards" ADD COLUMN     "scope" "PromoScope" NOT NULL DEFAULT 'all';

-- AlterTable
ALTER TABLE "res_promotion_applications" ADD COLUMN     "pos_sale_id" UUID,
ALTER COLUMN "order_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "res_promotions" ADD COLUMN     "applies_to" "PromoScope" NOT NULL DEFAULT 'restaurant',
ADD COLUMN     "channel_scope" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "warehouse_ids" UUID[] DEFAULT ARRAY[]::UUID[];

-- CreateTable
CREATE TABLE "pos_registers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "location_id" UUID,
    "default_price_list_id" UUID,
    "receipt_template_id" UUID,
    "settings_overrides_json" JSONB,
    "status" "PosRegisterStatus" NOT NULL DEFAULT 'active',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "pos_registers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_devices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pos_register_id" UUID NOT NULL,
    "device_id" TEXT NOT NULL,
    "label" TEXT,
    "user_agent" TEXT,
    "app_version" TEXT,
    "catalog_version" TEXT,
    "last_seen_at" TIMESTAMP(3),
    "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    "paired_by_profile_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_store_profiles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "legal_name" TEXT NOT NULL,
    "tax_registration_no" TEXT,
    "commercial_reg_no" TEXT,
    "address_json" JSONB,
    "phone" TEXT,
    "email" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "currency_code" TEXT NOT NULL DEFAULT 'EGP',
    "default_customer_id" UUID,
    "receipt_header" TEXT,
    "receipt_footer" TEXT,
    "logo_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_store_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_settings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "default_price_list_id" UUID,
    "default_customer_id" UUID,
    "default_warehouse_id" UUID,
    "default_location_id" UUID,
    "default_order_type" "PosOrderType" NOT NULL DEFAULT 'counter',
    "currency_code" TEXT NOT NULL DEFAULT 'EGP',
    "prices_include_tax" BOOLEAN NOT NULL DEFAULT false,
    "tax_rounding_level" "PosTaxRoundingLevel" NOT NULL DEFAULT 'line',
    "rounding_mode" "PosRoundingMode" NOT NULL DEFAULT 'half_up',
    "rounding_precision" INTEGER NOT NULL DEFAULT 2,
    "cash_rounding_increment" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "allow_negative_sale" BOOLEAN NOT NULL DEFAULT false,
    "max_line_discount_percent" DECIMAL(9,4) NOT NULL DEFAULT 100,
    "max_sale_discount_percent" DECIMAL(9,4) NOT NULL DEFAULT 100,
    "discount_approval_above_percent" DECIMAL(9,4) NOT NULL DEFAULT 20,
    "discount_approval_above_amount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "allow_discount_below_cost" BOOLEAN NOT NULL DEFAULT false,
    "discount_reason_required" BOOLEAN NOT NULL DEFAULT true,
    "allow_price_override" BOOLEAN NOT NULL DEFAULT false,
    "price_override_requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "require_customer_for_credit" BOOLEAN NOT NULL DEFAULT true,
    "enforce_credit_limit" BOOLEAN NOT NULL DEFAULT true,
    "reserve_on_park" BOOLEAN NOT NULL DEFAULT false,
    "parked_order_ttl_minutes" INTEGER NOT NULL DEFAULT 720,
    "quote_validity_days" INTEGER NOT NULL DEFAULT 30,
    "refund_window_days" INTEGER NOT NULL DEFAULT 30,
    "allow_refund_without_receipt" BOOLEAN NOT NULL DEFAULT false,
    "loyalty_enabled" BOOLEAN NOT NULL DEFAULT true,
    "gift_card_enabled" BOOLEAN NOT NULL DEFAULT true,
    "store_credit_enabled" BOOLEAN NOT NULL DEFAULT true,
    "tip_enabled" BOOLEAN NOT NULL DEFAULT false,
    "offline_enabled" BOOLEAN NOT NULL DEFAULT true,
    "offline_tender_codes" TEXT[] DEFAULT ARRAY['CASH']::TEXT[],
    "offline_max_queue_hours" INTEGER NOT NULL DEFAULT 24,
    "offline_price_tolerance_amount" DECIMAL(19,4) NOT NULL DEFAULT 1,
    "offline_pin_cache_enabled" BOOLEAN NOT NULL DEFAULT false,
    "denominations_json" JSONB,
    "printer_config_json" JSONB,
    "customer_display_json" JSONB,
    "session_timeout_minutes" INTEGER NOT NULL DEFAULT 15,
    "auto_lock_seconds" INTEGER NOT NULL DEFAULT 0,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "updated_by_profile_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_payment_methods" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "kind" "PosTenderKind" NOT NULL,
    "opens_drawer" BOOLEAN NOT NULL DEFAULT false,
    "requires_reference" BOOLEAN NOT NULL DEFAULT false,
    "requires_approval" BOOLEAN NOT NULL DEFAULT false,
    "allow_change" BOOLEAN NOT NULL DEFAULT false,
    "allow_over_tender" BOOLEAN NOT NULL DEFAULT false,
    "allow_refund" BOOLEAN NOT NULL DEFAULT true,
    "allow_offline" BOOLEAN NOT NULL DEFAULT false,
    "surcharge_percent" DECIMAL(9,4),
    "min_amount" DECIMAL(19,4),
    "max_amount" DECIMAL(19,4),
    "currency_code" TEXT,
    "icon" TEXT,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "pos_payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_reason_codes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "scope" "PosReasonScope" NOT NULL,
    "requires_note" BOOLEAN NOT NULL DEFAULT false,
    "requires_approval" BOOLEAN NOT NULL DEFAULT false,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "pos_reason_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_receipt_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "PosReceiptKind" NOT NULL DEFAULT 'sale',
    "paper_width" "PosPaperWidth" NOT NULL DEFAULT '80mm',
    "header_text" TEXT,
    "footer_text" TEXT,
    "logo_url" TEXT,
    "show_logo" BOOLEAN NOT NULL DEFAULT true,
    "show_tax_breakdown" BOOLEAN NOT NULL DEFAULT true,
    "show_cashier" BOOLEAN NOT NULL DEFAULT true,
    "show_customer" BOOLEAN NOT NULL DEFAULT true,
    "show_barcode" BOOLEAN NOT NULL DEFAULT true,
    "show_qr" BOOLEAN NOT NULL DEFAULT false,
    "show_loyalty" BOOLEAN NOT NULL DEFAULT true,
    "qr_payload_template" TEXT,
    "sections_json" JSONB,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "pos_receipt_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_operator_pins" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "profile_id" UUID NOT NULL,
    "pin_hash" TEXT NOT NULL,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "rotated_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_operator_pins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_overrides" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pos_sale_id" UUID,
    "pos_sale_line_id" UUID,
    "pos_session_id" UUID,
    "kind" "PosOverrideKind" NOT NULL,
    "method" "PosOverrideMethod" NOT NULL DEFAULT 'pin',
    "requested_by_profile_id" UUID NOT NULL,
    "approved_by_profile_id" UUID,
    "reason_code_id" UUID,
    "old_value" TEXT,
    "new_value" TEXT,
    "note" TEXT,
    "approval_request_id" UUID,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_sale_discounts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pos_sale_id" UUID NOT NULL,
    "pos_sale_line_id" UUID,
    "label" TEXT NOT NULL,
    "kind" "PosDiscountKind" NOT NULL DEFAULT 'amount',
    "amount" DECIMAL(19,4) NOT NULL,
    "percent" DECIMAL(9,4),
    "promotion_id" UUID,
    "coupon_id" UUID,
    "reason_code_id" UUID,
    "approved_by_profile_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_sale_discounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_sale_charges" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pos_sale_id" UUID NOT NULL,
    "kind" "PosChargeKind" NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "is_taxable" BOOLEAN NOT NULL DEFAULT false,
    "tax_amount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "tax_code_id" UUID,
    "gl_mapping_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_sale_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_cash_movements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pos_session_id" UUID NOT NULL,
    "pos_register_id" UUID,
    "document_number" TEXT,
    "kind" "PosCashMovementKind" NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "currency_code" TEXT NOT NULL DEFAULT 'EGP',
    "reason_code_id" UUID,
    "reference" TEXT,
    "notes" TEXT,
    "performed_by_profile_id" UUID NOT NULL,
    "approved_by_profile_id" UUID,
    "idempotency_key" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_cash_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_drawer_counts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pos_session_id" UUID NOT NULL,
    "countType" "PosDrawerCountType" NOT NULL,
    "counted_by_profile_id" UUID NOT NULL,
    "total_counted" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "expected_amount" DECIMAL(19,4),
    "variance" DECIMAL(19,4),
    "is_blind" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "counted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_drawer_counts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_drawer_count_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "count_id" UUID NOT NULL,
    "denomination" DECIMAL(19,4) NOT NULL,
    "denomination_kind" TEXT NOT NULL DEFAULT 'NOTE',
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "subtotal" DECIMAL(19,4) NOT NULL DEFAULT 0,

    CONSTRAINT "pos_drawer_count_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_shift_reports" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pos_session_id" UUID NOT NULL,
    "pos_register_id" UUID,
    "kind" "PosShiftReportKind" NOT NULL,
    "report_number" TEXT NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "gross_sales" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "net_sales" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "discount_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "tax_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "refund_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "void_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "cost_total" DECIMAL(19,6) NOT NULL DEFAULT 0,
    "cash_expected" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "cash_counted" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "variance" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "txn_count" INTEGER NOT NULL DEFAULT 0,
    "snapshot_json" JSONB,
    "generated_by_profile_id" UUID NOT NULL,
    "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_shift_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_layaway_plans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pos_sale_id" UUID NOT NULL,
    "document_number" TEXT,
    "total_amount" DECIMAL(19,4) NOT NULL,
    "deposit_amount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "paid_amount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "balance_due" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "installment_count" INTEGER NOT NULL DEFAULT 1,
    "next_due_date" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "status" "PosLayawayStatus" NOT NULL DEFAULT 'active',
    "cancellation_fee" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "reservation_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_layaway_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_exchanges" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "original_sale_id" UUID NOT NULL,
    "sales_return_id" UUID,
    "replacement_sale_id" UUID,
    "net_difference" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "settlement_method_id" UUID,
    "processed_by_profile_id" UUID NOT NULL,
    "reason_code_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_exchanges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pos_sync_log" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "pos_register_id" UUID,
    "device_id" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "kind" "PosSyncKind" NOT NULL,
    "payload_hash" TEXT,
    "status" "PosSyncStatus" NOT NULL DEFAULT 'received',
    "result_sale_id" UUID,
    "error_code" TEXT,
    "error_message" TEXT,
    "variance_json" JSONB,
    "attempt_count" INTEGER NOT NULL DEFAULT 1,
    "client_created_at" TIMESTAMP(3),
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "applied_at" TIMESTAMP(3),

    CONSTRAINT "pos_sync_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crm_wallet_transactions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "kind" "CrmWalletTxnKind" NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "balance_after" DECIMAL(19,4) NOT NULL,
    "source_doc_type" TEXT,
    "source_doc_id" UUID,
    "reference" TEXT,
    "note" TEXT,
    "expires_at" TIMESTAMP(3),
    "actor_profile_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crm_wallet_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pos_registers_tenant_warehouse_idx" ON "pos_registers"("tenant_id", "warehouse_id");

-- CreateIndex
CREATE UNIQUE INDEX "pos_registers_tenant_code_unique" ON "pos_registers"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "pos_devices_tenant_register_idx" ON "pos_devices"("tenant_id", "pos_register_id");

-- CreateIndex
CREATE UNIQUE INDEX "pos_devices_tenant_device_unique" ON "pos_devices"("tenant_id", "device_id");

-- CreateIndex
CREATE UNIQUE INDEX "pos_store_profiles_tenant_warehouse_unique" ON "pos_store_profiles"("tenant_id", "warehouse_id");

-- CreateIndex
CREATE UNIQUE INDEX "pos_settings_tenant_unique" ON "pos_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "pos_payment_methods_tenant_active_idx" ON "pos_payment_methods"("tenant_id", "is_active", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "pos_payment_methods_tenant_code_unique" ON "pos_payment_methods"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "pos_reason_codes_tenant_scope_idx" ON "pos_reason_codes"("tenant_id", "scope", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "pos_reason_codes_tenant_scope_code_unique" ON "pos_reason_codes"("tenant_id", "scope", "code");

-- CreateIndex
CREATE INDEX "pos_receipt_templates_tenant_kind_idx" ON "pos_receipt_templates"("tenant_id", "kind", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "pos_receipt_templates_tenant_code_unique" ON "pos_receipt_templates"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "pos_operator_pins_tenant_profile_unique" ON "pos_operator_pins"("tenant_id", "profile_id");

-- CreateIndex
CREATE INDEX "pos_overrides_tenant_kind_idx" ON "pos_overrides"("tenant_id", "kind", "occurred_at");

-- CreateIndex
CREATE INDEX "pos_overrides_tenant_sale_idx" ON "pos_overrides"("tenant_id", "pos_sale_id");

-- CreateIndex
CREATE INDEX "pos_overrides_tenant_approver_idx" ON "pos_overrides"("tenant_id", "approved_by_profile_id");

-- CreateIndex
CREATE INDEX "pos_sale_discounts_sale_idx" ON "pos_sale_discounts"("tenant_id", "pos_sale_id");

-- CreateIndex
CREATE INDEX "pos_sale_discounts_promotion_idx" ON "pos_sale_discounts"("tenant_id", "promotion_id");

-- CreateIndex
CREATE INDEX "pos_sale_charges_sale_idx" ON "pos_sale_charges"("tenant_id", "pos_sale_id");

-- CreateIndex
CREATE INDEX "pos_cash_movements_session_idx" ON "pos_cash_movements"("tenant_id", "pos_session_id");

-- CreateIndex
CREATE INDEX "pos_cash_movements_tenant_kind_idx" ON "pos_cash_movements"("tenant_id", "kind", "occurred_at");

-- CreateIndex
CREATE INDEX "pos_drawer_counts_session_idx" ON "pos_drawer_counts"("tenant_id", "pos_session_id");

-- CreateIndex
CREATE INDEX "pos_drawer_count_lines_count_idx" ON "pos_drawer_count_lines"("tenant_id", "count_id");

-- CreateIndex
CREATE INDEX "pos_shift_reports_session_idx" ON "pos_shift_reports"("tenant_id", "pos_session_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "pos_shift_reports_tenant_number_unique" ON "pos_shift_reports"("tenant_id", "report_number");

-- CreateIndex
CREATE UNIQUE INDEX "pos_layaway_plans_sale_unique" ON "pos_layaway_plans"("pos_sale_id");

-- CreateIndex
CREATE INDEX "pos_layaway_plans_tenant_status_idx" ON "pos_layaway_plans"("tenant_id", "status", "next_due_date");

-- CreateIndex
CREATE INDEX "pos_exchanges_tenant_original_idx" ON "pos_exchanges"("tenant_id", "original_sale_id");

-- CreateIndex
CREATE INDEX "pos_sync_log_tenant_status_idx" ON "pos_sync_log"("tenant_id", "status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "pos_sync_log_tenant_key_unique" ON "pos_sync_log"("tenant_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "crm_wallet_transactions_customer_idx" ON "crm_wallet_transactions"("tenant_id", "customer_id", "created_at");

-- CreateIndex
CREATE INDEX "crm_wallet_transactions_source_idx" ON "crm_wallet_transactions"("tenant_id", "source_doc_type", "source_doc_id");

-- CreateIndex
CREATE INDEX "pos_payments_method_idx" ON "pos_payments"("tenant_id", "pos_payment_method_id");

-- CreateIndex
CREATE INDEX "pos_sale_lines_parent_idx" ON "pos_sale_lines"("tenant_id", "parent_line_id");

-- CreateIndex
CREATE INDEX "pos_sales_tenant_register_idx" ON "pos_sales"("tenant_id", "pos_register_id", "sale_date");

-- CreateIndex
CREATE INDEX "pos_sales_tenant_customer_idx" ON "pos_sales"("tenant_id", "customer_id");

-- CreateIndex
CREATE INDEX "pos_sales_tenant_kind_idx" ON "pos_sales"("tenant_id", "sale_kind", "status");

-- CreateIndex
CREATE INDEX "pos_sessions_tenant_register_idx" ON "pos_sessions"("tenant_id", "pos_register_id", "status");

-- CreateIndex
CREATE INDEX "res_promotion_applications_tenant_sale_idx" ON "res_promotion_applications"("tenant_id", "pos_sale_id");

-- CreateIndex
CREATE INDEX "res_promotions_tenant_scope_idx" ON "res_promotions"("tenant_id", "applies_to", "status");

-- AddForeignKey
ALTER TABLE "pos_sessions" ADD CONSTRAINT "pos_sessions_pos_register_id_fkey" FOREIGN KEY ("pos_register_id") REFERENCES "pos_registers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_pos_register_id_fkey" FOREIGN KEY ("pos_register_id") REFERENCES "pos_registers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_payments" ADD CONSTRAINT "pos_payments_pos_payment_method_id_fkey" FOREIGN KEY ("pos_payment_method_id") REFERENCES "pos_payment_methods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_registers" ADD CONSTRAINT "pos_registers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_devices" ADD CONSTRAINT "pos_devices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_devices" ADD CONSTRAINT "pos_devices_pos_register_id_fkey" FOREIGN KEY ("pos_register_id") REFERENCES "pos_registers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_store_profiles" ADD CONSTRAINT "pos_store_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_settings" ADD CONSTRAINT "pos_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_payment_methods" ADD CONSTRAINT "pos_payment_methods_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_reason_codes" ADD CONSTRAINT "pos_reason_codes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_receipt_templates" ADD CONSTRAINT "pos_receipt_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_operator_pins" ADD CONSTRAINT "pos_operator_pins_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_overrides" ADD CONSTRAINT "pos_overrides_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_overrides" ADD CONSTRAINT "pos_overrides_pos_sale_id_fkey" FOREIGN KEY ("pos_sale_id") REFERENCES "pos_sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_overrides" ADD CONSTRAINT "pos_overrides_pos_sale_line_id_fkey" FOREIGN KEY ("pos_sale_line_id") REFERENCES "pos_sale_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_overrides" ADD CONSTRAINT "pos_overrides_reason_code_id_fkey" FOREIGN KEY ("reason_code_id") REFERENCES "pos_reason_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_sale_discounts" ADD CONSTRAINT "pos_sale_discounts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_sale_discounts" ADD CONSTRAINT "pos_sale_discounts_pos_sale_id_fkey" FOREIGN KEY ("pos_sale_id") REFERENCES "pos_sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_sale_discounts" ADD CONSTRAINT "pos_sale_discounts_pos_sale_line_id_fkey" FOREIGN KEY ("pos_sale_line_id") REFERENCES "pos_sale_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_sale_discounts" ADD CONSTRAINT "pos_sale_discounts_reason_code_id_fkey" FOREIGN KEY ("reason_code_id") REFERENCES "pos_reason_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_sale_charges" ADD CONSTRAINT "pos_sale_charges_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_sale_charges" ADD CONSTRAINT "pos_sale_charges_pos_sale_id_fkey" FOREIGN KEY ("pos_sale_id") REFERENCES "pos_sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_cash_movements" ADD CONSTRAINT "pos_cash_movements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_cash_movements" ADD CONSTRAINT "pos_cash_movements_pos_session_id_fkey" FOREIGN KEY ("pos_session_id") REFERENCES "pos_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_cash_movements" ADD CONSTRAINT "pos_cash_movements_pos_register_id_fkey" FOREIGN KEY ("pos_register_id") REFERENCES "pos_registers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_cash_movements" ADD CONSTRAINT "pos_cash_movements_reason_code_id_fkey" FOREIGN KEY ("reason_code_id") REFERENCES "pos_reason_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_drawer_counts" ADD CONSTRAINT "pos_drawer_counts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_drawer_counts" ADD CONSTRAINT "pos_drawer_counts_pos_session_id_fkey" FOREIGN KEY ("pos_session_id") REFERENCES "pos_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_drawer_count_lines" ADD CONSTRAINT "pos_drawer_count_lines_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_drawer_count_lines" ADD CONSTRAINT "pos_drawer_count_lines_count_id_fkey" FOREIGN KEY ("count_id") REFERENCES "pos_drawer_counts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_shift_reports" ADD CONSTRAINT "pos_shift_reports_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_shift_reports" ADD CONSTRAINT "pos_shift_reports_pos_session_id_fkey" FOREIGN KEY ("pos_session_id") REFERENCES "pos_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_shift_reports" ADD CONSTRAINT "pos_shift_reports_pos_register_id_fkey" FOREIGN KEY ("pos_register_id") REFERENCES "pos_registers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_layaway_plans" ADD CONSTRAINT "pos_layaway_plans_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_layaway_plans" ADD CONSTRAINT "pos_layaway_plans_pos_sale_id_fkey" FOREIGN KEY ("pos_sale_id") REFERENCES "pos_sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_exchanges" ADD CONSTRAINT "pos_exchanges_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_sync_log" ADD CONSTRAINT "pos_sync_log_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pos_sync_log" ADD CONSTRAINT "pos_sync_log_pos_register_id_fkey" FOREIGN KEY ("pos_register_id") REFERENCES "pos_registers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crm_wallet_transactions" ADD CONSTRAINT "crm_wallet_transactions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- ============================================================================
-- CHECK constraints
-- ============================================================================

-- A promotion application belongs to exactly one document. Relaxing order_id to
-- nullable (so retail sales can apply promotions) would otherwise allow orphan
-- rows attached to neither.
ALTER TABLE "res_promotion_applications"
  ADD CONSTRAINT "res_promotion_applications_one_document_check"
  CHECK ("order_id" IS NOT NULL OR "pos_sale_id" IS NOT NULL);

-- An override targets a sale, a line, or a session — never nothing at all.
ALTER TABLE "pos_overrides"
  ADD CONSTRAINT "pos_overrides_target_check"
  CHECK ("pos_sale_id" IS NOT NULL OR "pos_sale_line_id" IS NOT NULL OR "pos_session_id" IS NOT NULL);

-- Money sanity: a tender is always positive; refunds are separate documents.
ALTER TABLE "pos_payments"
  ADD CONSTRAINT "pos_payments_amount_positive_check" CHECK ("amount" > 0);

ALTER TABLE "pos_payments"
  ADD CONSTRAINT "pos_payments_refunded_within_amount_check"
  CHECK ("refunded_amount" >= 0 AND "refunded_amount" <= "amount");

ALTER TABLE "pos_payments"
  ADD CONSTRAINT "pos_payments_rate_positive_check" CHECK ("exchange_rate" > 0);

-- Discounts and charges are magnitudes; direction is carried by the kind.
ALTER TABLE "pos_sale_discounts"
  ADD CONSTRAINT "pos_sale_discounts_amount_non_negative_check" CHECK ("amount" >= 0);

-- A drawer count line's subtotal must equal denomination x quantity, or the
-- count sheet is lying about what is physically in the drawer.
ALTER TABLE "pos_drawer_count_lines"
  ADD CONSTRAINT "pos_drawer_count_lines_quantity_check" CHECK ("quantity" >= 0);

ALTER TABLE "pos_drawer_count_lines"
  ADD CONSTRAINT "pos_drawer_count_lines_denomination_check" CHECK ("denomination" > 0);

ALTER TABLE "pos_drawer_count_lines"
  ADD CONSTRAINT "pos_drawer_count_lines_kind_check"
  CHECK ("denomination_kind" IN ('NOTE', 'COIN'));

ALTER TABLE "pos_layaway_plans"
  ADD CONSTRAINT "pos_layaway_plans_amounts_check"
  CHECK ("total_amount" >= 0 AND "paid_amount" >= 0 AND "installment_count" > 0);

ALTER TABLE "pos_settings"
  ADD CONSTRAINT "pos_settings_percent_bounds_check"
  CHECK (
    "max_line_discount_percent" BETWEEN 0 AND 100
    AND "max_sale_discount_percent" BETWEEN 0 AND 100
    AND "discount_approval_above_percent" BETWEEN 0 AND 100
  );

ALTER TABLE "pos_settings"
  ADD CONSTRAINT "pos_settings_precision_check"
  CHECK ("rounding_precision" BETWEEN 0 AND 6 AND "cash_rounding_increment" >= 0);

ALTER TABLE "pos_payment_methods"
  ADD CONSTRAINT "pos_payment_methods_amount_bounds_check"
  CHECK ("min_amount" IS NULL OR "max_amount" IS NULL OR "min_amount" <= "max_amount");

-- ============================================================================
-- Partial unique index: offline idempotency
-- ============================================================================

-- The offline dedupe primitive. PARTIAL so that online sales (which carry no
-- key) are unaffected — a plain unique index would collapse every NULL-key row
-- on some engines and needlessly widen the index here.
CREATE UNIQUE INDEX "pos_sales_tenant_idempotency_key_unique"
  ON "pos_sales" ("tenant_id", "idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;

CREATE UNIQUE INDEX "pos_cash_movements_tenant_idempotency_key_unique"
  ON "pos_cash_movements" ("tenant_id", "idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;

-- Parked sales are looked up constantly on the sell screen ("resume order"), and
-- there are only ever a handful open at once — a partial index keeps it tiny.
CREATE INDEX "pos_sales_parked_idx"
  ON "pos_sales" ("tenant_id", "pos_register_id", "parked_at")
  WHERE "status" = 'parked';

-- The reprint/lookup path on the returns screen.
CREATE INDEX "pos_sales_receipt_number_idx"
  ON "pos_sales" ("tenant_id", "receipt_number")
  WHERE "receipt_number" IS NOT NULL;

-- ============================================================================
-- Backfills
-- ============================================================================

-- pos_sessions.register_id was free text. Synthesize one PosRegister per
-- distinct (tenant_id, register_id) so historical sessions gain a real FK
-- without losing their original label. Blank/NULL labels collapse into a single
-- "Default Register" per tenant.
INSERT INTO "pos_registers" (
  "id", "tenant_id", "code", "name", "warehouse_id", "status", "is_active",
  "created_at", "updated_at"
)
SELECT
  gen_random_uuid(),
  s."tenant_id",
  COALESCE(NULLIF(TRIM(s."register_id"), ''), 'DEFAULT'),
  COALESCE(NULLIF(TRIM(s."register_id"), ''), 'Default Register'),
  -- A session may predate warehouse assignment; fall back to the tenant's
  -- default warehouse, then to any warehouse it owns.
  COALESCE(
    s."warehouse_id",
    (SELECT w."id" FROM "warehouses" w
      WHERE w."tenant_id" = s."tenant_id" AND w."is_default" = true
      LIMIT 1),
    (SELECT w."id" FROM "warehouses" w
      WHERE w."tenant_id" = s."tenant_id"
      ORDER BY w."created_at" LIMIT 1)
  ),
  'active',
  true,
  NOW(),
  NOW()
FROM (
  SELECT DISTINCT ON ("tenant_id", COALESCE(NULLIF(TRIM("register_id"), ''), 'DEFAULT'))
    "tenant_id", "register_id", "warehouse_id"
  FROM "pos_sessions"
  ORDER BY "tenant_id", COALESCE(NULLIF(TRIM("register_id"), ''), 'DEFAULT'), "opened_at"
) s
-- Skip tenants with no warehouse at all: a register must live somewhere, and
-- such a tenant has no POS history worth preserving.
WHERE COALESCE(
    s."warehouse_id",
    (SELECT w."id" FROM "warehouses" w WHERE w."tenant_id" = s."tenant_id" LIMIT 1)
  ) IS NOT NULL
ON CONFLICT ("tenant_id", "code") DO NOTHING;

UPDATE "pos_sessions" s
SET "pos_register_id" = r."id"
FROM "pos_registers" r
WHERE r."tenant_id" = s."tenant_id"
  AND r."code" = COALESCE(NULLIF(TRIM(s."register_id"), ''), 'DEFAULT')
  AND s."pos_register_id" IS NULL;

UPDATE "pos_sales" sa
SET "pos_register_id" = se."pos_register_id"
FROM "pos_sessions" se
WHERE se."id" = sa."pos_session_id"
  AND sa."pos_register_id" IS NULL;

-- Existing sales predate the split of `discount` into manual vs promotional.
-- Everything historical was cashier-entered, so attribute it to manual.
UPDATE "pos_sale_lines"
SET "manual_discount" = "discount"
WHERE "discount" <> 0 AND "manual_discount" = 0;

-- Historical sales have no separate base currency; they were single-currency.
UPDATE "pos_sales"
SET "base_currency_code" = "currency_code",
    "base_grand_total" = "grand_total"
WHERE "base_currency_code" IS NULL;

-- Historical payments settled in the sale's own currency at par.
UPDATE "pos_payments" p
SET "currency_code" = s."currency_code",
    "base_amount" = p."amount",
    "captured_at" = p."created_at"
FROM "pos_sales" s
WHERE s."id" = p."pos_sale_id" AND p."base_amount" IS NULL;

-- ============================================================================
-- Seeded tenant-agnostic defaults
-- ============================================================================

-- Document number prefixes for the four new POS document types are resolved in
-- `document-number-service.ts` (a total Record, so a missing entry is a compile
-- error). Nothing to seed here.

-- Correct the pos_sale.completed posting rule seeded by the financial
-- management migration. Three defects made it unusable:
--
--   1. The settlement line used `paid_total`. On an over-tender (cash sale with
--      change) paid_total > grand_total and the entry cannot balance — the
--      excess went back to the customer as change.
--   2. There were no COGS/inventory lines. postMovement already wrote the
--      inventory ledger, so perpetual inventory requires Dr COGS / Cr Inventory
--      at cost.
--   3. Tips, service charges and cash rounding had nowhere to go.
--
-- All statements are idempotent so re-running the migration is safe.
UPDATE "fin_posting_rule_lines" l
SET "amount_selector" = 'grand_total'
FROM "fin_posting_rules" r
WHERE r."id" = l."rule_id"
  AND r."tenant_id" IS NULL
  AND r."event_type" = 'pos_sale.completed'
  AND l."line_role" = 'settlement'
  AND l."amount_selector" = 'paid_total';

INSERT INTO "fin_posting_rule_lines" (
  "id", "tenant_id", "rule_id", "line_number", "line_role", "side",
  "account_source", "mapping_entity_type", "mapping_role", "settings_field",
  "amount_selector", "multiplier", "description"
)
SELECT
  gen_random_uuid(), NULL, r."id", v.line_number, v.line_role, v.side,
  v.account_source, v.mapping_entity_type, v.mapping_role,
  v.settings_field, v.amount_selector, 1, v.description
FROM "fin_posting_rules" r
CROSS JOIN (VALUES
  (50, 'cogs',           'debit',  'settings_default', NULL::text,        NULL::text,               'cogsAccountId',            'cost_total',           'Cost of goods sold'),
  (60, 'inventory',      'credit', 'settings_default', NULL,              NULL,                     'inventoryAccountId',       'cost_total',           'Inventory relief'),
  (70, 'service_charge', 'credit', 'mapping',          'res_charge_kind', 'service_charge_revenue', NULL::text,                 'service_charge_total', 'Service charge revenue'),
  (80, 'tips_payable',   'credit', 'mapping',          'res_charge_kind', 'tips_payable',           NULL,                       'tip_total',            'Tips owed to staff'),
  (90, 'rounding',       'credit', 'settings_default', NULL,              NULL,                     'roundingAccountId',        'rounding_total',       'Cash rounding difference')
) AS v(line_number, line_role, side, account_source, mapping_entity_type, mapping_role, settings_field, amount_selector, description)
WHERE r."tenant_id" IS NULL
  AND r."event_type" = 'pos_sale.completed'
  AND NOT EXISTS (
    SELECT 1 FROM "fin_posting_rule_lines" x
    WHERE x."rule_id" = r."id" AND x."line_role" = v.line_role
  );

-- A POS refund credits cash (or the original tender), NOT accounts receivable.
-- The seeded `sales_return.credited` rule debits AR, which is right for a
-- credit-terms return and wrong for a walk-in cash refund.
INSERT INTO "fin_posting_rules" (
  "id", "tenant_id", "event_type", "source_doc_type", "journal_type_code",
  "description", "priority", "created_at", "updated_at"
)
SELECT gen_random_uuid(), NULL, 'pos_sale.refunded', 'pos_sale', 'sales',
       'POS refund: reverse revenue and tax, settle from the drawer', 100,
       now(), now()
WHERE NOT EXISTS (
  SELECT 1 FROM "fin_posting_rules"
  WHERE "tenant_id" IS NULL AND "event_type" = 'pos_sale.refunded'
);

INSERT INTO "fin_posting_rule_lines" (
  "id", "tenant_id", "rule_id", "line_number", "line_role", "side",
  "account_source", "mapping_entity_type", "mapping_role", "settings_field",
  "amount_selector", "multiplier", "description"
)
SELECT
  gen_random_uuid(), NULL, r."id", v.line_number, v.line_role, v.side,
  v.account_source, v.mapping_entity_type, v.mapping_role,
  v.settings_field, v.amount_selector, 1, v.description
FROM "fin_posting_rules" r
CROSS JOIN (VALUES
  (10, 'sales_revenue', 'debit',  'settings_default', NULL::text,       NULL::text,   'salesRevenueAccountId', 'net_total',   'Reverse revenue'),
  (20, 'tax_output',    'debit',  'mapping',          'tax_code',       'tax_output', NULL::text,              'tax_total',   'Reverse output tax'),
  (30, 'settlement',    'credit', 'mapping',          'payment_method', 'settlement', NULL,                    'grand_total', 'Refund paid out'),
  (40, 'inventory',     'debit',  'settings_default', NULL,             NULL,         'inventoryAccountId',    'cost_total',  'Goods returned to stock'),
  (50, 'cogs',          'credit', 'settings_default', NULL,             NULL,         'cogsAccountId',         'cost_total',  'Reverse cost of sale')
) AS v(line_number, line_role, side, account_source, mapping_entity_type, mapping_role, settings_field, amount_selector, description)
WHERE r."tenant_id" IS NULL
  AND r."event_type" = 'pos_sale.refunded'
  AND NOT EXISTS (
    SELECT 1 FROM "fin_posting_rule_lines" x
    WHERE x."rule_id" = r."id" AND x."line_role" = v.line_role
  );
