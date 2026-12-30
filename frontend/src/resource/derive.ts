import { contentTypeLabels, contentTypeLogos } from '../constants'
import { parseSpatialCoverage } from '../spatial-coverage'
import type { IRelation, IResourceMetadata } from './types'

/**
 * The HydroShare resource type, for example `CompositeResource` or `CollectionResource`, or an empty
 * string when the file does not say. It is read from `content_types`, which holds the resource type
 * and the types of its aggregations (for example `['GeoRasterLogicalFile', 'CompositeResource']`).
 * `additionalType` cannot be used: the schema only allows aggregation types there, and it is null in
 * the files.
 */
export function getResourceType(metadata: Pick<IResourceMetadata, 'content_types'>): string {
  const known = (type: string) => type in contentTypeLogos || type in contentTypeLabels
  const types = Array.isArray(metadata.content_types) ? metadata.content_types : []
  return types.find((type) => typeof type === 'string' && known(type)) ?? ''
}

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
 * The collections this resource belongs to (`isPartOf`). Each entry has the citation of the collection
 * in `description` and its address in `url`.
 */
export function getCollections(metadata: IResourceMetadata): IRelation[] {
  return withContent(metadata.isPartOf)
}

/** The resources a collection holds (`hasPart`), as entries like those of `getCollections`. */
export function getCollectionContents(metadata: IResourceMetadata): IRelation[] {
  return withContent(metadata.hasPart)
}

function withContent(items?: IRelation[] | null): IRelation[] {
  return (items ?? []).filter((item) => item.url || item.description)
}

/**
 * Whether there is anything to show under Related Resources: subject links with a URL, or relations
 * with a URL or a description. Collections and their contents are shown separately.
 */
export function hasRelatedResources(metadata: IResourceMetadata): boolean {
  return (
    (metadata.subjectOf ?? []).some((item) => item.url) || withContent(metadata.relation).length > 0
  )
}

/**
 * Whether the resource is a collection. A collection holds links to other resources and has no
 * files of its own. The only place the file says so is `content_types`.
 */
export function isCollection(metadata: IResourceMetadata): boolean {
  return (
    Array.isArray(metadata.content_types) && metadata.content_types.includes('CollectionResource')
  )
}

export function isPublished(metadata: IResourceMetadata): boolean {
  return metadata.creativeWorkStatus?.name === 'Published'
}
