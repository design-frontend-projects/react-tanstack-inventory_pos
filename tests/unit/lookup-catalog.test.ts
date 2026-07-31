import { describe, expect, it } from 'vitest'
import {
  ALIAS_LOOKUP_TYPE_CODES,
  LOOKUP_MODULE_KEYS,
  LOOKUP_TYPE_CODES,
  LOOKUP_TYPE_DEFINITIONS,
  OPEN_LOOKUP_TYPE_CODES,
  getLookupTypeDefinition,
  isLookupTypeCode,
} from '#/features/lookups/lookup-catalog'
import {
  ENUM_LABEL_MIRRORS,
  ENUM_LOOKUP_TYPE_CODES,
  humanizeCode,
} from '#/features/lookups/lookup-enum-mirrors'
import { LOOKUP_VALUE_DEFINITIONS } from '#/features/lookups/lookup-values'

// Catalog invariants. These are what stop a lookup type from claiming a value
// the database would reject, or a seeded value from pointing at a type that
// does not exist.

const TYPE_CODE_PATTERN = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/

describe('LOOKUP_TYPE_DEFINITIONS', () => {
  it('uses unique, well-formed "module.name" codes', () => {
    const codes = LOOKUP_TYPE_DEFINITIONS.map((definition) => definition.code)

    expect(new Set(codes).size).toBe(codes.length)
    for (const code of codes) {
      expect(code, code).toMatch(TYPE_CODE_PATTERN)
    }
  })

  it('declares a known module key for every type', () => {
    for (const definition of LOOKUP_TYPE_DEFINITIONS) {
      expect(LOOKUP_MODULE_KEYS, definition.code).toContain(definition.moduleKey)
    }
  })

  it('keeps the code tuple in sync with the definitions', () => {
    // The tuple is what produces the LookupTypeCode union; a definition missing
    // from it would be unusable in <LookupSelect typeCode="...">.
    expect([...LOOKUP_TYPE_CODES].sort()).toEqual(
      LOOKUP_TYPE_DEFINITIONS.map((definition) => definition.code).sort(),
    )
    expect(LOOKUP_TYPE_CODES.length).toBe(
      ENUM_LOOKUP_TYPE_CODES.length +
        OPEN_LOOKUP_TYPE_CODES.length +
        ALIAS_LOOKUP_TYPE_CODES.length,
    )
  })
})

describe('source kinds', () => {
  it('gives every LOCKED type a non-empty enum mirror', () => {
    const locked = LOOKUP_TYPE_DEFINITIONS.filter(
      (definition) => definition.sourceKind === 'enum',
    )

    expect(locked.length).toBeGreaterThan(0)
    for (const definition of locked) {
      expect(definition.sourceRef, definition.code).toBeTruthy()
      const mirror = ENUM_LABEL_MIRRORS[definition.sourceRef as string]
      expect(Object.keys(mirror).length, definition.code).toBeGreaterThan(0)
    }
  })

  it('gives every ALIAS type a source reference and no tenant values', () => {
    const aliased = LOOKUP_TYPE_DEFINITIONS.filter(
      (definition) => definition.sourceKind === 'table' || definition.sourceKind === 'geo',
    )

    for (const definition of aliased) {
      expect(definition.sourceRef, definition.code).toBeTruthy()
      // Values are owned by the module that already manages that table.
      expect(definition.allowTenantValues, definition.code).toBe(false)
    }
  })

  it('leaves OPEN types without a source reference and extensible', () => {
    const open = LOOKUP_TYPE_DEFINITIONS.filter(
      (definition) => definition.sourceKind === 'generic',
    )

    for (const definition of open) {
      expect(definition.sourceRef, definition.code).toBeNull()
      expect(definition.allowTenantValues, definition.code).toBe(true)
      expect(definition.isLocked, definition.code).toBe(false)
    }
  })

  it('marks locked and aliased types as not tenant-extensible', () => {
    for (const definition of LOOKUP_TYPE_DEFINITIONS) {
      if (definition.sourceKind === 'generic') continue
      expect(definition.isLocked, definition.code).toBe(true)
    }
  })
})

describe('LOOKUP_VALUE_DEFINITIONS', () => {
  it('only seeds values for types that exist', () => {
    const codes = new Set(LOOKUP_TYPE_CODES)

    for (const value of LOOKUP_VALUE_DEFINITIONS) {
      expect(codes.has(value.typeCode), value.typeCode).toBe(true)
    }
  })

  it('only seeds values for OPEN types', () => {
    // LOCKED types get their rows from the enum mirror; ALIAS types get none.
    for (const value of LOOKUP_VALUE_DEFINITIONS) {
      const definition = getLookupTypeDefinition(value.typeCode)
      expect(definition?.sourceKind, value.typeCode).toBe('generic')
    }
  })

  it('keeps value codes unique within a type', () => {
    const seen = new Map<string, Set<string>>()

    for (const value of LOOKUP_VALUE_DEFINITIONS) {
      const codes = seen.get(value.typeCode) ?? new Set<string>()
      expect(codes.has(value.code), `${value.typeCode}.${value.code}`).toBe(false)
      codes.add(value.code)
      seen.set(value.typeCode, codes)
    }
  })

  it('declares at most one default per type', () => {
    const defaults = new Map<string, number>()

    for (const value of LOOKUP_VALUE_DEFINITIONS) {
      if (!value.isDefault) continue
      defaults.set(value.typeCode, (defaults.get(value.typeCode) ?? 0) + 1)
    }

    for (const [typeCode, count] of defaults) {
      expect(count, typeCode).toBe(1)
    }
  })
})

describe('helpers', () => {
  it('resolves a definition by code', () => {
    expect(getLookupTypeDefinition('sales.channel')?.moduleKey).toBe('sales')
    expect(getLookupTypeDefinition('nope.missing')).toBeUndefined()
  })

  it('narrows known codes', () => {
    expect(isLookupTypeCode('sales.channel')).toBe(true)
    expect(isLookupTypeCode('nope.missing')).toBe(false)
  })

  it('humanizes an unlabelled enum member the same way the generator does', () => {
    expect(humanizeCode('PARTIALLY_RECEIVED')).toBe('Partially Received')
    expect(humanizeCode('cash')).toBe('Cash')
  })
})
