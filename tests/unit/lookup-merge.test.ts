import { describe, expect, it } from 'vitest'
import {
  findDefaultCode,
  indexByCode,
  mergeLookupValues,
} from '#/features/lookups/lookup-merge'
import type {
  RawLookupValue,
  RawTenantValueState,
} from '#/features/lookups/lookup-types'

// The nine resolution rules that turn system rows + tenant rows + tenant
// overrides into one ordered option list. Each rule is a named case here.

function systemRow(overrides: Partial<RawLookupValue> = {}): RawLookupValue {
  return {
    id: 'sys-1',
    tenantId: null,
    code: 'cash',
    label: 'Cash',
    labelAr: 'نقدي',
    sortOrder: 0,
    isActive: true,
    ...overrides,
  }
}

function tenantRow(overrides: Partial<RawLookupValue> = {}): RawLookupValue {
  return {
    id: 'ten-1',
    tenantId: 'tenant-a',
    code: 'crypto',
    label: 'Crypto',
    labelAr: null,
    sortOrder: 5,
    isActive: true,
    ...overrides,
  }
}

function state(overrides: Partial<RawTenantValueState> = {}): RawTenantValueState {
  return { targetId: 'sys-1', ...overrides }
}

const EN = { locale: 'en' } as const
const AR = { locale: 'ar' } as const

describe('mergeLookupValues — partitioning', () => {
  it('returns system and tenant rows together', () => {
    const result = mergeLookupValues([systemRow(), tenantRow()], [], EN)

    expect(result.map((option) => option.code)).toEqual(['cash', 'crypto'])
    expect(result[0].isSystem).toBe(true)
    expect(result[1].isSystem).toBe(false)
  })

  it('drops soft-deleted rows defensively even though the repo filters them', () => {
    const result = mergeLookupValues(
      [systemRow(), tenantRow({ deletedAt: new Date() })],
      [],
      EN,
    )

    expect(result.map((option) => option.code)).toEqual(['cash'])
  })
})

describe('mergeLookupValues — shadowing (rule 2)', () => {
  it('replaces a system row with the tenant row that shares its code', () => {
    const result = mergeLookupValues(
      [systemRow(), tenantRow({ id: 'ten-cash', code: 'cash', label: 'Cash on hand' })],
      [],
      EN,
    )

    expect(result).toHaveLength(1)
    expect(result[0].id).toBe('ten-cash')
    expect(result[0].label).toBe('Cash on hand')
    expect(result[0].isSystem).toBe(false)
  })

  it('ignores an override that targets a shadowed system row', () => {
    // Otherwise the tenant row and the override would both claim to be the
    // source of truth for the same code.
    const result = mergeLookupValues(
      [systemRow(), tenantRow({ id: 'ten-cash', code: 'cash', label: 'Cash on hand' })],
      [state({ targetId: 'sys-1', labelOverride: 'Ignored', isHidden: true })],
      EN,
    )

    expect(result).toHaveLength(1)
    expect(result[0].label).toBe('Cash on hand')
    expect(result[0].isHidden).toBe(false)
  })
})

describe('mergeLookupValues — overrides (rule 3)', () => {
  it('applies label, colour and order overrides and flags the row as customised', () => {
    const result = mergeLookupValues(
      [systemRow()],
      [state({ labelOverride: 'Cash payment', colorOverride: '#e60023', sortOrderOverride: 9 })],
      EN,
    )

    expect(result[0].label).toBe('Cash payment')
    expect(result[0].color).toBe('#e60023')
    expect(result[0].sortOrder).toBe(9)
    expect(result[0].isOverridden).toBe(true)
  })

  it('does not flag a row as customised when the override only hides it', () => {
    const result = mergeLookupValues(
      [systemRow()],
      [state({ isHidden: true })],
      { ...EN, includeHidden: true },
    )

    expect(result[0].isHidden).toBe(true)
    expect(result[0].isOverridden).toBe(false)
  })

  it('hides a value from pickers but keeps it for admin screens', () => {
    const states = [state({ isHidden: true })]

    expect(mergeLookupValues([systemRow()], states, EN)).toHaveLength(0)
    expect(
      mergeLookupValues([systemRow()], states, { ...EN, includeHidden: true }),
    ).toHaveLength(1)
  })
})

