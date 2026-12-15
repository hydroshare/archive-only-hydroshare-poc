import { describe, expect, it } from 'vitest'
import { EnumHistoryTypes } from '../src/types'
import { formatDate, getQueryString } from '../src/util'

describe('getQueryString', () => {
  it('serializes primitive values', () => {
    const query = new URLSearchParams(
      getQueryString({ term: 'water', pageSize: 20, pageNumber: 1, sortBy: 'name', order: 'asc' }),
    )
    expect(query.get('term')).toBe('water')
    expect(query.get('pageSize')).toBe('20')
    expect(query.get('pageNumber')).toBe('1')
    expect(query.get('sortBy')).toBe('name')
    expect(query.get('order')).toBe('asc')
  })

  it('drops empty, zero and undefined values', () => {
    const query = new URLSearchParams(
      getQueryString({ term: '', pageSize: 20, pageNumber: 0, creatorName: undefined }),
    )
    expect([...query.keys()]).toEqual(['pageSize'])
  })

  it('repeats array parameters and drops empty arrays', () => {
    const query = getQueryString({
      term: 'x',
      pageSize: 20,
      pageNumber: 1,
      creativeWorkStatus: ['Published', 'Public'],
      contentType: [],
    })
    const params = new URLSearchParams(query)
    expect(params.getAll('creativeWorkStatus')).toEqual(['Published', 'Public'])
    expect(params.has('contentType')).toBe(false)
  })

  it('encodes values', () => {
    const query = getQueryString({ term: 'a b&c', pageSize: 20, pageNumber: 1 })
    expect(query).toContain('term=a+b%26c')
    const withArray = getQueryString({
      term: 'x',
      pageSize: 20,
      pageNumber: 1,
      contentType: ['Geographic Raster & more'],
    })
    expect(withArray).toContain('&contentType=Geographic%20Raster%20%26%20more')
  })

  it('serializes typeahead parameters', () => {
    const query = new URLSearchParams(
      getQueryString({ term: 'smi', field: EnumHistoryTypes.CREATOR }),
    )
    expect(query.get('term')).toBe('smi')
    expect(query.get('field')).toBe('creator')
  })
})

describe('formatDate', () => {
  it('formats as month/day/year in en-US with a two-digit day', () => {
    expect(formatDate('2020-01-15T12:00:00Z')).toBe('1/15/2020')
    expect(formatDate('2020-03-05T12:00:00Z')).toBe('3/05/2020')
  })
})
