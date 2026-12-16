// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// the state of discovery-atlas/frontend/src/models/search-results.model.ts,
// develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

import { INITIAL_RANGE, MAX_YEAR } from '../constants'
import { parseNumberArray, parseNumberRange, persistedRef } from './persisted'

/** Lower bound of the temporal coverage slider, and the range it resets to. */
export const DATA_COVERAGE_MIN = 1900
export const DATA_COVERAGE_RANGE: [number, number] = [DATA_COVERAGE_MIN, MAX_YEAR]

const publicationYear = persistedRef<[number, number]>(
  'publicationYear',
  [...INITIAL_RANGE],
  parseNumberRange,
)
const dataCoverage = persistedRef<[number, number]>(
  'dataCoverage',
  [...INITIAL_RANGE],
  parseNumberRange,
)
const creationDate = persistedRef<[number, number]>(
  'creationDate',
  [...INITIAL_RANGE],
  parseNumberRange,
)
/** Indexes of the open sidebar panels. */
const panels = persistedRef<number[]>('panels', [], parseNumberArray)

/** Filter ranges and open panels, remembered between visits. */
export function useSearchFilters() {
  return { publicationYear, dataCoverage, creationDate, panels }
}
