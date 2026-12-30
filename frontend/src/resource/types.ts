// The shape of a resource's `.hsjsonld/dataset_metadata.json` as the landing page reads it. Every
// field can be missing or null in a real file (checked against files in the dev buckets), so the page
// guards each one. Only the fields the page uses are listed.

import type { ISpatialGeo } from '../types'

export interface IOrganization {
  name?: string | null
  url?: string | null
  address?: string | null
}

export interface IPersonIdentifier {
  propertyID?: string
  value?: string
  url?: string
}

/** An author. Authors can be a person or an organization. */
export interface ICreator {
  '@type'?: string
  name?: string | null
  email?: string | null
  url?: string | null
  address?: string | null
  affiliation?: IOrganization | null
  identifier?: IPersonIdentifier[] | null
}

export interface IFunding {
  name?: string | null
  identifier?: string | null
  description?: string | null
  funder?: IOrganization | null
}

/**
 * A link to another resource or a web page. `relation` entries also carry the relation type in
 * `name` (for example "This resource has been replaced by a newer version"), and the citation or
 * title of the related item in `description`.
 */
export interface IRelation {
  name?: string | null
  description?: string | null
  url?: string | null
}

export interface IResourceMetadata {
  '@type'?: string
  /** An aggregation type such as `GeographicRaster`. Null for most resources. */
  additionalType?: string | null
  /** The resource type and its aggregation types, for example `['GeoRasterLogicalFile', 'CompositeResource']`. */
  content_types?: string[] | null
  name?: string
  description?: string | null
  creator?: ICreator[] | null
  keywords?: string[] | null
  license?: { name?: string | null; url?: string | null } | null
  publisher?: IOrganization | null
  inLanguage?: string | null
  version?: string | null
  creativeWorkStatus?: { name?: string | null; description?: string | null } | null
  funding?: IFunding[] | null
  temporalCoverage?: { startDate?: string | null; endDate?: string | null } | null
  spatialCoverage?: { name?: string | null; geo?: ISpatialGeo | null } | null
  hasPart?: IRelation[] | null
  isPartOf?: IRelation[] | null
  subjectOf?: IRelation[] | null
  relation?: IRelation[] | null
  citation?: string[] | string | null
  dateCreated?: string | null
  dateModified?: string | null
  datePublished?: string | null
}