describe('mergeLookupValues — active filter (rule 5)', () => {
  it('drops inactive rows unless includeInactive is set', () => {
    const rows = [systemRow({ isActive: false })]

    expect(mergeLookupValues(rows, [], EN)).toHaveLength(0)
    expect(mergeLookupValues(rows, [], { ...EN, includeInactive: true })).toHaveLength(1)
  })
})

describe('mergeLookupValues — locale (rule 6)', () => {
  it('uses the Arabic label in the ar locale', () => {
    expect(mergeLookupValues([systemRow()], [], AR)[0].label).toBe('نقدي')
  })

  it('prefers the Arabic override over the Arabic base label', () => {
    const result = mergeLookupValues(
      [systemRow()],
      [state({ labelArOverride: 'كاش' })],
      AR,
    )

    expect(result[0].label).toBe('كاش')
  })

  it('falls back through English rather than rendering an empty option', () => {
    // A blank <option> is worse than an untranslated one.
    const result = mergeLookupValues([tenantRow({ labelAr: null })], [], AR)

    expect(result[0].label).toBe('Crypto')
  })
})

describe('mergeLookupValues — sort (rule 7)', () => {
  it('orders favourites first, then sortOrder, then label', () => {
    const result = mergeLookupValues(
      [
        systemRow({ id: 'a', code: 'card', label: 'Card', sortOrder: 1 }),
        systemRow({ id: 'b', code: 'cash', label: 'Cash', sortOrder: 2 }),
        systemRow({ id: 'c', code: 'wallet', label: 'Wallet', sortOrder: 3 }),
      ],
      [state({ targetId: 'c', isFavorite: true })],
      EN,
    )

    expect(result.map((option) => option.code)).toEqual(['wallet', 'card', 'cash'])
  })

  it('breaks ties on code so SSR and hydration cannot disagree', () => {
    const result = mergeLookupValues(
      [
        systemRow({ id: 'z', code: 'zeta', label: 'Same', sortOrder: 0 }),
        systemRow({ id: 'a', code: 'alpha', label: 'Same', sortOrder: 0 }),
      ],
      [],
      EN,
    )

    expect(result.map((option) => option.code)).toEqual(['alpha', 'zeta'])
  })
})

describe('mergeLookupValues — default (rule 8)', () => {
  it('lets a tenant default win over a system default', () => {
    const result = mergeLookupValues(
      [
        systemRow({ isDefault: true }),
        tenantRow({ isDefault: true }),
      ],
      [],
      EN,
    )

    expect(result.filter((option) => option.isDefault)).toHaveLength(1)
    expect(findDefaultCode(result)).toBe('crypto')
  })

  it('returns null when nothing is marked default', () => {
    expect(findDefaultCode(mergeLookupValues([systemRow()], [], EN))).toBeNull()
  })
})

describe('mergeLookupValues — hierarchy', () => {
  it('resolves parentCode from parentId', () => {
    const result = mergeLookupValues(
      [
        systemRow({ id: 'parent', code: 'food', label: 'Food' }),
        systemRow({ id: 'child', code: 'pizza', label: 'Pizza', parentId: 'parent' }),
      ],
      [],
      EN,
    )

    expect(result.find((option) => option.code === 'pizza')?.parentCode).toBe('food')
  })

  it('hides a child transitively when its parent is hidden', () => {
    // Otherwise the picker offers an option with no reachable ancestor.
    const result = mergeLookupValues(
      [
        systemRow({ id: 'parent', code: 'food', label: 'Food' }),
        systemRow({ id: 'child', code: 'pizza', label: 'Pizza', parentId: 'parent' }),
      ],
      [state({ targetId: 'parent', isHidden: true })],
      EN,
    )

    expect(result).toHaveLength(0)
  })
})

describe('mergeLookupValues — purity (rule 9)', () => {
  it('never mutates its inputs', () => {
    const rows = [systemRow()]
    const states = [state({ labelOverride: 'Changed' })]
    const rowsSnapshot = structuredClone(rows)
    const statesSnapshot = structuredClone(states)

    mergeLookupValues(rows, states, EN)

    expect(rows).toEqual(rowsSnapshot)
    expect(states).toEqual(statesSnapshot)
  })
})

describe('indexByCode', () => {
  it('keys the merged options by code', () => {
    const index = indexByCode(mergeLookupValues([systemRow(), tenantRow()], [], EN))

    expect([...index.keys()].sort()).toEqual(['cash', 'crypto'])
    expect(index.get('cash')?.label).toBe('Cash')
  })
})
