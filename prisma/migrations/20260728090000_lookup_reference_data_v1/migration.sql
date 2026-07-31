-- Lookup / reference data (spec 011).
--
-- Two tiers: dedicated tables for geography/currency/timezone/language, plus a
-- generic lkp_lookup_types + lkp_lookup_values engine for the long tail of
-- code lists. Nullable tenant_id = seeded system row a tenant may override.
--
-- No new enum types: source_kind, scope, direction and state.type are TEXT,
-- so this migration never needs ALTER TYPE ... ADD VALUE (which cannot run in
-- the same transaction as CREATE TABLE).

-- --- global ISO catalogs -----------------------------------------------------

CREATE TABLE "lkp_currencies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "numeric_code" TEXT,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "symbol" TEXT,
    "symbol_native" TEXT,
    "decimal_places" INTEGER NOT NULL DEFAULT 2,
    "is_crypto" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lkp_currencies_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_currencies_code_key" ON "lkp_currencies" ("code");
CREATE INDEX "lkp_currencies_active_idx" ON "lkp_currencies" ("is_active", "sort_order");

CREATE TABLE "lkp_countries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "alpha3_code" TEXT NOT NULL,
    "numeric_code" TEXT,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "official_name" TEXT,
    "calling_code" TEXT,
    "currency_id" UUID,
    "default_currency" TEXT,
    "default_timezone" TEXT,
    "default_locale" TEXT,
    "region" TEXT,
    "subregion" TEXT,
    "flag_emoji" TEXT,
    "postal_code_regex" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lkp_countries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_countries_code_key" ON "lkp_countries" ("code");
CREATE UNIQUE INDEX "lkp_countries_alpha3_code_key" ON "lkp_countries" ("alpha3_code");
CREATE INDEX "lkp_countries_active_idx" ON "lkp_countries" ("is_active", "sort_order");
CREATE INDEX "lkp_countries_region_idx" ON "lkp_countries" ("region");

