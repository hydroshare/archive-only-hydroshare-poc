import { parseSpatialCoverage } from '../spatial-coverage'
import type { IRelation, IResourceMetadata } from './types'

/** The citations of a resource. The file has a list of strings, and a single string is accepted too. */
export function getCitations(metadata: IResourceMetadata): string[] {
  const raw = metadata.citation
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : []
  return list.filter((citation) => typeof citation === 'string' && citation.trim() !== '')
}

/** Whether the spatial coverage has a point or a box that can be drawn and described. */
export function hasSpatialCoverage(metadata: IResourceMetadata): boolean {
  return parseSpatialCoverage(metadata.spatialCoverage?.geo ?? null) !== null
}

/**
 * Whether there is anything to show under Related Resources: collection links with a URL, or
 * relations with a URL or a description.
 */
export function hasRelatedResources(metadata: IResourceMetadata): boolean {
  const withUrl = (items?: IRelation[] | null) => (items ?? []).some((item) => item.url)
  return (
    withUrl(metadata.hasPart) ||
    withUrl(metadata.isPartOf) ||
    withUrl(metadata.subjectOf) ||
    (metadata.relation ?? []).some((item) => item.url || item.description)
  )
}

export function isPublished(metadata: IResourceMetadata): boolean {
  return metadata.creativeWorkStatus?.name === 'Published'
}
