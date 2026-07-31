import {
  LOOKUP_TYPE_DEFINITIONS,
  getLookupTypeDefinition,
} from '#/features/lookups/lookup-catalog'
import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { lookupScopeFor } from '#/server/lookups/lookup-adapters'
import {
  assertFound,
  assertHideAllowed,
  assertRenameAllowed,
  assertTenantValuesAllowed,
  lookupAudit,
  normalizeCode,
} from '#/server/lookups/lookup-guards'
import { parseLookupValueCsv } from '#/server/lookups/lookup-import'
import { resolveLookup } from '#/server/lookups/lookup-resolver'
import * as stateRepo from '#/server/repos/lkp-tenant-state-repo'
import * as typeRepo from '#/server/repos/lkp-type-repo'
import * as valueRepo from '#/server/repos/lkp-value-repo'
import type { ImportIssue } from '#/server/lookups/lookup-import'
import type {
  LookupOption,
  LookupTypeSummary,
} from '#/features/lookups/lookup-types'
import type { CurrentUserContext } from '#/types/auth'

// Tenant-facing lookup operations: browse the catalog, add workspace values,
// and hide / rename / recolour / reorder the seeded ones.
//
// Every write goes through the guards in lookup-guards.ts first — a LOCKED type
// (a Prisma enum) or an ALIASed table can be re-presented but not extended.

const AUDIT_ENTITY_TYPE = 'lkp_lookup_value'
const AUDIT_ENTITY_STATE = 'lkp_tenant_value_state'

export interface LookupCatalogEntry extends LookupTypeSummary {
  overrideCount: number
  tenantValueCount: number
}

// The catalog screen's index: every type the workspace can see, with enough
// counts to show "12 values · 3 customised" without opening each one.
export async function listLookupCatalog(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { moduleKey?: string; search?: string; includeInactive?: boolean } = {},
): Promise<Array<LookupCatalogEntry>> {
  const [rows, counts, overrides] = await Promise.all([
    typeRepo.listLookupTypes(tenantId, filters),
    typeRepo.countValuesByType(tenantId),
    stateRepo.listStatesForScope(tenantId, 'lookup_value'),
  ])

  const countByType = new Map(counts.map((row) => [row.typeId, row._count._all]))
  const overrideIds = new Set(overrides.map((row) => row.targetId))

  const tenantValues = await prisma.lkpLookupValue.findMany({
    where: { tenantId, deletedAt: null },
    select: { id: true, typeId: true },
  })
  const tenantCountByType = tenantValues.reduce<Map<string, number>>((map, row) => {
    map.set(row.typeId, (map.get(row.typeId) ?? 0) + 1)
    return map
  }, new Map())

  const overrideByType = await prisma.lkpLookupValue.findMany({
    where: { id: { in: [...overrideIds] } },
    select: { id: true, typeId: true },
  })
  const overrideCountByType = overrideByType.reduce<Map<string, number>>((map, row) => {
    map.set(row.typeId, (map.get(row.typeId) ?? 0) + 1)
    return map
  }, new Map())

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    nameAr: row.nameAr,
    description: row.description,
    moduleKey: row.moduleKey,
    sourceKind: row.sourceKind as LookupTypeSummary['sourceKind'],
    sourceRef: row.sourceRef,
    isLocked: row.isLocked,
    isHierarchical: row.isHierarchical,
    allowTenantValues: row.allowTenantValues,
    allowHide: row.allowHide,
    allowRename: row.allowRename,
    isSystem: row.isSystem,
    icon: row.icon,
    valueCount: countByType.get(row.id) ?? 0,
    tenantValueCount: tenantCountByType.get(row.id) ?? 0,
    overrideCount: overrideCountByType.get(row.id) ?? 0,
  }))
}

// Modules present in the catalog, so the screen's filter chips are driven by
// data rather than a second hardcoded list.
export function listLookupModules(): Array<{ key: string; typeCount: number }> {
  const counts = LOOKUP_TYPE_DEFINITIONS.reduce<Map<string, number>>((map, definition) => {
    map.set(definition.moduleKey, (map.get(definition.moduleKey) ?? 0) + 1)
    return map
  }, new Map())

  return [...counts.entries()]
    .map(([key, typeCount]) => ({ key, typeCount }))
    .sort((a, b) => a.key.localeCompare(b.key))
}

export interface LookupValueList {
  typeCode: string
  typeName: string
  sourceKind: string
  isLocked: boolean
  allowTenantValues: boolean
  options: Array<LookupOption>
}

export async function listLookupValues(
  _context: CurrentUserContext,
  tenantId: string,
  input: {
    typeCode: string
    locale?: 'en' | 'ar'
    includeInactive?: boolean
    includeHidden?: boolean
    discriminator?: string | null
  },
): Promise<LookupValueList> {
  const resolved = await resolveLookup(tenantId, input.typeCode, {
    locale: input.locale,
    includeInactive: input.includeInactive,
    includeHidden: input.includeHidden,
    discriminator: input.discriminator,
  })

  return {
    typeCode: resolved.typeCode,
    typeName: resolved.typeName,
    sourceKind: resolved.sourceKind,
    isLocked: resolved.isLocked,
    allowTenantValues: resolved.allowTenantValues,
    options: resolved.options,
  }
}

