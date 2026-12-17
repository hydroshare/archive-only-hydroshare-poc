import { beforeEach, describe, expect, it, vi } from 'vitest'
import { INITIAL_RANGE } from '../src/constants'

beforeEach(() => {
  localStorage.clear()
  vi.resetModules()
})

async function load() {
  return import('../src/composables/useSearchFilters')
}

describe('useSearchFilters', () => {
  it('starts with the default ranges and no open panels', async () => {
    const { useSearchFilters } = await load()
    const filters = useSearchFilters()
    expect(filters.publicationYear.value).toEqual(INITIAL_RANGE)
    expect(filters.dataCoverage.value).toEqual(INITIAL_RANGE)
    expect(filters.creationDate.value).toEqual(INITIAL_RANGE)
    expect(filters.panels.value).toEqual([])
  })

  it('shares one state between callers', async () => {
    const { useSearchFilters } = await load()
    useSearchFilters().panels.value = [0, 2]
    expect(useSearchFilters().panels.value).toEqual([0, 2])
  })

  it('does not change the shared initial range when a value is set', async () => {
    const { useSearchFilters } = await load()
    const filters = useSearchFilters()
    filters.publicationYear.value[0] = 2015
    expect(INITIAL_RANGE[0]).toBe(2010)
  })

  it('remembers values in a new session', async () => {
    const first = await load()
    first.useSearchFilters().creationDate.value = [2012, 2018]
    first.useSearchFilters().panels.value = [1]

    vi.resetModules()
    const second = await load()
    expect(second.useSearchFilters().creationDate.value).toEqual([2012, 2018])
    expect(second.useSearchFilters().panels.value).toEqual([1])
  })

  it('ignores corrupt stored values', async () => {
    localStorage.setItem('slim-hydroshare:publicationYear', JSON.stringify(['a', 'b']))
    localStorage.setItem('slim-hydroshare:panels', '"open"')
    const { useSearchFilters } = await load()
    expect(useSearchFilters().publicationYear.value).toEqual(INITIAL_RANGE)
    expect(useSearchFilters().panels.value).toEqual([])
  })

  it('exposes the temporal coverage reset range', async () => {
    const { DATA_COVERAGE_MIN, DATA_COVERAGE_RANGE } = await load()
    expect(DATA_COVERAGE_MIN).toBe(1900)
    expect(DATA_COVERAGE_RANGE[0]).toBe(1900)
    expect(DATA_COVERAGE_RANGE[1]).toBe(new Date().getFullYear())
  })
})
