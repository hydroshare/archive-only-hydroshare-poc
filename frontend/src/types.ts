// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// discovery-atlas/frontend/src/types.ts, develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

export interface ISpatialGeo {
  '@type'?: string
  box?: string
  latitude?: number | string
  longitude?: number | string
  [key: string]: unknown
}

export interface IResult {
  /** The id of the search index document. It is not the id of the resource. */
  id: string
  /** The HydroShare resource id, or an empty string when it cannot be read from the document. */
  resourceId: string
  creator: string[]
  contributors: string[]
  dateCreated: string
  datePublished: string
  lastModified: string
  description: string
  highlights: {
    path: string
    score: number
    texts: {
      type: string
      value: string
    }[]
  }[]
  license: string
  keywords: string[]
  name: string
  score: number
  url: string
  identifier: string
  funding: string[]
  spatialCoverage: ISpatialGeo | null
  contentType: string
  sharingStatus: string
  views: number
  temporalCoverage?: { startDate: string; endDate: string }
  /** Used to toggle the 'show more...' button. */
  _showMore?: boolean
  /** True when the description is visually clamped. */
  _isClamped?: boolean
  _paginationToken: string
}

/** One item of the `/api/typeahead` response. */
export interface ITypeaheadItem {
  highlights?: IResult['highlights']
}

export interface IHint {
  type: EnumHistoryTypes
  key: string
}

export interface ISearchParams {
  term: string
  sortBy?: string
  order?: 'asc' | 'desc'
  pageSize: number
  pageNumber: number
  publishedStart?: number
  publishedEnd?: number
  dateCreatedStart?: number
  dateCreatedEnd?: number
  dataCoverageStart?: number
  dataCoverageEnd?: number
  creatorName?: string
  fundingFunderName?: string
  keyword?: string
  creativeWorkStatus?: string[]
  contentType?: string[]
  paginationToken?: string
}

export interface ITypeaheadParams {
  term: string
  field: EnumHistoryTypes
}

/** Short query parameter names used in the page URL. */
export enum EnumShortParams {
  QUERY = 'q',
  AUTHOR_NAME = 'an',
  OWNER_NAME = 'on',
  CONTENT_TYPE = 'ct',
  FUNDER = 'f',
  SUBJECT = 'sj',
  AVAILABILITY = 'a',
  CREATION_DATE = 'cd',
  PUBLICATION_YEAR = 'py',
  DATA_COVERAGE = 'dc',
}

export enum EnumHistoryTypes {
  TERM = 'term',
  CREATOR = 'creator',
  SUBJECT = 'subject',
  FUNDER = 'funder',
  DATABASE = 'db',
}

export type EnumDictionary<T extends string | symbol | number, U> = {
  [K in T]: U
}
