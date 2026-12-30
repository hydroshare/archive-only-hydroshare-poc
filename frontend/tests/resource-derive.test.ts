import { describe, expect, it } from 'vitest'
import {
  getCitations,
  getCollectionContents,
  getCollections,
  getResourceType,
  hasRelatedResources,
  hasSpatialCoverage,
  isCollection,
  isPublished,
} from '../src/resource/derive'
import type { IResourceMetadata } from '../src/resource/types'
import { pickActiveSection } from '../src/resource/toc-active'
import { buildToc } from '../src/composables/useToc'

describe('getCitations', () => {
  it('returns the non-empty strings of a list', () => {
    expect(getCitations({ citation: ['A (2020). B', '  ', ''] })).toEqual(['A (2020). B'])
  })

  it('accepts a single string', () => {
    expect(getCitations({ citation: 'A (2020). B' })).toEqual(['A (2020). B'])
  })

  it.each([[undefined], [null], [''], [[]]])('is empty for %s', (citation) => {
    expect(getCitations({ citation })).toEqual([])
  })
})

describe('hasSpatialCoverage', () => {
  it('is true for a box and for a point', () => {
    expect(
      hasSpatialCoverage({
        spatialCoverage: { geo: { '@type': 'GeoShape', box: '41.8 -111.7 40.2 -114.2' } },
      }),
    ).toBe(true)
    expect(
      hasSpatialCoverage({
        spatialCoverage: { geo: { '@type': 'GeoCoordinates', latitude: 40, longitude: -111 } },
      }),
    ).toBe(true)
  })

  it('is false when there is nothing that can be drawn', () => {
    expect(hasSpatialCoverage({})).toBe(false)
    expect(hasSpatialCoverage({ spatialCoverage: { name: 'Utah', geo: null } })).toBe(false)
    expect(
      hasSpatialCoverage({ spatialCoverage: { geo: { '@type': 'GeoShape', box: 'not numbers' } } }),
    ).toBe(false)
  })
})

describe('hasRelatedResources', () => {
  it('is true for a subject link or a relation with a URL or a description', () => {
    expect(hasRelatedResources({ subjectOf: [{ url: 'http://x/resource/1' }] })).toBe(true)
    expect(hasRelatedResources({ relation: [{ name: 'References', url: 'http://x' }] })).toBe(true)
    expect(hasRelatedResources({ relation: [{ name: 'References', description: 'A book' }] })).toBe(
      true,
    )
  })

  it('is false for empty lists, entries without a URL, and collection links', () => {
    expect(hasRelatedResources({})).toBe(false)
    expect(hasRelatedResources({ subjectOf: [], relation: [] })).toBe(false)
    expect(hasRelatedResources({ subjectOf: [{ name: 'only a name' }] })).toBe(false)
    expect(
      hasRelatedResources({ hasPart: [{ url: 'http://x' }], isPartOf: [{ url: 'http://y' }] }),
    ).toBe(false)
  })
})

describe('collections', () => {
  const entry = { name: null, description: 'A (2020). B, HydroShare', url: 'http://x/resource/1' }

  it('reads the collections a resource belongs to from isPartOf', () => {
    expect(getCollections({ isPartOf: [entry], hasPart: [{ url: 'http://y' }] })).toEqual([entry])
  })

  it('reads the contents of a collection from hasPart', () => {
    expect(getCollectionContents({ hasPart: [entry], isPartOf: [{ url: 'http://y' }] })).toEqual([
      entry,
    ])
  })

  it('keeps entries that have a URL or a description and drops the rest', () => {
    const onlyUrl = { url: 'http://x' }
    const onlyDescription = { description: 'A citation' }
    const list = [onlyUrl, onlyDescription, { name: 'only a name' }, {}]
    expect(getCollections({ isPartOf: list })).toEqual([onlyUrl, onlyDescription])
    expect(getCollectionContents({ hasPart: list })).toEqual([onlyUrl, onlyDescription])
  })

  it.each([[undefined], [null], [[]]])('are empty for %j', (list) => {
    expect(getCollections({ isPartOf: list })).toEqual([])
    expect(getCollectionContents({ hasPart: list })).toEqual([])
  })
})

