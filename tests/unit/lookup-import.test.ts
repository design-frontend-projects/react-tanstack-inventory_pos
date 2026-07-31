import { describe, expect, it } from 'vitest'
import {
  parseGeoCsv,
  parseLookupValueCsv,
} from '#/server/lookups/lookup-import'

// The importer is the only path that lets untrusted bulk data into the
// reference catalog, so every rejection is a named case.

describe('parseGeoCsv', () => {
  const header =
    'country_code,state_code,state_name,state_name_ar,state_type,city_code,city_name,city_name_ar,area_code,area_name,area_name_ar,postal_code,latitude,longitude'

  it('parses a full state → city → area row', () => {
    const result = parseGeoCsv(
      `${header}\nJO,JO-AM,Amman,عمان,governorate,amman,Amman,عمان,abdoun,Abdoun,عبدون,11183,31.95,35.93`,
    )

    expect(result.issues).toEqual([])
    expect(result.rows).toHaveLength(1)
    expect(result.rows[0]).toMatchObject({
      countryCode: 'JO',
      stateCode: 'JO-AM',
      stateName: 'Amman',
      cityName: 'Amman',
      areaName: 'Abdoun',
      postalCode: '11183',
      latitude: 31.95,
      longitude: 35.93,
    })
  })

  it('derives missing codes from the names', () => {
    const result = parseGeoCsv(
      `${header}\nJO,,Irbid Governorate,,,,,Ar Ramtha,,,,,,`,
    )

    expect(result.rows[0].stateCode).toBe('irbid-governorate')
  })

  it('uppercases the country code and rejects a bad one', () => {
    expect(parseGeoCsv(`${header}\njo,,Amman,,,,,,,,,,,`).rows[0].countryCode).toBe('JO')

    const bad = parseGeoCsv(`${header}\nJOR,,Amman,,,,,,,,,,,`)
    expect(bad.rows).toHaveLength(0)
    expect(bad.skipped).toBe(1)
    expect(bad.issues[0].column).toBe('country_code')
  })

  it('rejects a row that names nothing', () => {
    const result = parseGeoCsv(`${header}\nJO,,,,,,,,,,,,,`)

    expect(result.rows).toHaveLength(0)
    expect(result.issues[0].message).toMatch(/at least one/)
  })

  it('rejects an area with no city on the same row', () => {
    // An orphan area has nothing to attach to.
    const result = parseGeoCsv(
      `${header}\nJO,JO-AM,Amman,,,,,,abdoun,Abdoun,,,,`,
    )

    expect(result.rows).toHaveLength(0)
    expect(result.issues[0].column).toBe('city_name')
  })

  it('rejects a non-numeric coordinate', () => {
    const result = parseGeoCsv(
      `${header}\nJO,,Amman,,,,,,,,,,north,`,
    )

    expect(result.issues[0].column).toBe('latitude')
  })

  it('reports the missing required column rather than parsing garbage', () => {
    const result = parseGeoCsv('state_name,city_name\nAmman,Amman')

    expect(result.rows).toHaveLength(0)
    expect(result.issues[0].column).toBe('country_code')
  })

  it('reports an empty file', () => {
    expect(parseGeoCsv('').issues[0].message).toMatch(/empty/i)
  })

  it('numbers rows the way a spreadsheet does', () => {
    const result = parseGeoCsv(
      `${header}\nJO,,Amman,,,,,,,,,,,\nXXX,,Bad,,,,,,,,,,,`,
    )

    // Header is row 1, so the bad row is row 3.
    expect(result.issues[0].row).toBe(3)
  })
})

describe('parseLookupValueCsv', () => {
  it('parses codes, labels and flags', () => {
    const result = parseLookupValueCsv(
      'code,label,label_ar,sort_order,is_default,is_active\ncash,Cash,نقدي,1,yes,true',
    )

    expect(result.issues).toEqual([])
    expect(result.rows[0]).toMatchObject({
      code: 'cash',
      label: 'Cash',
      labelAr: 'نقدي',
      sortOrder: 1,
      isDefault: true,
      isActive: true,
    })
  })

  it('defaults is_active to true and is_default to false', () => {
    const result = parseLookupValueCsv('code,label\ncash,Cash')

    expect(result.rows[0].isActive).toBe(true)
    expect(result.rows[0].isDefault).toBe(false)
  })

  it('rejects an unusable code', () => {
    const result = parseLookupValueCsv('code,label\nbad code!,Bad')

    expect(result.rows).toHaveLength(0)
    expect(result.issues[0].column).toBe('code')
  })

  it('rejects a blank label', () => {
    const result = parseLookupValueCsv('code,label\ncash,')

    expect(result.issues[0].column).toBe('label')
  })

  it('catches a duplicate code inside the file', () => {
    // Cheaper and clearer than letting the DB unique index reject it.
    const result = parseLookupValueCsv('code,label\ncash,Cash\nCASH,Cash again')

    expect(result.rows).toHaveLength(1)
    expect(result.issues[0].message).toMatch(/Duplicate/)
  })

  it('flags a parent_code that is defined nowhere', () => {
    const result = parseLookupValueCsv('code,label,parent_code\npizza,Pizza,food')

    expect(result.issues[0].column).toBe('parent_code')
  })

  it('accepts a parent_code defined in the same file', () => {
    const result = parseLookupValueCsv(
      'code,label,parent_code\nfood,Food,\npizza,Pizza,food',
    )

    expect(result.issues).toEqual([])
    expect(result.rows).toHaveLength(2)
  })

  it('reports missing required columns once, without parsing rows', () => {
    const result = parseLookupValueCsv('label\nCash')

    expect(result.rows).toHaveLength(0)
    expect(result.issues.map((issue) => issue.column)).toEqual(['code'])
  })
})