export async function listLookupBundle(
  context: CurrentUserContext,
  tenantId: string,
  input: { typeCodes: ReadonlyArray<string>; locale?: 'en' | 'ar' },
): Promise<Array<LookupValueList>> {
  const bundles: Array<LookupValueList> = []

  for (const typeCode of input.typeCodes) {
    bundles.push(
      await listLookupValues(context, tenantId, { typeCode, locale: input.locale }),
    )
  }

  return bundles
}

// --- tenant-owned values -----------------------------------------------------

export interface LookupValueInput {
  code: string
  label: string
  labelAr?: string | null
  description?: string | null
  color?: string | null
  parentId?: string | null
  isDefault?: boolean
  sortOrder?: number
  isActive?: boolean
  metadata?: Record<string, unknown> | null
}

async function requireEditableType(tenantId: string, typeCode: string) {
  const row = await typeRepo.findLookupTypeByCode(tenantId, typeCode)
  const definition = getLookupTypeDefinition(typeCode)

  if (!row) {
    throw new ValidationError(
      definition
        ? `Lookup type "${typeCode}" has not been seeded yet. Run the database seed first.`
        : `Unknown lookup type "${typeCode}".`,
    )
  }

  return row
}

export async function createLookupValue(
  context: CurrentUserContext,
  tenantId: string,
  input: LookupValueInput & { typeCode: string },
) {
  const type = await requireEditableType(tenantId, input.typeCode)
  assertTenantValuesAllowed(type)

  const code = normalizeCode(input.code, type.name)
  const existing = await valueRepo.findValueByCode(tenantId, type.id, code)
  if (existing) {
    throw new ConflictError(`"${code}" already exists in ${type.name}.`)
  }

  const created = await prisma.$transaction(async (tx) => {
    const value = await valueRepo.createValue(
      tenantId,
      {
        typeId: type.id,
        code,
        label: input.label,
        labelAr: input.labelAr,
        description: input.description,
        color: input.color,
        parentId: input.parentId,
        isDefault: input.isDefault,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
        metadata: input.metadata,
      },
      context.profileId,
      tx,
    )

    if (input.isDefault) {
      await valueRepo.clearDefaultForType(tenantId, type.id, value.id, tx)
    }

    return value
  })

  await lookupAudit(context, tenantId, 'lookup.manage', AUDIT_ENTITY_TYPE, created.id, {
    typeCode: type.code,
    code,
  })

  return created
}

export async function updateLookupValue(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<LookupValueInput>,
) {
  const existing = assertFound(
    await valueRepo.findValueById(tenantId, id),
    'Lookup value not found.',
  )

  // A system row is never edited in place — the tenant gets an override instead,
  // so a later platform change to the seeded value still flows through.
  if (existing.tenantId === null) {
    throw new ConflictError(
      'This is a system value. Use "Customise" to rename, recolour or reorder it for this workspace.',
    )
  }

  const updated = await prisma.$transaction(async (tx) => {
    const value = await valueRepo.updateValue(
      tenantId,
      id,
      {
        ...input,
        ...(input.code ? { code: normalizeCode(input.code, 'lookup value') } : {}),
      },
      context.profileId,
      tx,
    )

    if (value && input.isDefault) {
      await valueRepo.clearDefaultForType(tenantId, value.typeId, value.id, tx)
    }

    return value
  })

  const value = assertFound(updated, 'Lookup value not found.')
  await lookupAudit(context, tenantId, 'lookup.manage', AUDIT_ENTITY_TYPE, id, {
    code: value.code,
  })

  return value
}

export async function deleteLookupValue(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const existing = assertFound(
    await valueRepo.findValueById(tenantId, id),
    'Lookup value not found.',
  )

  if (existing.tenantId === null) {
    throw new ConflictError(
      'A system value cannot be deleted. Hide it instead — existing records keep working.',
    )
  }

  const removed = await valueRepo.softDeleteValue(tenantId, id, context.profileId)
  await lookupAudit(context, tenantId, 'lookup.manage', AUDIT_ENTITY_TYPE, id, {
    code: existing.code,
    removed,
  })

  return { removed }
}

// --- overrides on system values ---------------------------------------------

export interface LookupOverrideInput {
  isHidden?: boolean
  isFavorite?: boolean
  labelOverride?: string | null
  labelArOverride?: string | null
  colorOverride?: string | null
  sortOrderOverride?: number | null
}