describe('getResourceType', () => {
  it('finds the resource type among the aggregation types', () => {
    expect(getResourceType({ content_types: ['GeoRasterLogicalFile', 'CompositeResource'] })).toBe(
      'CompositeResource',
    )
    expect(getResourceType({ content_types: ['TimeSeriesLogicalFile', 'CompositeResource'] })).toBe(
      'CompositeResource',
    )
  })

  it('finds a collection', () => {
    expect(getResourceType({ content_types: ['CollectionResource'] })).toBe('CollectionResource')
  })

  it('is empty when no type is known, and ignores additionalType and the schema class', () => {
    expect(getResourceType({ content_types: ['SomethingNew'] })).toBe('')
    expect(getResourceType({ content_types: [] })).toBe('')
    expect(getResourceType({ content_types: null })).toBe('')
    const withOtherFields: IResourceMetadata = {
      additionalType: 'GeographicRaster',
      '@type': 'ScientificDataset',
    }
    expect(getResourceType(withOtherFields)).toBe('')
    expect(getResourceType({})).toBe('')
  })

  it('has a logo and a label for each type it can return', () => {
    for (const type of ['CompositeResource', 'CollectionResource']) {
      expect(getResourceType({ content_types: [type] })).toBe(type)
    }
  })
})

describe('isCollection', () => {
  it('is true when content_types has CollectionResource', () => {
    expect(isCollection({ content_types: ['CollectionResource'] })).toBe(true)
    expect(isCollection({ content_types: ['Something', 'CollectionResource'] })).toBe(true)
  })

  it('is false for other resources, whatever they link to', () => {
    expect(isCollection({ content_types: ['GeoRasterLogicalFile', 'CompositeResource'] })).toBe(
      false,
    )
    expect(isCollection({ content_types: [] })).toBe(false)
    expect(isCollection({ content_types: null })).toBe(false)
    expect(isCollection({})).toBe(false)
    expect(isCollection({ hasPart: [{ url: 'http://x' }] })).toBe(false)
  })

  it('is true for a collection with nothing in it yet', () => {
    expect(isCollection({ content_types: ['CollectionResource'], hasPart: [] })).toBe(true)
  })
})

describe('isPublished', () => {
  it('is true only for the Published status', () => {
    expect(isPublished({ creativeWorkStatus: { name: 'Published' } })).toBe(true)
    expect(isPublished({ creativeWorkStatus: { name: 'Public' } })).toBe(false)
    expect(isPublished({})).toBe(false)
  })
})

describe('buildToc', () => {
  it('has only the sections every page has when the metadata is empty', () => {
    expect(buildToc({}).map((item) => item.to)).toEqual([
      '#overview',
      '#details',
      '#content',
      '#fileExplorer',
    ])
  })

  it('nests the files under the content section', () => {
    const files = buildToc({}).find((item) => item.to === '#fileExplorer')
    expect(files).toEqual({ text: 'Files', to: '#fileExplorer', level: 4 })
  })

  it('has no content or files section for a collection, but has its contents', () => {
    const toc = buildToc({
      content_types: ['CollectionResource'],
      hasPart: [{ description: 'A member' }],
    })
    expect(toc.map((item) => item.to)).toEqual(['#overview', '#details', '#collection-contents'])
  })

  it('adds a section for each part the metadata has', () => {
    const toc = buildToc({
      description: 'An abstract',
      keywords: ['a'],
      spatialCoverage: { geo: { '@type': 'GeoShape', box: '1 2 3 4' } },
      temporalCoverage: { startDate: '2000-01-01T00:00:00' },
      relation: [{ name: 'References', url: 'http://x' }],
      isPartOf: [{ description: 'A collection' }],
      hasPart: [{ description: 'A member' }],
      funding: [{ name: 'Grant' }],
      citation: ['A (2020). B'],
      license: { name: 'CC BY' },
    })
    expect(toc.map((item) => item.to)).toEqual([
      '#overview',
      '#details',
      '#description',
      '#subject',
      '#spatial',
      '#temporal',
      '#content',
      '#fileExplorer',
      '#funding',
      '#collections',
      '#collection-contents',
      '#related',
      '#citation',
      '#license',
    ])
  })

  it('leaves out sections whose lists are empty', () => {
    const toc = buildToc({ keywords: [], funding: [], citation: [], license: null })
    expect(toc.map((item) => item.to)).toEqual([
      '#overview',
      '#details',
      '#content',
      '#fileExplorer',
    ])
  })
})

describe('pickActiveSection', () => {
  const offsets = [
    { to: '#a', offsetTop: 0 },
    { to: '#b', offsetTop: 400 },
    { to: '#c', offsetTop: 900 },
  ]

  it('picks the section lowest on the page that is above the band', () => {
    expect(pickActiveSection(offsets, 450)).toBe('#b')
    expect(pickActiveSection(offsets, 5000)).toBe('#c')
  })

  it('includes a section exactly at the band', () => {
    expect(pickActiveSection(offsets, 400)).toBe('#b')
  })

  it('picks nothing when every section is below the band', () => {
    expect(pickActiveSection([{ to: '#a', offsetTop: 100 }], 50)).toBe('')
    expect(pickActiveSection([], 50)).toBe('')
  })
})
