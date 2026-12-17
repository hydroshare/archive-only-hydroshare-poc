import { describe, expect, it } from 'vitest'
import { INITIAL_RANGE, MAX_YEAR, MIN_YEAR } from '../src/constants'
import { EnumFilterTypes, Filter } from '../src/components/search-results/filter'
import { EnumHistoryTypes, EnumShortParams } from '../src/types'

function rangeFilter(extra = {}) {
  return new Filter({
    name: 'published',
    title: 'Publication year',
    urlLabel: EnumShortParams.PUBLICATION_YEAR,
    type: EnumFilterTypes.RANGE,
    ...extra,
  })
}

function multipleFilter() {
  return new Filter({
    name: 'creativeWorkStatus',
    title: 'Availability',
    urlLabel: EnumShortParams.AVAILABILITY,
    type: EnumFilterTypes.SELECT_MULTIPLE,
    options: [{ value: 'Published', label: 'Published' }],
  })
}

function stringFilter() {
  return new Filter({
    name: 'keyword',
    title: 'Subject',
    urlLabel: EnumShortParams.SUBJECT,
    type: EnumFilterTypes.STRING,
    historyType: EnumHistoryTypes.SUBJECT,
  })
}

describe('Filter construction', () => {
  it('defaults a range to the year limits', () => {
    const filter = rangeFilter()
    expect([filter.min, filter.max]).toEqual([MIN_YEAR, MAX_YEAR])
    expect(rangeFilter({ min: 1900, max: 2000 }).min).toBe(1900)
  })

  it('keeps the options of select filters only', () => {
    expect(multipleFilter().options).toHaveLength(1)
    expect(stringFilter().options).toBeUndefined()
  })

  it('starts disabled with no value', () => {
    const filter = stringFilter()
    expect(filter.isEnabled).toBe(false)
    expect(filter.value).toBeNull()
  })

  it('reads and writes the value through a getter and setter', () => {
    let stored: [number, number] = [2011, 2012]
    const filter = rangeFilter({
      getter: () => stored,
      setter: (value: [number, number]) => (stored = value),
    })
    expect(filter.value).toEqual([2011, 2012])
    filter.value = [2015, 2016]
    expect(stored).toEqual([2015, 2016])
  })
})

describe('Filter.isActive', () => {
  it('is the enabled flag for a range', () => {
    const filter = rangeFilter()
    expect(filter.isActive()).toBe(false)
    filter.enable()
    expect(filter.isActive()).toBe(true)
  })

  it('needs a non-empty list for a multiple select', () => {
    const filter = multipleFilter()
    filter.enable()
    expect(filter.isActive()).toBe(false)
    filter.value = []
    expect(filter.isActive()).toBe(false)
    filter.value = ['Published']
    expect(filter.isActive()).toBe(true)
    filter.disable()
    expect(filter.isActive()).toBe(false)
  })

  it('needs a value for other filters', () => {
    const filter = stringFilter()
    expect(filter.isActive()).toBe(false)
    filter.value = 'snow'
    expect(filter.isActive()).toBe(true)
  })

  it('can be toggled', () => {
    const filter = rangeFilter()
    filter.toggle()
    expect(filter.isEnabled).toBe(true)
    filter.toggle()
    expect(filter.isEnabled).toBe(false)
  })
})

describe('Filter.getQueryParams', () => {
  it('is empty when the filter is off or has no value', () => {
    const range = rangeFilter()
    range.value = [2015, 2020]
    expect(range.getQueryParams()).toEqual({})

    const text = stringFilter()
    text.enable()
    expect(text.getQueryParams()).toEqual({})
  })

  it('names a range by its start and end', () => {
    const filter = rangeFilter()
    filter.enable()
    filter.value = [2015, 2020]
    expect(filter.getQueryParams()).toEqual({ publishedStart: 2015, publishedEnd: 2020 })
  })

  it('uses the filter name for other filters', () => {
    const multiple = multipleFilter()
    multiple.enable()
    multiple.value = ['Published', 'Public']
    expect(multiple.getQueryParams()).toEqual({ creativeWorkStatus: ['Published', 'Public'] })

    const text = stringFilter()
    text.enable()
    text.value = 'snow'
    expect(text.getQueryParams()).toEqual({ keyword: 'snow' })
  })
})

