import { describe, expect, it } from 'vitest'
import {
  getCitations,
  hasRelatedResources,
  hasSpatialCoverage,
  isPublished,
} from '../src/resource/derive'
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
  it('is true for a collection link or a relation with a URL or a description', () => {
    expect(hasRelatedResources({ hasPart: [{ url: 'http://x/resource/1' }] })).toBe(true)
    expect(hasRelatedResources({ isPartOf: [{ url: 'http://x/resource/1' }] })).toBe(true)
    expect(hasRelatedResources({ relation: [{ name: 'References', url: 'http://x' }] })).toBe(true)
    expect(hasRelatedResources({ relation: [{ name: 'References', description: 'A book' }] })).toBe(
      true,
    )
  })

  it('is false for empty lists and entries without a URL', () => {
    expect(hasRelatedResources({})).toBe(false)
    expect(hasRelatedResources({ hasPart: [], isPartOf: [], relation: [] })).toBe(false)
    expect(hasRelatedResources({ hasPart: [{ name: 'only a name' }] })).toBe(false)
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

  it('adds a section for each part the metadata has', () => {
    const toc = buildToc({
      description: 'An abstract',
      keywords: ['a'],
      spatialCoverage: { geo: { '@type': 'GeoShape', box: '1 2 3 4' } },
      temporalCoverage: { startDate: '2000-01-01T00:00:00' },
      relation: [{ name: 'References', url: 'http://x' }],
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
      '#related',
      '#funding',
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
