import type { IRelation } from './types'

/** The relation labels HydroShare writes into `relation[].name` (`hs_core/models.py`, `Relation`). */
export const REPLACED_BY_LABEL = 'This resource has been replaced by a newer version'
export const VERSION_OF_LABEL = 'This resource updates and replaces a previous version'

const HEX_ID = '([0-9a-f]{32})'

// https://www.hydroshare.org/resource/<id>, any subdomain (www, beta), with an optional path.
const HYDROSHARE_URL = new RegExp(
  `^https?://(?:[\\w-]+\\.)*hydroshare\\.org/resource/${HEX_ID}(?:[/?#]|$)`,
  'i',
)

// https://doi.org/10.4211/hs.<id>, dx.doi.org, doi:10.4211/hs.<id> or the bare DOI.
const HYDROSHARE_DOI = new RegExp(
  `^(?:https?://(?:dx\\.)?doi\\.org/|doi:)?10\\.4211/hs\\.${HEX_ID}/?$`,
  'i',
)

/**
 * The id of the HydroShare resource a URL points to, from either its HydroShare address or its
 * DOI, or null for anything else.
 */
export function parseResourceId(url: string | null | undefined): string | null {
  const value = (url ?? '').trim()
  const match = HYDROSHARE_URL.exec(value) ?? HYDROSHARE_DOI.exec(value)
  return match ? match[1].toLowerCase() : null
}

/** A related resource: an internal link when its id is known, otherwise the original URL. */
export interface IVersionLink {
  url: string
  resourceId: string | null
}

export interface IVersionLinks {
  replacedBy: IVersionLink | null
  versionOf: IVersionLink | null
}

function toLink(url: string | null | undefined): IVersionLink {
  const value = (url ?? '').trim()
  return { url: value, resourceId: parseResourceId(value) }
}

function sameLabel(name: string | null | undefined, label: string): boolean {
  return (name ?? '').trim().toLowerCase() === label.toLowerCase()
}

/**
 * Finds the newer and older versions of a resource from its relations. A relation is matched by its
 * label, which is display text written by HydroShare.
 */
export function findVersionLinks(relations: IRelation[] | null | undefined): IVersionLinks {
  const find = (label: string): IVersionLink | null => {
    const relation = (relations ?? []).find(
      (item) => sameLabel(item.name, label) && (item.url ?? '').trim() !== '',
    )
    return relation ? toLink(relation.url) : null
  }
  return { replacedBy: find(REPLACED_BY_LABEL), versionOf: find(VERSION_OF_LABEL) }
}
