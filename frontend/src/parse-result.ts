// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// Search._parseResult in discovery-atlas/frontend/src/models/search.model.ts,
// develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

import { getResourceType } from './resource/derive'
import { parseResourceId } from './resource/relations'
import type { IResult } from './types'

interface IRawName {
  name?: string
}

interface IRawDocument {
  creator?: IRawName[]
  contributor?: IRawName[]
  dateCreated?: string
  datePublished?: string
  dateModified?: string
  description?: string
  funding?: { name?: string; funder?: IRawName }[]
  keywords?: (string | IRawName)[]
  license?: IRawName
  name?: string
  score?: number
  spatialCoverage?: { geo?: IResult['spatialCoverage'] }
  url?: string
  identifier?: string[]
  content_types?: string[]
  /** The key of the resource's metadata file, `<resource id>/.hsjsonld/dataset_metadata.json`. */
  _s3_filepath?: string
  resource_id?: string
  creativeWorkStatus?: IRawName
  temporalCoverage?: IResult['temporalCoverage']
  viewCount?: number
}

/** One item of the `/api/search` response. */
export interface IRawResult {
  _id: string
  document: IRawDocument[]
  highlights?: IResult['highlights']
  paginationToken?: string
}

function parseKeywords(rawKeywords: IRawDocument['keywords']): string[] {
  return (rawKeywords ?? []).map((k) => (typeof k === 'string' ? k : (k.name ?? '')))
}

/**
 * The HydroShare resource id of a search document, or an empty string when it cannot be read. The
 * document's own `_id` is an id of the index, not of the resource. The id is taken from the key of the
 * metadata file (`_s3_filepath`), which is how the resource's files are found, then from `resource_id`,
 * and last from the resource address or DOI.
 */
function readResourceId(doc: IRawDocument): string {
  const fromKey = doc._s3_filepath?.split('/')[0] ?? ''
  for (const candidate of [fromKey, doc.resource_id ?? '']) {
    if (/^[0-9a-f]{32}$/i.test(candidate)) {
      return candidate.toLowerCase()
    }
  }
  return parseResourceId(doc.url) ?? parseResourceId(doc.identifier?.[0]) ?? ''
}

/** Transforms a raw `/api/search` item into the shape the result cards use. */
export function parseResult(rawResult: IRawResult): IResult {
  const doc = rawResult.document[0]
  return {
    creator: (doc.creator ?? []).map((c) => c.name ?? ''),
    contributors: (doc.contributor ?? []).map((c) => c.name ?? ''),
    dateCreated: doc.dateCreated || '',
    datePublished: doc.datePublished || '',
    lastModified: doc.dateModified || '',
    description: doc.description || '',
    funding: (doc.funding ?? []).map((f) => f.funder?.name || f.name || ''),
    highlights: rawResult.highlights || [],
    id: rawResult._id,
    resourceId: readResourceId(doc),
    keywords: parseKeywords(doc.keywords),
    license: doc.license?.name || '',
    name: doc.name || '',
    score: doc.score || 0,
    spatialCoverage: doc.spatialCoverage?.geo || null,
    url: doc.url || '',
    identifier: doc.identifier?.[0] || '',
    contentType: getResourceType(doc),
    sharingStatus: doc.creativeWorkStatus?.name || '',
    temporalCoverage: doc.temporalCoverage || undefined,
    views: doc.viewCount ?? 0,
    _paginationToken: rawResult.paginationToken ?? '',
  }
}
