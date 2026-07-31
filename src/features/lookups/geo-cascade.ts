// Pure cascade rules for the country → state → city → area picker.
//
// Extracted from the React hook so the "changing the country must clear the
// city" logic is unit-testable without rendering anything. `useGeoCascade`
// is a thin wrapper over these functions.

import { EMPTY_GEO_SELECTION } from '#/features/lookups/lookup-types'
import type { GeoLevel, GeoSelection } from '#/features/lookups/lookup-types'

export const GEO_LEVELS: ReadonlyArray<GeoLevel> = ['country', 'state', 'city', 'area']

// Setting a level always clears every level below it — a city from the previous
// country is never a valid child of the new one.
export function resetGeoSelection(
  current: GeoSelection,
  level: GeoLevel,
  value: string | null,
): GeoSelection {
  switch (level) {
    case 'country':
      return value === current.countryCode
        ? current
        : { ...EMPTY_GEO_SELECTION, countryCode: value }
    case 'state':
      return value === current.stateId
        ? current
        : { ...current, stateId: value, cityId: null, areaId: null }
    case 'city':
      return value === current.cityId
        ? current
        : { ...current, cityId: value, areaId: null }
    case 'area':
      return value === current.areaId ? current : { ...current, areaId: value }
  }
}

// Which child queries are worth firing. A level is enabled only once its parent
// is chosen, which is what keeps the picker from loading every city on mount.
export function geoQueryEnabled(selection: GeoSelection): Record<GeoLevel, boolean> {
  return {
    country: true,
    state: Boolean(selection.countryCode),
    // A country may have no subdivisions at all, so cities hang off the country
    // when no state is selected rather than being blocked by one.
    city: Boolean(selection.countryCode),
    area: Boolean(selection.cityId),
  }
}

export function isGeoSelectionComplete(
  selection: GeoSelection,
  deepest: GeoLevel = 'city',
): boolean {
  const index = GEO_LEVELS.indexOf(deepest)
  const filled: Record<GeoLevel, boolean> = {
    country: Boolean(selection.countryCode),
    state: Boolean(selection.stateId),
    city: Boolean(selection.cityId),
    area: Boolean(selection.areaId),
  }

  return GEO_LEVELS.slice(0, index + 1).every((level) => filled[level])
}

// Drops selections that are no longer present in the freshly-loaded options —
// e.g. a tenant hid the city that an old record still points at.
export function pruneGeoSelection(
  selection: GeoSelection,
  available: {
    countryCodes: ReadonlyArray<string>
    stateIds: ReadonlyArray<string>
    cityIds: ReadonlyArray<string>
    areaIds: ReadonlyArray<string>
  },
): GeoSelection {
  if (selection.countryCode && !available.countryCodes.includes(selection.countryCode)) {
    return EMPTY_GEO_SELECTION
  }
  if (selection.stateId && !available.stateIds.includes(selection.stateId)) {
    return { ...selection, stateId: null, cityId: null, areaId: null }
  }
  if (selection.cityId && !available.cityIds.includes(selection.cityId)) {
    return { ...selection, cityId: null, areaId: null }
  }
  if (selection.areaId && !available.areaIds.includes(selection.areaId)) {
    return { ...selection, areaId: null }
  }

  return selection
}
