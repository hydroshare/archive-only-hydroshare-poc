import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearch } from '../src/composables/useSearch'
import type { IRawResult } from '../src/parse-result'
import { EnumHistoryTypes, type ISearchParams } from '../src/types'

const params: ISearchParams = { term: 'water', pageSize: 2, pageNumber: 1 }

function raw(id: string, token = `token-${id}`): IRawResult {
  return { _id: id, paginationToken: token, document: [{ name: `Resource ${id}` }] }
}

function respond(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => body } as Response
}

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  useSearch().clearResults()
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('search', () => {
  it('requests /api/search with the query string and stores the parsed results', async () => {
    fetchMock.mockResolvedValue(respond([raw('a'), raw('b')]))
    const { search, results } = useSearch()

    await search(params)

    const url = new URL(fetchMock.mock.calls[0][0], 'http://localhost')
    expect(url.pathname).toBe('/api/search')
    expect(url.searchParams.get('term')).toBe('water')
    expect(url.searchParams.get('pageSize')).toBe('2')
    expect(results.value.map((r) => r.id)).toEqual(['a', 'b'])
    expect(results.value[0].name).toBe('Resource a')
  })

  it('reports more pages only when the page is full', async () => {
    const { search } = useSearch()
    fetchMock.mockResolvedValueOnce(respond([raw('a'), raw('b')]))
    expect(await search(params)).toBe(true)
    fetchMock.mockResolvedValueOnce(respond([raw('c')]))
    expect(await search(params)).toBe(false)
  })

  it('replaces the previous results', async () => {
    const { search, results } = useSearch()
    fetchMock.mockResolvedValueOnce(respond([raw('a')]))
    await search(params)
    fetchMock.mockResolvedValueOnce(respond([raw('b')]))
    await search(params)
    expect(results.value.map((r) => r.id)).toEqual(['b'])
  })

  it('cancels the previous request when a new search starts', async () => {
    const { search } = useSearch()
    const signals: AbortSignal[] = []
    fetchMock.mockImplementation((_url: string, init: RequestInit) => {
      signals.push(init.signal!)
      return new Promise(() => {})
    })

    void search(params)
    void search({ ...params, term: 'snow' })

    expect(signals[0].aborted).toBe(true)
    expect(signals[1].aborted).toBe(false)
  })

  it('clears the results and throws when the request fails', async () => {
    const { search, results } = useSearch()
    fetchMock.mockResolvedValueOnce(respond([raw('a')]))
    await search(params)

    fetchMock.mockResolvedValueOnce(respond({}, false))
    await expect(search(params)).rejects.toThrow('Network response was not OK')
    expect(results.value).toEqual([])

    fetchMock.mockResolvedValueOnce(respond([raw('b')]))
    await search(params)
    fetchMock.mockRejectedValueOnce(new TypeError('network'))
    await expect(search(params)).rejects.toThrow('network')
    expect(results.value).toEqual([])
  })

  it('returns false and keeps the results when a newer search cancels it', async () => {
    const { search, results } = useSearch()
    fetchMock.mockResolvedValueOnce(respond([raw('a')]))
    await search(params)

    fetchMock.mockImplementationOnce((_url: string, init: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init.signal!.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        )
      })
    })
    const stale = search(params)
    fetchMock.mockResolvedValueOnce(respond([raw('b')]))
    await search(params)

    expect(await stale).toBe(false)
    expect(results.value.map((r) => r.id)).toEqual(['b'])
  })
})

describe('fetchMore', () => {
  it('sends the last result token and appends the next page', async () => {
    const { search, fetchMore, results } = useSearch()
    fetchMock.mockResolvedValueOnce(respond([raw('a'), raw('b', 'last-token')]))
    await search(params)

    fetchMock.mockResolvedValueOnce(respond([raw('c'), raw('d')]))
    const hasMore = await fetchMore({ ...params, pageNumber: 2 })

    const url = new URL(fetchMock.mock.calls[1][0], 'http://localhost')
    expect(url.searchParams.get('paginationToken')).toBe('last-token')
    expect(url.searchParams.get('pageNumber')).toBe('2')
    expect(results.value.map((r) => r.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(hasMore).toBe(true)
  })

  it('returns false without a request when there are no results', async () => {
    expect(await useSearch().fetchMore(params)).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws when the request fails and leaves the results alone', async () => {
    const { search, fetchMore, results } = useSearch()
    fetchMock.mockResolvedValueOnce(respond([raw('a')]))
    await search(params)

    fetchMock.mockResolvedValueOnce(respond({}, false))
    await expect(fetchMore(params)).rejects.toThrow('Network response was not OK')
    expect(results.value.map((r) => r.id)).toEqual(['a'])
  })
})

describe('typeahead', () => {
  it('requests /api/typeahead and returns the items', async () => {
    const items = [{ highlights: [] }]
    fetchMock.mockResolvedValue(respond(items))

    const result = await useSearch().typeahead({ term: 'smi', field: EnumHistoryTypes.CREATOR })

    const url = new URL(fetchMock.mock.calls[0][0], 'http://localhost')
    expect(url.pathname).toBe('/api/typeahead')
    expect(url.searchParams.get('term')).toBe('smi')
    expect(url.searchParams.get('field')).toBe('creator')
    expect(result).toEqual(items)
  })

  it('throws when the request fails', async () => {
    fetchMock.mockResolvedValue(respond({}, false))
    await expect(
      useSearch().typeahead({ term: 'x', field: EnumHistoryTypes.TERM }),
    ).rejects.toThrow()
  })
})

describe('clearResults', () => {
  it('empties the results', async () => {
    const { search, clearResults, results } = useSearch()
    fetchMock.mockResolvedValue(respond([raw('a')]))
    await search(params)
    clearResults()
    expect(results.value).toEqual([])
  })
})