describe('Filter.getRouteParams', () => {
  it('writes a range as strings when enabled, and nothing when not', () => {
    const filter = rangeFilter()
    filter.value = [2015, 2020]
    expect(filter.getRouteParams()).toEqual({ py: undefined })
    filter.enable()
    expect(filter.getRouteParams()).toEqual({ py: ['2015', '2020'] })
  })

  it('writes a multiple select when enabled, and nothing when empty', () => {
    const filter = multipleFilter()
    filter.value = ['Published']
    expect(filter.getRouteParams()).toEqual({ a: undefined })
    filter.enable()
    expect(filter.getRouteParams()).toEqual({ a: ['Published'] })
    filter.value = null
    expect(filter.getRouteParams()).toEqual({ a: undefined })
  })

  it('writes a string filter whenever it has a value', () => {
    const filter = stringFilter()
    expect(filter.getRouteParams()).toEqual({ sj: undefined })
    filter.value = 'snow'
    expect(filter.getRouteParams()).toEqual({ sj: 'snow' })
  })
})

describe('Filter.loadFromRoute', () => {
  it('ignores a URL without this filter', () => {
    const filter = stringFilter()
    filter.loadFromRoute({ q: 'water' })
    expect(filter.isEnabled).toBe(false)
    expect(filter.value).toBeNull()
  })

  it('reads a range as numbers and enables the filter', () => {
    const filter = rangeFilter()
    filter.loadFromRoute({ py: ['2015', '2020'] })
    expect(filter.value).toEqual([2015, 2020])
    expect(filter.isEnabled).toBe(true)
  })

  it('reads one or several values of a multiple select', () => {
    const filter = multipleFilter()
    filter.loadFromRoute({ a: 'Published' })
    expect(filter.value).toEqual(['Published'])
    filter.loadFromRoute({ a: ['Published', 'Public'] })
    expect(filter.value).toEqual(['Published', 'Public'])
    expect(filter.isEnabled).toBe(true)
  })

  it('reads a string filter', () => {
    const filter = stringFilter()
    filter.loadFromRoute({ sj: 'snow' })
    expect(filter.value).toBe('snow')
    expect(filter.isEnabled).toBe(true)
  })

  it('round trips through the route parameters', () => {
    const source = rangeFilter()
    source.enable()
    source.value = [2012, 2018]
    const target = rangeFilter()
    target.loadFromRoute(source.getRouteParams() as Record<string, string[]>)
    expect(target.value).toEqual([2012, 2018])
    expect(target.getQueryParams()).toEqual(source.getQueryParams())
  })
})

describe('Filter.clear', () => {
  it('resets a range to a copy of the initial range and disables it', () => {
    const filter = rangeFilter()
    filter.enable()
    filter.value = [2015, 2016]
    filter.clear()
    expect(filter.value).toEqual(INITIAL_RANGE)
    expect(filter.value).not.toBe(INITIAL_RANGE)
    expect(filter.isEnabled).toBe(false)
  })

  it('empties other filters', () => {
    const filter = stringFilter()
    filter.value = 'snow'
    filter.enable()
    filter.clear()
    expect(filter.value).toBeNull()
    expect(filter.isEnabled).toBe(false)
  })

  it('uses a clear function when there is one', () => {
    let cleared = false
    const filter = rangeFilter({ clear: () => (cleared = true) })
    filter.enable()
    filter.clear()
    expect(cleared).toBe(true)
    expect(filter.isEnabled).toBe(false)
  })
})

describe('Filter.getDisplayValue', () => {
  it('shows a range as two years', () => {
    const filter = rangeFilter()
    filter.value = [2015, 2020]
    expect(filter.getDisplayValue()).toBe('2015 to 2020')
  })

  it('shows the labels of the chosen options, and an unknown value as it is', () => {
    const filter = multipleFilter()
    filter.value = ['Published', 'Other']
    expect(filter.getDisplayValue()).toBe('Published, Other')
  })

  it('shows text as it is, and nothing for no value', () => {
    const filter = stringFilter()
    expect(filter.getDisplayValue()).toBe('')
    filter.value = 'snow'
    expect(filter.getDisplayValue()).toBe('snow')
  })
})