export async function setLookupOverride(
  context: CurrentUserContext,
  tenantId: string,
  input: { typeCode: string; targetId: string } & LookupOverrideInput,
) {
  const type = await requireEditableType(tenantId, input.typeCode)

  if (input.isHidden === true) assertHideAllowed(type)
  if (input.labelOverride !== undefined || input.labelArOverride !== undefined) {
    assertRenameAllowed(type)
  }

  const scope = lookupScopeFor(type.sourceKind, type.sourceRef)
  const state = await stateRepo.upsertState(
    tenantId,
    scope,
    input.targetId,
    {
      isHidden: input.isHidden,
      isFavorite: input.isFavorite,
      labelOverride: input.labelOverride,
      labelArOverride: input.labelArOverride,
      colorOverride: input.colorOverride,
      sortOrderOverride: input.sortOrderOverride,
    },
    context.profileId,
  )

  await lookupAudit(context, tenantId, 'lookup.override', AUDIT_ENTITY_STATE, state.id, {
    typeCode: type.code,
    scope,
    targetId: input.targetId,
  })

  return state
}

export async function clearLookupOverride(
  context: CurrentUserContext,
  tenantId: string,
  input: { typeCode: string; targetId: string },
) {
  const type = await requireEditableType(tenantId, input.typeCode)
  const scope = lookupScopeFor(type.sourceKind, type.sourceRef)
  const cleared = await stateRepo.clearState(tenantId, scope, input.targetId)

  await lookupAudit(
    context,
    tenantId,
    'lookup.override',
    AUDIT_ENTITY_STATE,
    input.targetId,
    { typeCode: type.code, action: 'reset', cleared },
  )

  return { cleared }
}

export async function reorderLookupValues(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    typeCode: string
    entries: ReadonlyArray<{ id: string; isSystem: boolean; sortOrder: number }>
  },
) {
  const type = await requireEditableType(tenantId, input.typeCode)
  const scope = lookupScopeFor(type.sourceKind, type.sourceRef)

  // Tenant rows carry their order on the row itself; system rows carry it in
  // the override table. One drag can touch both, so it splits here.
  const tenantEntries = input.entries.filter((entry) => !entry.isSystem)
  const systemEntries = input.entries.filter((entry) => entry.isSystem)

  await prisma.$transaction(async (tx) => {
    if (tenantEntries.length > 0) {
      await valueRepo.reorderValues(tenantId, tenantEntries, context.profileId, tx)
    }
    if (systemEntries.length > 0) {
      await stateRepo.reorderStates(
        tenantId,
        scope,
        systemEntries.map((entry) => ({ targetId: entry.id, sortOrder: entry.sortOrder })),
        context.profileId,
        tx,
      )
    }
  })

  await lookupAudit(context, tenantId, 'lookup.manage', AUDIT_ENTITY_TYPE, type.id, {
    typeCode: type.code,
    reordered: input.entries.length,
  })

  return { reordered: input.entries.length }
}

// --- CSV import --------------------------------------------------------------

export interface LookupImportPreview {
  rows: number
  created: number
  updated: number
  skipped: number
  issues: Array<ImportIssue>
  committed: boolean
}

export async function importLookupValues(
  context: CurrentUserContext,
  tenantId: string,
  input: { typeCode: string; csv: string; dryRun?: boolean },
): Promise<LookupImportPreview> {
  const type = await requireEditableType(tenantId, input.typeCode)
  assertTenantValuesAllowed(type)

  const parsed = parseLookupValueCsv(input.csv)
  const existing = await valueRepo.listValuesForType(
    tenantId,
    type.id,
    { includeInactive: true },
  )
  const tenantByCode = new Map(
    existing.filter((row) => row.tenantId !== null).map((row) => [row.code, row]),
  )

  const toCreate = parsed.rows.filter((row) => !tenantByCode.has(row.code))
  const toUpdate = parsed.rows.filter((row) => tenantByCode.has(row.code))

  const preview: LookupImportPreview = {
    rows: parsed.rows.length,
    created: toCreate.length,
    updated: toUpdate.length,
    skipped: parsed.skipped,
    issues: parsed.issues,
    committed: false,
  }

  // A dry run always returns before writing, and any blocking issue aborts the
  // whole file — a half-imported code list is worse than none.
  if (input.dryRun || parsed.issues.length > 0 || parsed.rows.length === 0) {
    return preview
  }

  await prisma.$transaction(async (tx) => {
    for (const row of toCreate) {
      await valueRepo.createValue(
        tenantId,
        {
          typeId: type.id,
          code: row.code,
          label: row.label,
          labelAr: row.labelAr,
          description: row.description,
          color: row.color,
          sortOrder: row.sortOrder ?? 0,
          isDefault: row.isDefault,
          isActive: row.isActive,
        },
        context.profileId,
        tx,
      )
    }

    for (const row of toUpdate) {
      const current = tenantByCode.get(row.code)
      if (!current) continue
      await valueRepo.updateValue(
        tenantId,
        current.id,
        {
          label: row.label,
          labelAr: row.labelAr,
          description: row.description,
          color: row.color,
          sortOrder: row.sortOrder ?? current.sortOrder,
          isActive: row.isActive,
        },
        context.profileId,
        tx,
      )
    }
  })

  await lookupAudit(context, tenantId, 'lookup.import', AUDIT_ENTITY_TYPE, type.id, {
    typeCode: type.code,
    created: toCreate.length,
    updated: toUpdate.length,
  })

  return { ...preview, committed: true }
}

