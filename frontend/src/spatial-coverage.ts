import type { ISpatialGeo } from './types'

export interface IGeoPoint {
  kind: 'point'
  latitude: number
  longitude: number
}

/** A box given by two opposite corners, each a latitude and a longitude. */
export interface IGeoBox {
  kind: 'box'
  corners: [[number, number], [number, number]]
}

export type SpatialShape = IGeoPoint | IGeoBox

/**
 * The shape to draw for the spatial coverage of a result, or null when there is none that can be
 * drawn. A point has a latitude and a longitude. A box is `south west north east`, the way the
 * HydroShare extraction writes it, so its two corners are the first and last pair of numbers.
 */
export function parseSpatialCoverage(feature: ISpatialGeo | null): SpatialShape | null {
  if (!feature) {
    return null
  }

  const type = feature['@type'] ?? feature.type
  if (type === 'GeoCoordinates') {
    const latitude = Number(feature.latitude)
    const longitude = Number(feature.longitude)
    return Number.isFinite(latitude) && Number.isFinite(longitude)
      ? { kind: 'point', latitude, longitude }
      : null
  }

  if (type === 'GeoShape' && typeof feature.box === 'string') {
    const numbers = feature.box.trim().split(/\s+/).map(Number)
    if (numbers.length === 4 && numbers.every(Number.isFinite)) {
      return {
        kind: 'box',
        corners: [
          [numbers[0], numbers[1]],
          [numbers[2], numbers[3]],
        ],
      }
    }
  }

  return null
}
