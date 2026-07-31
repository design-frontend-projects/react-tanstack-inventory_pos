import { prisma } from '#/server/db/client'
import * as geoRepo from '#/server/repos/lkp-geo-repo'
import * as referenceRepo from '#/server/repos/lkp-reference-repo'
import type { PosReasonScope } from '#/server/db/generated/prisma/client'
import type {
  LookupScope,
  RawLookupValue,
  RawTenantValueState,
} from '#/features/lookups/lookup-types'
import type { PrismaClientLike } from '#/server/db/types'

// Adapters for ALIAS lookup types (sourceKind 'table' | 'geo').
//
// These tables already exist and are owned by their own modules; registering
// them as lookup types is what gives them a <LookupSelect> and a tenant-facing
// hide/rename/reorder UI without duplicating a single row. Each adapter maps
// the source table's columns onto `RawLookupValue`, so the ONE merge
// implementation in lookup-merge.ts serves every source kind.
//
// `sourceRef` is either a table name or `table:discriminator` (used by
// pos_reason_codes, which partitions on its `scope` column).

type Adapter = (
  tenantId: string,
  discriminator: string | null,
  client: PrismaClientLike,
) => Promise<Array<RawLookupValue>>

// Rows whose tenant_id is nullable: NULL is a shared system default that every
// workspace sees, matching the lkp_lookup_values scoping rule.
function sharedScope(tenantId: string) {
  return { OR: [{ tenantId: null }, { tenantId }] }
}

function fromCodeName(
  rows: ReadonlyArray<{
    id: string
    tenantId?: string | null
    code: string
    name: string
    nameAr?: string | null
    description?: string | null
    displayOrder?: number
    sortOrder?: number
    color?: string | null
    isActive: boolean
    deletedAt?: Date | null
  }>,
): Array<RawLookupValue> {
  return rows.map((row) => ({
    id: row.id,
    tenantId: row.tenantId ?? null,
    code: row.code,
    label: row.name,
    labelAr: row.nameAr ?? null,
    description: row.description ?? null,
    color: row.color ?? null,
    isActive: row.isActive,
    sortOrder: row.displayOrder ?? row.sortOrder ?? 0,
    deletedAt: row.deletedAt ?? null,
  }))
}

// Several Pod*/Res* lookup tables call the display column `label`, not `name`.
function fromCodeLabel(
  rows: ReadonlyArray<{
    id: string
    tenantId?: string | null
    code: string
    label: string
    isActive: boolean
  }>,
): Array<RawLookupValue> {
  return rows.map((row) => ({
    id: row.id,
    tenantId: row.tenantId ?? null,
    code: row.code,
    label: row.label,
    labelAr: null,
    isActive: row.isActive,
    sortOrder: 0,
    deletedAt: null,
  }))
}

