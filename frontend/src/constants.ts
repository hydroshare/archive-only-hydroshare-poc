// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// discovery-atlas/frontend/src/constants.ts, develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

/** The service serves the API on the same origin as the SPA. */
export const API_BASE = '/api'

export const MAX_YEAR = new Date().getFullYear()
export const MIN_YEAR = 2010
export const INITIAL_RANGE: [number, number] = [MIN_YEAR, MAX_YEAR]

export const ENDPOINTS = {
  search: `${API_BASE}/search`,
  typeahead: `${API_BASE}/typeahead`,
}

export const contentTypeLogos: Record<string, string> = {
  CompositeResource: '/img/composite48x48.png',
  CollectionResource: '/img/collection48x48.png',
  GeographicRasterAggregation: '/img/geographicraster48x48.png',
  TimeSeriesAggregation: '/img/timeseries48x48.png',
  GeographicFeatureAggregation: '/img/geographicfeature48x48.png',
  MultidimensionalAggregation: '/img/multidimensional48x48.png',
}

export const sharingStatusIcons: Record<string, string> = {
  PUBLIC: '/img/public.png',
  PRIVATE: '/img/private.png',
  DISCOVERABLE: '/img/discoverable.png',
  PUBLISHED: '/img/published.png',
  SPATIAL: '/img/Globe-Green.png',
}

export const sharingStatusOptions = [
  {
    value: 'Discoverable',
    label: 'Discoverable',
    hint: 'Metadata is public but data are protected.',
    icon: sharingStatusIcons.DISCOVERABLE,
  },
  {
    value: 'Public',
    label: 'Public',
    hint: 'Can be viewed and downloaded by anyone.',
    icon: sharingStatusIcons.PUBLIC,
  },
  {
    value: 'Published',
    label: 'Published',
    hint: 'Has a digital object identifier (DOI) and content files which cannot be changed.',
    icon: sharingStatusIcons.PUBLISHED,
  },
]

export const contentTypeLabels: Record<string, string> = {
  CompositeResource: 'Composite Resource',
  CollectionResource: 'Collection',
  TimeSeriesAggregation: 'Time Series',
  'CSV Data': 'CSV Data',
  Document: 'Document',
  'File Set': 'File Set',
  'Generic Data': 'Generic Data',
  GeographicFeatureAggregation: 'Geographic Feature (ESRI Shapefiles)',
  GeographicRasterAggregation: 'Geographic Raster',
  MultidimensionalAggregation: 'Multidimensional (NetCDF)',
  Image: 'Image',
}
