// The one place system values, tenant values, and tenant overrides become a
// single ordered option list. Pure and framework-free so it can be unit-tested
// without a database and re-used by admin screens for optimistic updates.
//
// Called from `src/server/lookups/lookup-resolver.ts`, which does the two repo
// reads and adapts enum members / aliased tables into `RawLookupValue` first —
// so LOCKED, ALIAS and OPEN types all resolve through this same function.

import type {
  LookupLocale,
  LookupOption,
  RawLookupValue,
  RawTenantValueState,
} from '#/features/lookups/lookup-types'

export interface MergeLookupOptions {
  locale: LookupLocale
  includeInactive?: boolean
  // Admin screens pass true so a hidden value is still listed (with a badge)
  // and can be un-hidden. Pickers never do.
  includeHidden?: boolean
}

interface Resolved {
  option: LookupOption
  parentId: string | null
}

function isDeleted(row: RawLookupValue): boolean {
  return row.deletedAt !== null && row.deletedAt !== undefined
}

function pickLabel(
  row: RawLookupValue,
  state: RawTenantValueState | undefined,
  locale: LookupLocale,
): string {
  if (locale === 'ar') {
    // Arabic falls back through English rather than rendering an empty option:
    // a blank <option> is worse than an untranslated one.
    return (
      state?.labelArOverride ??
      row.labelAr ??
      state?.labelOverride ??
      row.label
    )
  }

  return state?.labelOverride ?? row.label
}

export function mergeLookupValues(
  rows: ReadonlyArray<RawLookupValue>,
  states: ReadonlyArray<RawTenantValueState>,
  options: MergeLookupOptions,
): Array<LookupOption> {
  const { locale, includeInactive = false, includeHidden = false } = options

  const live = rows.filter((row) => !isDeleted(row))
  const systemRows = live.filter((row) => row.tenantId === null)
  const tenantRows = live.filter((row) => row.tenantId !== null)

  // Rule 2 — a tenant row with the same code replaces the system row outright.
  // Any override pointing at the shadowed row is ignored: the tenant row is
  // directly editable, so an override on top would be a second source of truth.
  const shadowedCodes = new Set(tenantRows.map((row) => row.code))
  const stateByTarget = new Map(states.map((state) => [state.targetId, state]))

  const resolved: Array<Resolved> = []

  for (const row of systemRows) {
    if (shadowedCodes.has(row.code)) continue

    const state = stateByTarget.get(row.id)
    const hidden = state?.isHidden === true
    if (hidden && !includeHidden) continue

    const active = row.isActive !== false
    if (!active && !includeInactive) continue

    const isOverridden = Boolean(
      state &&
        (state.labelOverride != null ||
          state.labelArOverride != null ||
          state.colorOverride != null ||
          state.sortOrderOverride != null ||
          state.metadataOverride != null),
    )

    resolved.push({
      parentId: row.parentId ?? null,
      option: {
        id: row.id,
        code: row.code,
        label: pickLabel(row, state, locale),
        labelAr: state?.labelArOverride ?? row.labelAr ?? null,
        description: row.description ?? null,
        color: state?.colorOverride ?? row.color ?? null,
        icon: row.icon ?? null,
        sortOrder: state?.sortOrderOverride ?? row.sortOrder ?? 0,
        isDefault: row.isDefault === true,
        isSystem: true,
        isOverridden,
        isHidden: hidden,
        isActive: active,
        isFavorite: state?.isFavorite === true,
        parentCode: null,
        metadata: state?.metadataOverride ?? row.metadata ?? null,
      },
    })
  }

  for (const row of tenantRows) {
    const active = row.isActive !== false
    if (!active && !includeInactive) continue

    resolved.push({
      parentId: row.parentId ?? null,
      option: {
        id: row.id,
        code: row.code,
        label: pickLabel(row, undefined, locale),
        labelAr: row.labelAr ?? null,
        description: row.description ?? null,
        color: row.color ?? null,
        icon: row.icon ?? null,
        sortOrder: row.sortOrder ?? 0,
        isDefault: row.isDefault === true,
        isSystem: false,
        isOverridden: false,
        isHidden: false,
        isActive: active,
        isFavorite: false,
        parentCode: null,
        metadata: row.metadata ?? null,
      },
    })
  }

  // Rule 7 — favourites first, then effective order, then label, then code.
  // The final `code` tiebreak is mandatory: without it SSR and client hydration
  // can disagree on equal-weight rows and React logs a mismatch.
  const collator = new Intl.Collator(locale)
  const sorted = [...resolved].sort((a, b) => {
    if (a.option.isFavorite !== b.option.isFavorite) {
      return a.option.isFavorite ? -1 : 1
    }
    if (a.option.sortOrder !== b.option.sortOrder) {
      return a.option.sortOrder - b.option.sortOrder
    }
    const byLabel = collator.compare(a.option.label, b.option.label)
    return byLabel !== 0 ? byLabel : a.option.code.localeCompare(b.option.code)
  })

  // Rule 8 — at most one default; a tenant default beats a system default.
  const defaultEntry =
    sorted.find((entry) => entry.option.isDefault && !entry.option.isSystem) ??
    sorted.find((entry) => entry.option.isDefault)

  const codeById = new Map(sorted.map((entry) => [entry.option.id, entry.option.code]))
  const visibleIds = new Set(
    sorted.filter((entry) => !entry.option.isHidden).map((entry) => entry.option.id),
  )

  const withParents = sorted.map((entry) => ({
    ...entry,
    option: {
      ...entry.option,
      isDefault: entry.option === defaultEntry?.option,
      parentCode: entry.parentId ? (codeById.get(entry.parentId) ?? null) : null,
    },
  }))

  // Hierarchical types: a child whose parent was hidden is hidden too,
  // otherwise the picker offers an option with no reachable ancestor.
  return withParents
    .filter(
      (entry) =>
        includeHidden || entry.parentId === null || visibleIds.has(entry.parentId),
    )
    .map((entry) => entry.option)
}

export function findDefaultCode(options: ReadonlyArray<LookupOption>): string | null {
  return options.find((option) => option.isDefault)?.code ?? null
}

export function indexByCode(
  options: ReadonlyArray<LookupOption>,
): Map<string, LookupOption> {
  return new Map(options.map((option) => [option.code, option]))
}
