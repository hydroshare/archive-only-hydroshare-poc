import { describe, expect, it } from 'vitest'
import { parseResult, type IRawResult } from '../src/parse-result'

const full: IRawResult = {
  _id: 'abc123',
  paginationToken: 'token-1',
  highlights: [{ path: 'name', score: 1.5, texts: [{ type: 'hit', value: 'Water' }] }],
  document: [
    {
      name: 'Streamflow data',
      description: 'Daily streamflow',
      creator: [{ name: 'Smith, J.' }, { name: 'Doe, A.' }],
      contributor: [{ name: 'Lee, K.' }],
      dateCreated: '2020-01-01T00:00:00Z',
      datePublished: '2021-02-02T00:00:00Z',
      dateModified: '2021-03-03T00:00:00Z',
      funding: [{ funder: { name: 'NSF' }, name: 'Award 1' }, { name: 'Local grant' }],
      keywords: ['hydrology', { name: 'streamflow' }],
      license: { name: 'CC BY' },
      score: 4,
      spatialCoverage: { geo: { '@type': 'GeoShape', box: '1 2 3 4' } },
      url: 'https://example.org/resource/abc123',
      identifier: ['https://doi.org/10.4211/hs.abc123', 'other'],
      _s3_filepath: 'a1b2c3d4e5f60718293a4b5c6d7e8f90/.hsjsonld/dataset_metadata.json',
      content_types: ['GeoRasterLogicalFile', 'CompositeResource'],
      creativeWorkStatus: { name: 'Published' },
      temporalCoverage: { startDate: '2019-01-01', endDate: '2019-12-31' },
      viewCount: 12,
    },
  ],
}

describe('parseResult', () => {
  it('maps every field of a complete document', () => {
    expect(parseResult(full)).toEqual({
      id: 'abc123',
      resourceId: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
      name: 'Streamflow data',
      description: 'Daily streamflow',
      creator: ['Smith, J.', 'Doe, A.'],
      contributors: ['Lee, K.'],
      dateCreated: '2020-01-01T00:00:00Z',
      datePublished: '2021-02-02T00:00:00Z',
      lastModified: '2021-03-03T00:00:00Z',
      funding: ['NSF', 'Local grant'],
      keywords: ['hydrology', 'streamflow'],
      license: 'CC BY',
      score: 4,
      spatialCoverage: { '@type': 'GeoShape', box: '1 2 3 4' },
      url: 'https://example.org/resource/abc123',
      identifier: 'https://doi.org/10.4211/hs.abc123',
      contentType: 'CompositeResource',
      sharingStatus: 'Published',
      temporalCoverage: { startDate: '2019-01-01', endDate: '2019-12-31' },
      views: 12,
      highlights: [{ path: 'name', score: 1.5, texts: [{ type: 'hit', value: 'Water' }] }],
      _paginationToken: 'token-1',
    })
  })

  it('uses empty defaults when optional fields are missing', () => {
    const result = parseResult({ _id: 'x', document: [{}] })
    expect(result).toEqual({
      id: 'x',
      resourceId: '',
      name: '',
      description: '',
      creator: [],
      contributors: [],
      dateCreated: '',
      datePublished: '',
      lastModified: '',
      funding: [],
      keywords: [],
      license: '',
      score: 0,
      spatialCoverage: null,
      url: '',
      identifier: '',
      contentType: '',
      sharingStatus: '',
      temporalCoverage: undefined,
      views: 0,
      highlights: [],
      _paginationToken: '',
    })
  })

  it('reads the resource id from the key of the metadata file, not from the index id', () => {
    const id = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
    const result = parseResult({
      _id: '69d3eab6eb1cde9f3d99839d',
      document: [{ _s3_filepath: `${id.toUpperCase()}/.hsjsonld/dataset_metadata.json` }],
    })
    expect(result.id).toBe('69d3eab6eb1cde9f3d99839d')
    expect(result.resourceId).toBe(id)
  })

  it('falls back to resource_id, then to the address or DOI', () => {
    const id = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
    const resourceId = (document: object) =>
      parseResult({ _id: 'x', document: [document] }).resourceId
    expect(resourceId({ resource_id: id })).toBe(id)
    expect(resourceId({ _s3_filepath: 'not-an-id/file.json', resource_id: id })).toBe(id)
    expect(resourceId({ url: `http://beta.hydroshare.org/resource/${id}` })).toBe(id)
    expect(resourceId({ identifier: [`https://doi.org/10.4211/hs.${id}`] })).toBe(id)
  })

  it('has no resource id when none of the fields has one', () => {
    const resourceId = (document: object) =>
      parseResult({ _id: 'x', document: [document] }).resourceId
    expect(resourceId({})).toBe('')
    expect(
      resourceId({
        _s3_filepath: 'short/file.json',
        resource_id: '1234',
        url: 'http://example.org/x',
      }),
    ).toBe('')
  })

  it('reads the resource type from content_types', () => {
    const type = (content_types?: string[]) =>
      parseResult({ _id: 'x', document: [{ content_types }] }).contentType
    expect(type(['CSVLogicalFile', 'CompositeResource'])).toBe('CompositeResource')
    expect(type(['CollectionResource'])).toBe('CollectionResource')
    expect(type(['SomethingNew'])).toBe('')
    expect(type([])).toBe('')
    expect(type(undefined)).toBe('')
  })

  it('reads the first document only', () => {
    const result = parseResult({
      _id: 'x',
      document: [{ name: 'first' }, { name: 'second' }],
    })
    expect(result.name).toBe('first')
  })
})
