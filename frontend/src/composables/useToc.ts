// The table of contents of the resource page, shared by the page (which builds it) and the sidebar and
// the "Jump to section" menu (which show it). Ported from `buildToc` in the HydroShare repository's
// discovery-atlas/frontend/src/components/landing-page/landing-page.vue, 6016-dedicated-landing-page
// 670ce676d, with the state in a composable instead of a Vuex model.

import { ref } from 'vue'
import {
  getCitations,
  getCollectionContents,
  getCollections,
  hasRelatedResources,
  hasSpatialCoverage,
  isCollection,
} from '../resource/derive'
import type { IResourceMetadata } from '../resource/types'

export interface TocItem {
  text: string
  /** The CSS selector of the section, for example `#overview`. */
  to: string
  /** Items at level 4 or more are shown nested. */
  level?: number
}

/**
 * The sections a resource page has, from what its metadata contains, in the order they appear on
 * the page.
 */
export function buildToc(metadata: IResourceMetadata): TocItem[] {
  const toc: TocItem[] = [
    { text: 'Overview', to: '#overview' },
    { text: 'Details', to: '#details' },
  ]

  if (metadata.description) {
    toc.push({ text: 'Abstract', to: '#description' })
  }
  if (metadata.keywords?.length) {
    toc.push({ text: 'Subject Keywords', to: '#subject' })
  }
  if (hasSpatialCoverage(metadata)) {
    toc.push({ text: 'Spatial Coverage', to: '#spatial' })
  }
  if (metadata.temporalCoverage) {
    toc.push({ text: 'Temporal Coverage', to: '#temporal' })
  }

  // A collection has no files of its own, so it has no content section.
  if (!isCollection(metadata)) {
    toc.push({ text: 'Content', to: '#content' })
    toc.push({ text: 'Files', to: '#fileExplorer', level: 4 })
  }

  if (metadata.funding?.length) {
    toc.push({ text: 'Funding', to: '#funding' })
  }
  if (getCollections(metadata).length > 0) {
    toc.push({ text: 'Collections', to: '#collections' })
  }
  if (getCollectionContents(metadata).length > 0) {
    toc.push({ text: 'Collection contents', to: '#collection-contents' })
  }
  if (hasRelatedResources(metadata)) {
    toc.push({ text: 'Related Resources', to: '#related' })
  }
  if (getCitations(metadata).length > 0) {
    toc.push({ text: 'How to cite', to: '#citation' })
  }
  if (metadata.license) {
    toc.push({ text: 'License', to: '#license' })
  }

  return toc
}

const items = ref<TocItem[]>([])

/** The table of contents of the resource page that is open. */
export function useToc() {
  function setToc(next: TocItem[]) {
    items.value = next
  }

  function clearToc() {
    items.value = []
  }

  return { items, setToc, clearToc }
}