ALTER TABLE "lkp_countries"
    ADD CONSTRAINT "lkp_countries_currency_id_fkey"
    FOREIGN KEY ("currency_id") REFERENCES "lkp_currencies" ("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "lkp_timezones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "iana_name" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "abbreviation" TEXT,
    "country_code" TEXT,
    "utc_offset_minutes" INTEGER NOT NULL,
    "dst_offset_minutes" INTEGER,
    "is_deprecated" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lkp_timezones_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_timezones_iana_name_key" ON "lkp_timezones" ("iana_name");
CREATE INDEX "lkp_timezones_country_idx" ON "lkp_timezones" ("country_code");
CREATE INDEX "lkp_timezones_active_offset_idx" ON "lkp_timezones" ("is_active", "utc_offset_minutes");

CREATE TABLE "lkp_languages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "code3" TEXT,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "native_name" TEXT,
    "direction" TEXT NOT NULL DEFAULT 'ltr',
    "is_app_locale" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lkp_languages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_languages_code_key" ON "lkp_languages" ("code");
CREATE INDEX "lkp_languages_active_idx" ON "lkp_languages" ("is_active", "sort_order");

-- --- sub-national geography (system rows + tenant rows) ----------------------

CREATE TABLE "lkp_states" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID,
    "country_id" UUID NOT NULL,
    "country_code" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "type" TEXT,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "lkp_states_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_states_tenant_country_code_unique" ON "lkp_states" ("tenant_id", "country_id", "code");
CREATE INDEX "lkp_states_tenant_country_active_idx" ON "lkp_states" ("tenant_id", "country_code", "is_active");
CREATE INDEX "lkp_states_country_active_idx" ON "lkp_states" ("country_id", "is_active", "sort_order");

ALTER TABLE "lkp_states"
    ADD CONSTRAINT "lkp_states_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lkp_states"
    ADD CONSTRAINT "lkp_states_country_id_fkey"
    FOREIGN KEY ("country_id") REFERENCES "lkp_countries" ("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "lkp_cities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID,
    "country_id" UUID NOT NULL,
    "country_code" TEXT NOT NULL,
    "state_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "postal_code" TEXT,
    "timezone" TEXT,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "is_capital" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "lkp_cities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_cities_tenant_country_code_unique" ON "lkp_cities" ("tenant_id", "country_id", "code");
CREATE INDEX "lkp_cities_tenant_state_active_idx" ON "lkp_cities" ("tenant_id", "state_id", "is_active");
CREATE INDEX "lkp_cities_country_active_idx" ON "lkp_cities" ("country_id", "is_active", "sort_order");
CREATE INDEX "lkp_cities_name_idx" ON "lkp_cities" ("name");

ALTER TABLE "lkp_cities"
    ADD CONSTRAINT "lkp_cities_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lkp_cities"
    ADD CONSTRAINT "lkp_cities_country_id_fkey"
    FOREIGN KEY ("country_id") REFERENCES "lkp_countries" ("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lkp_cities"
    ADD CONSTRAINT "lkp_cities_state_id_fkey"
    FOREIGN KEY ("state_id") REFERENCES "lkp_states" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "lkp_areas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID,
    "city_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "postal_code" TEXT,
    "delivery_fee" DECIMAL(19,4),
    "min_order_amount" DECIMAL(19,4),
    "eta_minutes" INTEGER,
    "is_deliverable" BOOLEAN NOT NULL DEFAULT true,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "lkp_areas_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_areas_tenant_city_code_unique" ON "lkp_areas" ("tenant_id", "city_id", "code");
CREATE INDEX "lkp_areas_tenant_city_active_idx" ON "lkp_areas" ("tenant_id", "city_id", "is_active");
CREATE INDEX "lkp_areas_city_deliverable_idx" ON "lkp_areas" ("city_id", "is_deliverable", "sort_order");

ALTER TABLE "lkp_areas"
    ADD CONSTRAINT "lkp_areas_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lkp_areas"
    ADD CONSTRAINT "lkp_areas_city_id_fkey"
    FOREIGN KEY ("city_id") REFERENCES "lkp_cities" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- --- generic lookup engine ---------------------------------------------------

CREATE TABLE "lkp_lookup_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ar" TEXT,
    "description" TEXT,
    "module_key" TEXT NOT NULL,
    "source_kind" TEXT NOT NULL DEFAULT 'generic',
    "source_ref" TEXT,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "is_hierarchical" BOOLEAN NOT NULL DEFAULT false,
    "allow_tenant_values" BOOLEAN NOT NULL DEFAULT true,
    "allow_hide" BOOLEAN NOT NULL DEFAULT true,
    "allow_rename" BOOLEAN NOT NULL DEFAULT true,
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "icon" TEXT,
    "metadata_schema" JSONB,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "lkp_lookup_types_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_lookup_types_tenant_code_unique" ON "lkp_lookup_types" ("tenant_id", "code");
CREATE INDEX "lkp_lookup_types_tenant_module_idx" ON "lkp_lookup_types" ("tenant_id", "module_key", "is_active");
CREATE INDEX "lkp_lookup_types_code_idx" ON "lkp_lookup_types" ("code");

ALTER TABLE "lkp_lookup_types"
    ADD CONSTRAINT "lkp_lookup_types_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "lkp_lookup_values" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID,
    "type_id" UUID NOT NULL,
    "parent_id" UUID,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "label_ar" TEXT,
    "description" TEXT,
    "color" TEXT,
    "icon" TEXT,
    "enum_value" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "lkp_lookup_values_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_lookup_values_type_tenant_code_unique" ON "lkp_lookup_values" ("type_id", "tenant_id", "code");
CREATE INDEX "lkp_lookup_values_type_tenant_active_idx" ON "lkp_lookup_values" ("type_id", "tenant_id", "is_active", "sort_order");
CREATE INDEX "lkp_lookup_values_tenant_active_idx" ON "lkp_lookup_values" ("tenant_id", "is_active");
CREATE INDEX "lkp_lookup_values_parent_idx" ON "lkp_lookup_values" ("parent_id");

ALTER TABLE "lkp_lookup_values"
    ADD CONSTRAINT "lkp_lookup_values_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lkp_lookup_values"
    ADD CONSTRAINT "lkp_lookup_values_type_id_fkey"
    FOREIGN KEY ("type_id") REFERENCES "lkp_lookup_types" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lkp_lookup_values"
    ADD CONSTRAINT "lkp_lookup_values_parent_id_fkey"
    FOREIGN KEY ("parent_id") REFERENCES "lkp_lookup_values" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "lkp_tenant_value_states" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "is_favorite" BOOLEAN NOT NULL DEFAULT false,
    "label_override" TEXT,
    "label_ar_override" TEXT,
    "color_override" TEXT,
    "sort_order_override" INTEGER,
    "metadata_override" JSONB,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lkp_tenant_value_states_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lkp_tenant_value_states_scope_unique" ON "lkp_tenant_value_states" ("tenant_id", "scope", "target_id");
CREATE INDEX "lkp_tenant_value_states_tenant_scope_idx" ON "lkp_tenant_value_states" ("tenant_id", "scope", "is_hidden");

ALTER TABLE "lkp_tenant_value_states"
    ADD CONSTRAINT "lkp_tenant_value_states_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant_accounts" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- --- system-row uniqueness ---------------------------------------------------
-- Postgres treats NULL != NULL, so the composite uniques above do NOT dedupe
-- rows where tenant_id IS NULL. These partial indexes close that gap and are
-- what lets the seed use createMany({ skipDuplicates: true }) for the ~1,100
-- global rows instead of 1,100 sequential findFirst round-trips.

CREATE UNIQUE INDEX "lkp_lookup_types_system_code_unique"
    ON "lkp_lookup_types" ("code")
    WHERE "tenant_id" IS NULL AND "deleted_at" IS NULL;

CREATE UNIQUE INDEX "lkp_lookup_values_system_code_unique"
    ON "lkp_lookup_values" ("type_id", "code")
    WHERE "tenant_id" IS NULL AND "deleted_at" IS NULL;

CREATE UNIQUE INDEX "lkp_states_system_code_unique"
    ON "lkp_states" ("country_id", "code")
    WHERE "tenant_id" IS NULL AND "deleted_at" IS NULL;

CREATE UNIQUE INDEX "lkp_cities_system_code_unique"
    ON "lkp_cities" ("country_id", "code")
    WHERE "tenant_id" IS NULL AND "deleted_at" IS NULL;

CREATE UNIQUE INDEX "lkp_areas_system_code_unique"
    ON "lkp_areas" ("city_id", "code")
    WHERE "tenant_id" IS NULL AND "deleted_at" IS NULL;

-- --- city search -------------------------------------------------------------
-- The city picker is the only reference list that can outgrow a client-side
-- filter, so it gets trigram indexes on both name columns.

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "lkp_cities_name_trgm_idx" ON "lkp_cities" USING gin ("name" gin_trgm_ops);
CREATE INDEX "lkp_cities_name_ar_trgm_idx" ON "lkp_cities" USING gin ("name_ar" gin_trgm_ops);
