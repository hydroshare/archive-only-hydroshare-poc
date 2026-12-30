// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// discovery-atlas/frontend/src/components/landing-page/identifier-attrs.ts,
// 6016-dedicated-landing-page 670ce676d. The icons are in public/img/identifiers.

import { safeUrl } from './format'
import type { IPersonIdentifier } from './types'

export interface IdentifierAttrs {
  title: string
  src: string
}

/** Labels and icons for the external profiles an author can have. */
export const identifierAttributes: Record<string, IdentifierAttrs> = {
  ORCID: { title: 'ORCID', src: '/img/identifiers/orcid.logo.icon.svg' },
  ResearchGateID: { title: 'ResearchGate', src: '/img/identifiers/researchgate.png' },
  ResearcherID: { title: 'ResearcherID', src: '/img/identifiers/researcherID.png' },
  GoogleScholarID: { title: 'Google Scholar', src: '/img/identifiers/google-scholar.svg' },
}

export interface IdentifierItem {
  key: string
  url: string
  attrs?: IdentifierAttrs
}

/**
 * The external profiles of an author, from the `identifier` array of the metadata. Entries without a
 * usable http(s) address are left out, and so is the HydroShare user id, because the profile it points
 * to is on the HydroShare site and not part of this deployment.
 */
export function listIdentifiers(
  identifiers: IPersonIdentifier[] | null | undefined,
): IdentifierItem[] {
  if (!Array.isArray(identifiers)) {
    return []
  }
  const items: IdentifierItem[] = []
  for (const item of identifiers) {
    const url = safeUrl(item?.value)
    if (item?.propertyID && item.propertyID !== 'HydroShareID' && url) {
      items.push({ key: item.propertyID, url, attrs: identifierAttributes[item.propertyID] })
    }
  }
  return items
}
