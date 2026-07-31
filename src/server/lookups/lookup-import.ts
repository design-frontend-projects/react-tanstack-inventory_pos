// Pure CSV parsing + validation for bulk reference-data import.
//
// No Prisma, no I/O: it turns a CSV string into rows-to-write plus a list of
// human-readable problems, so the screen can show a dry-run preview before the
// service commits anything in a single transaction.

import { parseCsvTable } from '#/lib/csv/parse-csv'

export interface ImportIssue {
  // 1-based row number as the user sees it in a spreadsheet (header = row 1).
  row: number
  column: string | null
  message: string
}

export interface ImportResult<TRow> {
  rows: Array<TRow>
  issues: Array<ImportIssue>
  skipped: number
}

const CODE_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// `parseCsvTable` only sets the keys its header row declared, so an absent
// column reads as undefined at runtime even though the Record type says string.
function cell(record: Record<string, string>, key: string): string {
  return (record as Record<string, string | undefined>)[key] ?? ''
}

function optional(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

function toNumber(
  value: string | undefined,
): { ok: true; value: number | null } | { ok: false } {
  const raw = optional(value)
  if (raw === null) return { ok: true, value: null }
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? { ok: true, value: parsed } : { ok: false }
}

// --- geography ---------------------------------------------------------------

export interface GeoImportRow {
  countryCode: string
  stateCode: string | null
  stateName: string | null
  stateNameAr: string | null
  stateType: string | null
  cityCode: string | null
  cityName: string | null
  cityNameAr: string | null
  areaCode: string | null
  areaName: string | null
  areaNameAr: string | null
  postalCode: string | null
  latitude: number | null
  longitude: number | null
}

export const GEO_CSV_HEADERS: ReadonlyArray<string> = [
  'country_code',
  'state_code',
  'state_name',
  'state_name_ar',
  'state_type',
  'city_code',
  'city_name',
  'city_name_ar',
  'area_code',
  'area_name',
  'area_name_ar',
  'postal_code',
  'latitude',
  'longitude',
]

export function parseGeoCsv(text: string): ImportResult<GeoImportRow> {
  const table = parseCsvTable(text)
  const issues: Array<ImportIssue> = []
  const rows: Array<GeoImportRow> = []
  let skipped = 0

  if (table.headers.length === 0) {
    return { rows, issues: [{ row: 1, column: null, message: 'The file is empty.' }], skipped }
  }

  if (!table.headers.includes('country_code')) {
    issues.push({
      row: 1,
      column: 'country_code',
      message: `Missing required column "country_code". Expected headers: ${GEO_CSV_HEADERS.join(', ')}.`,
    })
    return { rows, issues, skipped }
  }

  table.records.forEach((record, index) => {
    const rowNumber = index + 2
    const countryCode = cell(record, 'country_code').trim().toUpperCase()

    if (countryCode.length !== 2) {
      issues.push({
        row: rowNumber,
        column: 'country_code',
        message: 'country_code must be a 2-letter ISO 3166-1 alpha-2 code.',
      })
      skipped += 1
      return
    }

    const stateName = optional(record.state_name)
    const cityName = optional(record.city_name)
    const areaName = optional(record.area_name)

    if (!stateName && !cityName && !areaName) {
      issues.push({
        row: rowNumber,
        column: null,
        message: 'Provide at least one of state_name, city_name, or area_name.',
      })
      skipped += 1
      return
    }

    // An area needs a city, and a city named without a state is allowed (not
    // every country has subdivisions) — but an area with no city is not.
    if (areaName && !cityName) {
      issues.push({
        row: rowNumber,
        column: 'city_name',
        message: 'area_name requires a city_name on the same row.',
      })
      skipped += 1
      return
    }

    const latitude = toNumber(record.latitude)
    const longitude = toNumber(record.longitude)

    if (!latitude.ok) {
      issues.push({ row: rowNumber, column: 'latitude', message: 'latitude must be a number.' })
      skipped += 1
      return
    }
    if (!longitude.ok) {
      issues.push({ row: rowNumber, column: 'longitude', message: 'longitude must be a number.' })
      skipped += 1
      return
    }

    rows.push({
      countryCode,
      stateCode: optional(record.state_code) ?? (stateName ? slugify(stateName) : null),
      stateName,
      stateNameAr: optional(record.state_name_ar),
      stateType: optional(record.state_type),
      cityCode: optional(record.city_code) ?? (cityName ? slugify(cityName) : null),
      cityName,
      cityNameAr: optional(record.city_name_ar),
      areaCode: optional(record.area_code) ?? (areaName ? slugify(areaName) : null),
      areaName,
      areaNameAr: optional(record.area_name_ar),
      postalCode: optional(record.postal_code),
      latitude: latitude.value,
      longitude: longitude.value,
    })
  })

  return { rows, issues, skipped }
}

// --- lookup values -----------------------------------------------------------

export interface LookupValueImportRow {
  code: string
  label: string
  labelAr: string | null
  description: string | null
  color: string | null
  parentCode: string | null
  sortOrder: number | null
  isDefault: boolean
  isActive: boolean
}

export const LOOKUP_VALUE_CSV_HEADERS: ReadonlyArray<string> = [
  'code',
  'label',
  'label_ar',
  'description',
  'color',
  'parent_code',
  'sort_order',
  'is_default',
  'is_active',
]

function toBoolean(value: string | undefined, fallback: boolean): boolean {
  const raw = optional(value)
  if (raw === null) return fallback
  return ['1', 'true', 'yes', 'y'].includes(raw.toLowerCase())
}

export function parseLookupValueCsv(text: string): ImportResult<LookupValueImportRow> {
  const table = parseCsvTable(text)
  const issues: Array<ImportIssue> = []
  const rows: Array<LookupValueImportRow> = []
  const seen = new Set<string>()
  let skipped = 0

  if (table.headers.length === 0) {
    return { rows, issues: [{ row: 1, column: null, message: 'The file is empty.' }], skipped }
  }

  for (const required of ['code', 'label']) {
    if (!table.headers.includes(required)) {
      issues.push({
        row: 1,
        column: required,
        message: `Missing required column "${required}". Expected headers: ${LOOKUP_VALUE_CSV_HEADERS.join(', ')}.`,
      })
    }
  }

  if (issues.length > 0) return { rows, issues, skipped }

  table.records.forEach((record, index) => {
    const rowNumber = index + 2
    const code = cell(record, 'code').trim()
    const label = cell(record, 'label').trim()

    if (code === '' || !CODE_PATTERN.test(code)) {
      issues.push({
        row: rowNumber,
        column: 'code',
        message: 'code must be letters, digits, dot, dash or underscore.',
      })
      skipped += 1
      return
    }

    if (label === '') {
      issues.push({ row: rowNumber, column: 'label', message: 'label is required.' })
      skipped += 1
      return
    }

    // Deduplicate inside the file itself, before the DB unique index has to.
    const key = code.toLowerCase()
    if (seen.has(key)) {
      issues.push({ row: rowNumber, column: 'code', message: `Duplicate code "${code}" in this file.` })
      skipped += 1
      return
    }
    seen.add(key)

    const sortOrder = toNumber(record.sort_order)
    if (!sortOrder.ok) {
      issues.push({ row: rowNumber, column: 'sort_order', message: 'sort_order must be a number.' })
      skipped += 1
      return
    }

    rows.push({
      code,
      label,
      labelAr: optional(record.label_ar),
      description: optional(record.description),
      color: optional(record.color),
      parentCode: optional(record.parent_code),
      sortOrder: sortOrder.value,
      isDefault: toBoolean(record.is_default, false),
      isActive: toBoolean(record.is_active, true),
    })
  })

  // A parent_code that names no row in this file (and no existing value) would
  // silently orphan the child, so flag it here rather than at insert time.
  const codes = new Set(rows.map((row) => row.code.toLowerCase()))
  rows.forEach((row, index) => {
    if (row.parentCode && !codes.has(row.parentCode.toLowerCase())) {
      issues.push({
        row: index + 2,
        column: 'parent_code',
        message: `parent_code "${row.parentCode}" is not defined in this file; it must already exist.`,
      })
    }
  })

  return { rows, issues, skipped }
}
