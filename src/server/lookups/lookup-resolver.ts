import { getLookupTypeDefinition } from '#/features/lookups/lookup-catalog'
import { humanizeCode } from '#/features/lookups/lookup-enum-mirrors'
import { mergeLookupValues } from '#/features/lookups/lookup-merge'
import { ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import {
  lookupScopeFor,
  readAliasedValues,
  toRawStates,
} from '#/server/lookups/lookup-adapters'
import * as stateRepo from '#/server/repos/lkp-tenant-state-repo'
import * as typeRepo from '#/server/repos/lkp-type-repo'
import * as valueRepo from '#/server/repos/lkp-value-repo'
import type {
  LookupLocale,
  LookupOption,
  RawLookupValue,
} from '#/features/lookups/lookup-types'
import type { PrismaClientLike } from '#/server/db/types'

// Turns a lookup type code into an ordered, locale-resolved option list, and
// validates a stored code against it.
//
// This is where the four source kinds converge: 'generic' and 'enum' both read
// lkp_lookup_values (the seed writes enum label rows there), 'table' and 'geo'
// read their owning table through an adapter. All four then go through the same
// `mergeLookupValues`, so hide / rename / reorder / favourite behave identically
// no matter where the values live.

export interface ResolveOptions {
  locale?: LookupLocale
  includeInactive?: boolean
  includeHidden?: boolean
  // Scopes an aliased read — the geo cascade passes the parent country/city id.
  discriminator?: string | null
  cache?: LookupCache
  client?: PrismaClientLike
}

export interface ResolvedLookup {
  typeCode: string
  typeId: string | null
  typeName: string
  sourceKind: string
  isLocked: boolean
  allowTenantValues: boolean
  options: Array<LookupOption>
}

// Per-request memo. A 5,000-row import must not re-read the same type 5,000
// times; the cache is created by the caller and dies with the request.
export interface LookupCache {
  entries: Map<string, ResolvedLookup>
}

export function createLookupCache(): LookupCache {
  return { entries: new Map() }
}

function cacheKey(typeCode: string, options: ResolveOptions): string {
  return [
    typeCode,
    options.locale ?? 'en',
    options.includeInactive ? 'inactive' : '',
    options.includeHidden ? 'hidden' : '',
    options.discriminator ?? '',
  ].join('|')
}

export async function resolveLookup(
  tenantId: string,
  typeCode: string,
  options: ResolveOptions = {},
): Promise<ResolvedLookup> {
  const key = cacheKey(typeCode, options)
  const cached = options.cache?.entries.get(key)
  if (cached) return cached

  const client = options.client ?? prisma
  const locale = options.locale ?? 'en'

  const typeRow = await typeRepo.findLookupTypeByCode(tenantId, typeCode, client)
  // A code-defined type that has not been seeded yet still resolves — the
  // catalog is the source of truth, the DB row is its projection.
  const definition = getLookupTypeDefinition(typeCode)

  if (!typeRow && !definition) {
    throw new ValidationError(`Unknown lookup type "${typeCode}".`)
  }

  const sourceKind = typeRow?.sourceKind ?? definition?.sourceKind ?? 'generic'
  const sourceRef = typeRow?.sourceRef ?? definition?.sourceRef ?? null

  let rows: Array<RawLookupValue> = []

  if (sourceKind === 'table' || sourceKind === 'geo') {
    rows = await readAliasedValues(tenantId, sourceRef, options.discriminator ?? null, client)
  } else if (typeRow) {
    rows = (
      await valueRepo.listValuesForType(
        tenantId,
        typeRow.id,
        { includeInactive: true },
        client,
      )
    ).map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      code: row.code,
      label: row.label,
      labelAr: row.labelAr,
      description: row.description,
      color: row.color,
      icon: row.icon,
      parentId: row.parentId,
      isDefault: row.isDefault,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      metadata: (row.metadata ?? null) as Record<string, unknown> | null,
      deletedAt: row.deletedAt,
    }))
  }

  // Aliased rows live in another table, so their overrides are scoped by that
  // table's own scope name; generic/enum values share the 'lookup_value' scope.
  const scope = lookupScopeFor(sourceKind, sourceRef)
  const states = toRawStates(
    await stateRepo.listStatesForScope(tenantId, scope, rows.map((row) => row.id), client),
  )

  const resolved: ResolvedLookup = {
    typeCode,
    typeId: typeRow?.id ?? null,
    typeName: typeRow?.name ?? definition?.name ?? typeCode,
    sourceKind,
    isLocked: typeRow?.isLocked ?? definition?.isLocked ?? false,
    allowTenantValues: typeRow?.allowTenantValues ?? definition?.allowTenantValues ?? true,
    options: mergeLookupValues(rows, states, {
      locale,
      includeInactive: options.includeInactive,
      includeHidden: options.includeHidden,
    }),
  }

  options.cache?.entries.set(key, resolved)
  return resolved
}

// --- validation --------------------------------------------------------------

export interface ResolveCodeOptions extends ResolveOptions {
  required?: boolean
}

// Validates a code a client asked to store. Called from the SERVICE layer,
// before the repo write — never from a repo, never from a server function.
// This is how tenant-extensible lists stay validated without a z.enum.
export async function resolveLookupCode(
  tenantId: string,
  typeCode: string,
  code: string | null | undefined,
  options: ResolveCodeOptions = {},
): Promise<string | null> {
  const trimmed = typeof code === 'string' ? code.trim() : ''

  if (trimmed === '') {
    if (options.required) {
      const definition = getLookupTypeDefinition(typeCode)
      throw new ValidationError(`${definition?.name ?? typeCode} is required.`)
    }
    return null
  }

  const resolved = await resolveLookup(tenantId, typeCode, options)
  const match = resolved.options.find((option) => option.code === trimmed)

  if (!match) {
    throw new ValidationError(
      `"${trimmed}" is not a valid ${resolved.typeName} value.`,
    )
  }

  return match.code
}

export async function assertLookupCodes(
  tenantId: string,
  entries: ReadonlyArray<{
    typeCode: string
    code: string | null | undefined
    required?: boolean
  }>,
  options: ResolveOptions = {},
): Promise<void> {
  const cache = options.cache ?? createLookupCache()

  for (const entry of entries) {
    await resolveLookupCode(tenantId, entry.typeCode, entry.code, {
      ...options,
      cache,
      required: entry.required,
    })
  }
}

// Display helper for a stored code with no label row — an enum member added
// after the last seed, or a legacy value. Degrades to a humanized code rather
// than rendering an empty cell.
export async function resolveLookupLabel(
  tenantId: string,
  typeCode: string,
  code: string | null | undefined,
  options: ResolveOptions = {},
): Promise<string | null> {
  if (!code) return null

  const resolved = await resolveLookup(tenantId, typeCode, {
    ...options,
    includeInactive: true,
    includeHidden: true,
  })

  return resolved.options.find((option) => option.code === code)?.label ?? humanizeCode(code)
}

// Batch read for a screen with many selects — one round-trip instead of N.
export async function resolveLookupBundle(
  tenantId: string,
  typeCodes: ReadonlyArray<string>,
  options: ResolveOptions = {},
): Promise<Array<ResolvedLookup>> {
  const cache = options.cache ?? createLookupCache()
  const resolved: Array<ResolvedLookup> = []

  for (const typeCode of typeCodes) {
    resolved.push(await resolveLookup(tenantId, typeCode, { ...options, cache }))
  }

  return resolved
}
