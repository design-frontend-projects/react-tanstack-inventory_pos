import { describe, expect, it } from 'vitest'
import {
  geoQueryEnabled,
  isGeoSelectionComplete,
  pruneGeoSelection,
  resetGeoSelection,
} from '#/features/lookups/geo-cascade'
import { EMPTY_GEO_SELECTION } from '#/features/lookups/lookup-types'
import type { GeoSelection } from '#/features/lookups/lookup-types'

const FULL: GeoSelection = {
  countryCode: 'EG',
  stateId: 'state-cairo',
  cityId: 'city-cairo',
  areaId: 'area-nasr',
}

describe('resetGeoSelection', () => {
  it('clears everything below the country', () => {
    // A city from the previous country is never a valid child of the new one.
    expect(resetGeoSelection(FULL, 'country', 'SA')).toEqual({
      countryCode: 'SA',
      stateId: null,
      cityId: null,
      areaId: null,
    })
  })

  it('clears city and area when the state changes', () => {
    expect(resetGeoSelection(FULL, 'state', 'state-giza')).toEqual({
      countryCode: 'EG',
      stateId: 'state-giza',
      cityId: null,
      areaId: null,
    })
  })

  it('clears the area when the city changes', () => {
    expect(resetGeoSelection(FULL, 'city', 'city-giza')).toEqual({
      countryCode: 'EG',
      stateId: 'state-cairo',
      cityId: 'city-giza',
      areaId: null,
    })
  })

  it('only sets the area at the deepest level', () => {
    expect(resetGeoSelection(FULL, 'area', 'area-maadi')).toEqual({
      ...FULL,
      areaId: 'area-maadi',
    })
  })

  it('returns the same object when the value is unchanged', () => {
    // Referential stability keeps a controlled picker from re-rendering on a
    // no-op selection.
    expect(resetGeoSelection(FULL, 'state', 'state-cairo')).toBe(FULL)
  })

  it('clears the whole selection when the country is cleared', () => {
    expect(resetGeoSelection(FULL, 'country', null)).toEqual(EMPTY_GEO_SELECTION)
  })
})

describe('geoQueryEnabled', () => {
  it('never blocks the country query', () => {
    expect(geoQueryEnabled(EMPTY_GEO_SELECTION).country).toBe(true)
  })

  it('blocks child queries until their parent is chosen', () => {
    const enabled = geoQueryEnabled(EMPTY_GEO_SELECTION)

    expect(enabled.state).toBe(false)
    expect(enabled.city).toBe(false)
    expect(enabled.area).toBe(false)
  })

  it('enables cities on the country alone, since not every country has states', () => {
    const enabled = geoQueryEnabled({ ...EMPTY_GEO_SELECTION, countryCode: 'AE' })

    expect(enabled.state).toBe(true)
    expect(enabled.city).toBe(true)
    expect(enabled.area).toBe(false)
  })

  it('enables areas once a city is chosen', () => {
    expect(geoQueryEnabled(FULL).area).toBe(true)
  })
})

describe('isGeoSelectionComplete', () => {
  it('defaults to requiring a city', () => {
    expect(isGeoSelectionComplete(FULL)).toBe(true)
    expect(isGeoSelectionComplete({ ...FULL, cityId: null })).toBe(false)
  })

  it('honours a shallower requirement', () => {
    expect(
      isGeoSelectionComplete({ ...EMPTY_GEO_SELECTION, countryCode: 'EG' }, 'country'),
    ).toBe(true)
  })

  it('requires the area when asked for', () => {
    expect(isGeoSelectionComplete({ ...FULL, areaId: null }, 'area')).toBe(false)
  })
})

describe('pruneGeoSelection', () => {
  const available = {
    countryCodes: ['EG'],
    stateIds: ['state-cairo'],
    cityIds: ['city-cairo'],
    areaIds: ['area-nasr'],
  }

  it('leaves a still-valid selection untouched', () => {
    expect(pruneGeoSelection(FULL, available)).toBe(FULL)
  })

  it('clears everything when the country disappears', () => {
    expect(pruneGeoSelection(FULL, { ...available, countryCodes: [] })).toEqual(
      EMPTY_GEO_SELECTION,
    )
  })

  it('clears from the missing level down', () => {
    // e.g. a tenant hid the city an old record still points at.
    expect(pruneGeoSelection(FULL, { ...available, cityIds: [] })).toEqual({
      countryCode: 'EG',
      stateId: 'state-cairo',
      cityId: null,
      areaId: null,
    })
  })

  it('clears only the area when just the area disappears', () => {
    expect(pruneGeoSelection(FULL, { ...available, areaIds: [] })).toEqual({
      ...FULL,
      areaId: null,
    })
  })
})