// `| undefined` on the value type, not just at the call site: a catalog entry
// can name a table that has no adapter (yet), and assignment narrowing would
// otherwise make the guard in `readAliasedValues` look like dead code.
const ADAPTERS: Record<string, Adapter | undefined> = {
  owner_activity_options: async (_tenantId, _discriminator, client) =>
    fromCodeName(
      await client.ownerActivityOption.findMany({
        where: { deletedAt: null },
        orderBy: { displayOrder: 'asc' },
      }),
    ),

  lkp_currencies: async (_tenantId, _discriminator, client) => {
    const rows = await referenceRepo.listCurrencies({ includeInactive: true }, client)
    return rows.map((row) => ({
      id: row.id,
      tenantId: null,
      code: row.code,
      label: row.symbol ? `${row.code} — ${row.name}` : `${row.code} — ${row.name}`,
      labelAr: row.nameAr ? `${row.code} — ${row.nameAr}` : null,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      metadata: {
        symbol: row.symbol,
        symbolNative: row.symbolNative,
        decimalPlaces: row.decimalPlaces,
      },
    }))
  },

  lkp_timezones: async (_tenantId, _discriminator, client) => {
    const rows = await referenceRepo.listTimezones({ includeInactive: true }, client)
    return rows.map((row) => ({
      id: row.id,
      tenantId: null,
      code: row.ianaName,
      label: `${formatOffset(row.utcOffsetMinutes)} ${row.ianaName}`,
      labelAr: row.nameAr,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      metadata: { utcOffsetMinutes: row.utcOffsetMinutes, abbreviation: row.abbreviation },
    }))
  },

  lkp_languages: async (_tenantId, _discriminator, client) => {
    const rows = await referenceRepo.listLanguages({ includeInactive: true }, client)
    return rows.map((row) => ({
      id: row.id,
      tenantId: null,
      code: row.code,
      label: row.nativeName ? `${row.name} (${row.nativeName})` : row.name,
      labelAr: row.nameAr,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      metadata: { direction: row.direction, isAppLocale: row.isAppLocale },
    }))
  },

  pos_payment_methods: async (tenantId, _discriminator, client) =>
    fromCodeName(
      await client.posPaymentMethod.findMany({
        where: { tenantId, deletedAt: null },
        orderBy: { displayOrder: 'asc' },
      }),
    ),

  pos_reason_codes: async (tenantId, discriminator, client) =>
    fromCodeName(
      await client.posReasonCode.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(discriminator ? { scope: discriminator as PosReasonScope } : {}),
        },
        orderBy: { displayOrder: 'asc' },
      }),
    ),

  pod_document_statuses: async (tenantId, discriminator, client) =>
    fromCodeName(
      await client.podDocumentStatus.findMany({
        where: {
          ...sharedScope(tenantId),
          ...(discriminator ? { entityType: discriminator } : {}),
        },
        orderBy: { sortOrder: 'asc' },
      }),
    ),

  pod_incoterms: async (tenantId, _discriminator, client) =>
    fromCodeLabel(await client.podIncoterm.findMany({ where: sharedScope(tenantId) })),

  pod_return_reasons: async (tenantId, _discriminator, client) =>
    fromCodeLabel(await client.podReturnReason.findMany({ where: sharedScope(tenantId) })),

  pod_payment_methods: async (tenantId, _discriminator, client) =>
    fromCodeLabel(await client.podPaymentMethod.findMany({ where: sharedScope(tenantId) })),

  pod_landed_cost_types: async (tenantId, _discriminator, client) =>
    fromCodeLabel(await client.podLandedCostType.findMany({ where: sharedScope(tenantId) })),

  pod_debit_note_reasons: async (tenantId, _discriminator, client) =>
    fromCodeLabel(await client.podDebitNoteReason.findMany({ where: sharedScope(tenantId) })),

  pod_supplier_categories: async (tenantId, _discriminator, client) =>
    fromCodeName(
      await client.podSupplierCategory.findMany({ where: { tenantId, deletedAt: null } }),
    ),

  fin_account_classes: async (tenantId, _discriminator, client) =>
    fromCodeName(
      await client.finAccountClass.findMany({
        where: sharedScope(tenantId),
        orderBy: { displayOrder: 'asc' },
      }),
    ),

  fin_account_types: async (tenantId, _discriminator, client) =>
    fromCodeName(
      await client.finAccountType.findMany({
        where: sharedScope(tenantId),
        orderBy: { displayOrder: 'asc' },
      }),
    ),

  fin_tax_codes: async (tenantId, _discriminator, client) =>
    fromCodeName(
      await client.finTaxCode.findMany({ where: { tenantId, deletedAt: null } }),
    ),

  fin_payment_terms: async (tenantId, _discriminator, client) =>
    fromCodeName(await client.finPaymentTerm.findMany({ where: sharedScope(tenantId) })),

  res_void_reasons: async (tenantId, _discriminator, client) =>
    fromCodeLabel(await client.resVoidReason.findMany({ where: { tenantId } })),

  res_cancel_reasons: async (tenantId, _discriminator, client) =>
    fromCodeLabel(await client.resCancelReason.findMany({ where: { tenantId } })),

  res_service_types: async (tenantId, _discriminator, client) =>
    fromCodeName(
      await client.resServiceType.findMany({
        where: { tenantId, deletedAt: null },
        orderBy: { displayOrder: 'asc' },
      }),
    ),

  // --- geo ---
  lkp_countries: async (_tenantId, _discriminator, client) => {
    const rows = await geoRepo.listCountries({ includeInactive: true }, client)
    return rows.map((row) => ({
      id: row.id,
      tenantId: null,
      code: row.code,
      label: row.flagEmoji ? `${row.flagEmoji} ${row.name}` : row.name,
      labelAr: row.nameAr,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      metadata: {
        callingCode: row.callingCode,
        defaultCurrency: row.defaultCurrency,
        defaultTimezone: row.defaultTimezone,
      },
    }))
  },

  lkp_states: async (tenantId, discriminator, client) => {
    const rows = await geoRepo.listStates(
      tenantId,
      { countryCode: discriminator ?? undefined, includeInactive: true },
      client,
    )
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      code: row.code,
      label: row.name,
      labelAr: row.nameAr,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      deletedAt: row.deletedAt,
    }))
  },

  lkp_cities: async (tenantId, discriminator, client) => {
    const rows = await geoRepo.listCities(
      tenantId,
      { countryCode: discriminator ?? undefined, includeInactive: true, limit: 500 },
      client,
    )
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      code: row.code,
      label: row.name,
      labelAr: row.nameAr,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      deletedAt: row.deletedAt,
    }))
  },

  lkp_areas: async (tenantId, discriminator, client) => {
    const rows = await geoRepo.listAreas(
      tenantId,
      { cityId: discriminator ?? undefined, includeInactive: true },
      client,
    )
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      code: row.code,
      label: row.name,
      labelAr: row.nameAr,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      deletedAt: row.deletedAt,
      metadata: {
        deliveryFee: row.deliveryFee?.toString() ?? null,
        etaMinutes: row.etaMinutes,
        isDeliverable: row.isDeliverable,
      },
    }))
  },
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+'
  const absolute = Math.abs(minutes)
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0')
  const rest = String(absolute % 60).padStart(2, '0')
  return `(UTC${sign}${hours}:${rest})`
}

