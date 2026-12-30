import { describe, expect, it } from 'vitest'
import { getBoxLimits, parseSpatialCoverage, type IGeoBox } from '../src/spatial-coverage'

describe('parseSpatialCoverage', () => {
  it('reads a point', () => {
    expect(
      parseSpatialCoverage({ '@type': 'GeoCoordinates', latitude: 46.85, longitude: -121.76 }),
    ).toEqual({ kind: 'point', latitude: 46.85, longitude: -121.76 })
  })

  it('reads a point whose coordinates are text', () => {
    expect(
      parseSpatialCoverage({ '@type': 'GeoCoordinates', latitude: '46.85', longitude: '-121.76' }),
    ).toEqual({ kind: 'point', latitude: 46.85, longitude: -121.76 })
  })

  it('reads a box as its two corners, south west first and north east second', () => {
    expect(parseSpatialCoverage({ '@type': 'GeoShape', box: '35.0 -114.5 43.0 -105.5' })).toEqual({
      kind: 'box',
      corners: [
        [35, -114.5],
        [43, -105.5],
      ],
    })
  })

  it('accepts extra spaces around the box numbers', () => {
    expect(parseSpatialCoverage({ '@type': 'GeoShape', box: '  1  2   3 4 ' })).toEqual({
      kind: 'box',
      corners: [
        [1, 2],
        [3, 4],
      ],
    })
  })

  it('reads the type from `type` as well as `@type`', () => {
    expect(parseSpatialCoverage({ type: 'GeoCoordinates', latitude: 1, longitude: 2 })).toEqual({
      kind: 'point',
      latitude: 1,
      longitude: 2,
    })
  })

  it('returns null when there is nothing that can be drawn', () => {
    expect(parseSpatialCoverage(null)).toBeNull()
    expect(parseSpatialCoverage({})).toBeNull()
    expect(parseSpatialCoverage({ '@type': 'Other' })).toBeNull()
    expect(parseSpatialCoverage({ '@type': 'GeoShape', box: '1 2 3' })).toBeNull()
    expect(parseSpatialCoverage({ '@type': 'GeoShape', box: '1 2 3 north' })).toBeNull()
    expect(parseSpatialCoverage({ '@type': 'GeoShape' })).toBeNull()
    expect(
      parseSpatialCoverage({ '@type': 'GeoCoordinates', latitude: 'x', longitude: 2 }),
    ).toBeNull()
  })
})

describe('getBoxLimits', () => {
  it('names the limits of a resource box, written north east south west', () => {
    const shape = parseSpatialCoverage({ '@type': 'GeoShape', box: '41.87 -111.76 40.27 -114.23' })
    expect(shape?.kind).toBe('box')
    expect(getBoxLimits(shape as IGeoBox)).toEqual({
      north: 41.87,
      east: -111.76,
      south: 40.27,
      west: -114.23,
    })
  })
})
