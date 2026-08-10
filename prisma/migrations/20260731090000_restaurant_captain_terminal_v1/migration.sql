-- Captain Order Terminal (restaurant module).
--
-- No `ALTER TYPE ... ADD VALUE` anywhere: Prisma runs this file inside one
-- transaction and an enum value added there cannot be used until it commits.
-- Consequences baked into the design:
--   * partial refunds keep the order status 'completed'; only a full refund
--     transitions to the existing 'refunded' member,
--   * refund numbers derive from the order number (CR-{order}-{n}) rather than
--     a new ResSequenceType member,
--   * delivery fulfilment mode derives from partner_id IS NULL rather than a
--     new enum.

-- Third-party delivery aggregators (Talabat, Uber Eats, ...).
CREATE TABLE "res_delivery_partners" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "branch_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "contact_email" TEXT,
    "commission_rate" DECIMAL(9,6) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "res_delivery_partners_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "res_delivery_partners_tenant_branch_code_unique"
    ON "res_delivery_partners"("tenant_id", "branch_id", "code");
CREATE INDEX "res_delivery_partners_tenant_branch_idx"
    ON "res_delivery_partners"("tenant_id", "branch_id");

ALTER TABLE "res_delivery_partners"
    ADD CONSTRAINT "res_delivery_partners_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Refund header + lines for settled orders.
CREATE TABLE "res_order_refunds" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "refund_number" TEXT NOT NULL,
    "reason" TEXT,
    "reason_id" UUID,
    "subtotal" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "discount_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "tax_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "grand_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "restocked" BOOLEAN NOT NULL DEFAULT false,
    "is_full" BOOLEAN NOT NULL DEFAULT false,
    "created_by_profile_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "res_order_refunds_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "res_order_refunds_tenant_order_number_unique"
    ON "res_order_refunds"("tenant_id", "order_id", "refund_number");
CREATE INDEX "res_order_refunds_tenant_order_idx"
    ON "res_order_refunds"("tenant_id", "order_id");

ALTER TABLE "res_order_refunds"
    ADD CONSTRAINT "res_order_refunds_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "res_order_refunds"
    ADD CONSTRAINT "res_order_refunds_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "res_orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "res_order_refund_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "refund_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "unit_price" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "line_discount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "line_tax" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "line_total" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "restock" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "res_order_refund_lines_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "res_order_refund_lines_tenant_refund_idx"
    ON "res_order_refund_lines"("tenant_id", "refund_id");
CREATE INDEX "res_order_refund_lines_tenant_item_idx"
    ON "res_order_refund_lines"("tenant_id", "order_item_id");

ALTER TABLE "res_order_refund_lines"
    ADD CONSTRAINT "res_order_refund_lines_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "res_order_refund_lines"
    ADD CONSTRAINT "res_order_refund_lines_refund_id_fkey"
    FOREIGN KEY ("refund_id") REFERENCES "res_order_refunds"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "res_order_refund_lines"
    ADD CONSTRAINT "res_order_refund_lines_order_item_id_fkey"
    FOREIGN KEY ("order_item_id") REFERENCES "res_order_items"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Deliveries: contact capture, partner hand-off, and the fee actually charged.
ALTER TABLE "res_deliveries"
    ADD COLUMN "partner_id" UUID,
    ADD COLUMN "contact_name" TEXT,
    ADD COLUMN "contact_phone" TEXT,
    ADD COLUMN "fee_amount" DECIMAL(19,4) NOT NULL DEFAULT 0;

-- Orders: invoice identity, print bookkeeping, and the paperless receipt token.
ALTER TABLE "res_orders"
    ADD COLUMN "invoice_number" TEXT,
    ADD COLUMN "receipt_token" TEXT,
    ADD COLUMN "paperless_at" TIMESTAMP(3),
    ADD COLUMN "print_count" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "last_printed_at" TIMESTAMP(3);

-- The token is the whole authentication for the public /receipt/$token page, so
-- it must be globally unique; most orders never mint one.
CREATE UNIQUE INDEX "res_orders_receipt_token_key"
    ON "res_orders"("receipt_token");

-- Order items: refund cap.
ALTER TABLE "res_order_items"
    ADD COLUMN "refunded_qty" DECIMAL(18,4) NOT NULL DEFAULT 0;

-- Tax configs: fields the shared pricing tax-engine requires for compound taxes.
ALTER TABLE "res_tax_configs"
    ADD COLUMN "is_compound" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "sequence" INTEGER NOT NULL DEFAULT 0;

-- Order charges: discriminator between rule-derived rows (deleted + re-derived
-- on every totals recomputation) and manual rows (tips) that must survive it.
ALTER TABLE "res_order_charges"
    ADD COLUMN "rule_id" UUID;

CREATE INDEX "res_order_charges_tenant_order_rule_idx"
    ON "res_order_charges"("tenant_id", "order_id", "rule_id");