// Which `lkp_tenant_value_states.scope` an override on this type's values must
// use. Generic and enum values share 'lookup_value'; aliased rows live in their
// own table and so get their own scope, which is what stops a country override
// from colliding with a lookup-value override of the same id.
export function lookupScopeFor(
  sourceKind: string,
  sourceRef: string | null,
): LookupScope {
  if (sourceKind !== 'geo' && sourceKind !== 'table') return 'lookup_value'

  switch (sourceRef?.split(':')[0]) {
    case 'lkp_countries':
      return 'country'
    case 'lkp_states':
      return 'state'
    case 'lkp_cities':
      return 'city'
    case 'lkp_areas':
      return 'area'
    case 'lkp_currencies':
      return 'currency'
    case 'lkp_timezones':
      return 'timezone'
    case 'lkp_languages':
      return 'language'
    default:
      return 'lookup_value'
  }
}

// Prisma types a Json column as `JsonValue` (string | number | array | …), but
// an override's metadata is always an object or null. Narrowing here keeps the
// cast in one place instead of at every merge call site.
export function toRawStates(
  rows: ReadonlyArray<{
    targetId: string
    isHidden: boolean
    isFavorite: boolean
    labelOverride: string | null
    labelArOverride: string | null
    colorOverride: string | null
    sortOrderOverride: number | null
    metadataOverride: unknown
  }>,
): Array<RawTenantValueState> {
  return rows.map((row) => ({
    targetId: row.targetId,
    isHidden: row.isHidden,
    isFavorite: row.isFavorite,
    labelOverride: row.labelOverride,
    labelArOverride: row.labelArOverride,
    colorOverride: row.colorOverride,
    sortOrderOverride: row.sortOrderOverride,
    metadataOverride:
      row.metadataOverride !== null &&
      typeof row.metadataOverride === 'object' &&
      !Array.isArray(row.metadataOverride)
        ? (row.metadataOverride as Record<string, unknown>)
        : null,
  }))
}

export function hasLookupAdapter(sourceRef: string | null): boolean {
  if (!sourceRef) return false
  return Object.hasOwn(ADAPTERS, sourceRef.split(':')[0])
}

// Reads the aliased table and returns rows in `RawLookupValue` shape. Returns
// an empty list for an unknown sourceRef rather than throwing: a stale catalog
// entry should degrade to an empty picker, not a 500.
export async function readAliasedValues(
  tenantId: string,
  sourceRef: string | null,
  // Overrides the `table:discriminator` suffix — used by the geo cascade to
  // scope states/cities/areas to the currently-selected parent.
  discriminatorOverride: string | null = null,
  client: PrismaClientLike = prisma,
): Promise<Array<RawLookupValue>> {
  if (!sourceRef) return []

  const [table, discriminator = null] = sourceRef.split(':')
  const adapter = ADAPTERS[table]
  if (!adapter) return []

  return adapter(tenantId, discriminatorOverride ?? discriminator, client)
}
