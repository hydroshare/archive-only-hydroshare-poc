import { describe, expect, it } from 'vitest'
import { EnumHistoryTypes } from '../src/types'
import {
  clampRange,
  formatDate,
  getHits,
  getQueryString,
  highlightParts,
  htmlToText,
  markHits,
} from '../src/util'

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

describe('clampRange', () => {
  it('keeps a range inside the limits', () => {
    expect(clampRange([2015, 2020], 2010, 2025)).toEqual([2015, 2020])
  })

  it('orders a reversed range', () => {
    expect(clampRange([2020, 2015], 2010, 2025)).toEqual([2015, 2020])
  })

  it('clips each end to the limits', () => {
    expect(clampRange([1990, 2050], 2010, 2025)).toEqual([2010, 2025])
  })

  it('does not change its argument', () => {
    const range: [number, number] = [2020, 2015]
    clampRange(range, 2010, 2025)
    expect(range).toEqual([2020, 2015])
  })
})

describe('highlightParts', () => {
  it('splits around the first occurrence', () => {
    expect(highlightParts('snow water snow', 'water')).toEqual([
      { text: 'snow ', bold: false },
      { text: 'water', bold: true },
      { text: ' snow', bold: false },
    ])
  })

  it('omits empty parts', () => {
    expect(highlightParts('snow', 'snow')).toEqual([{ text: 'snow', bold: true }])
    expect(highlightParts('snowpack', 'snow')).toEqual([
      { text: 'snow', bold: true },
      { text: 'pack', bold: false },
    ])
  })

  it('is case sensitive', () => {
    expect(highlightParts('Snow', 'snow')).toEqual([{ text: 'Snow', bold: false }])
  })

  it('returns the whole text without a match', () => {
    expect(highlightParts('snow', null)).toEqual([{ text: 'snow', bold: false }])
    expect(highlightParts('snow', '')).toEqual([{ text: 'snow', bold: false }])
    expect(highlightParts('snow', 'rain')).toEqual([{ text: 'snow', bold: false }])
  })

  it('never turns text into markup', () => {
    const parts = highlightParts('<img src=x onerror=alert(1)>', 'img')
    expect(parts.map((part) => part.text).join('')).toBe('<img src=x onerror=alert(1)>')
  })
})

describe('htmlToText', () => {
  it('returns plain text unchanged', () => {
    expect(htmlToText('Streamflow data')).toBe('Streamflow data')
  })

  it('removes tags and keeps their text', () => {
    expect(htmlToText('Water <b>quality</b> data')).toBe('Water quality data')
  })

  it('decodes entities once, so an escaped tag stays text', () => {
    expect(htmlToText('&lt;img src=x&gt; &amp; more')).toBe('<img src=x> & more')
  })

  it('drops a tag that could run code', () => {
    expect(htmlToText('<img src=x onerror=alert(1)>')).toBe('')
    expect(htmlToText('before<script>alert(1)</script>after')).toBe('beforealert(1)after')
  })
})

describe('markHits', () => {
  it('marks every occurrence of a hit', () => {
    expect(markHits('snow water snow', ['snow'])).toEqual([
      { text: 'snow', mark: true },
      { text: ' water ', mark: false },
      { text: 'snow', mark: true },
    ])
  })

  it('marks several hits and merges overlapping ones', () => {
    expect(markHits('snow pack', ['snow', 'snow pack'])).toEqual([
      { text: 'snow pack', mark: true },
    ])
    expect(markHits('abcd', ['ab', 'bc'])).toEqual([
      { text: 'abc', mark: true },
      { text: 'd', mark: false },
    ])
  })

  it('returns the text unchanged without hits', () => {
    expect(markHits('snow', [])).toEqual([{ text: 'snow', mark: false }])
    expect(markHits('snow', [''])).toEqual([{ text: 'snow', mark: false }])
    expect(markHits('snow', ['rain'])).toEqual([{ text: 'snow', mark: false }])
  })

  it('is case sensitive and treats a hit as text, not a pattern', () => {
    expect(markHits('Snow', ['snow'])).toEqual([{ text: 'Snow', mark: false }])
    expect(markHits('a.c abc', ['a.c'])).toEqual([
      { text: 'a.c', mark: true },
      { text: ' abc', mark: false },
    ])
  })

  it('returns no parts for empty text', () => {
    expect(markHits('', ['snow'])).toEqual([])
  })
})

describe('getHits', () => {
  const highlights = [
    {
      path: 'name',
      score: 1,
      texts: [
        { type: 'hit', value: 'water' },
        { type: 'text', value: 'x' },
      ],
    },
    { path: 'creator.name', score: 1, texts: [{ type: 'hit', value: 'Smith' }] },
    { path: 'description', score: 1, texts: [{ type: 'hit', value: 'snow' }] },
  ]

  it('returns the hit texts of the given paths only', () => {
    expect(getHits(highlights, ['name'])).toEqual(['water'])
    expect(getHits(highlights, ['creator', 'creator.name'])).toEqual(['Smith'])
    expect(getHits(highlights, ['keywords'])).toEqual([])
  })
})
