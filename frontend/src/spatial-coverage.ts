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
 * drawn. A point has a latitude and a longitude. A box is four numbers, two latitude and longitude
 * pairs that are opposite corners, so the rectangle is the same whichever corner comes first. The
 * HydroShare writers disagree on the order: a resource's own coverage is `north east south west`
 * (`hs_core` `to_dataset_spatial_coverage`) and the aggregation extractors write `south west north
 * east`. Use `getBoxLimits` only for a resource's own coverage.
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

/** The limits of a box, named. */
export interface IBoxLimits {
  north: number
  east: number
  south: number
  west: number
}

/**
 * The north, east, south and west limits of a resource's own spatial coverage box, which is written
 * `north east south west`. A box from an aggregation has another order and would get the wrong names.
 */
export function getBoxLimits(box: IGeoBox): IBoxLimits {
  const [[north, east], [south, west]] = box.corners
  return { north, east, south, west }
}
