// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// the search, fetchMore and typeahead logic of discovery-atlas/frontend/src/models/search.model.ts,
// develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

import { ref } from 'vue'
import { ENDPOINTS } from '../constants'
import { parseResult, type IRawResult } from '../parse-result'
import type { IResult, ISearchParams, ITypeaheadItem, ITypeaheadParams } from '../types'
import { getQueryString } from '../util'

const results = ref<IResult[]>([])

let abortController = new AbortController()

/** Searches the API and keeps the results. */
export function useSearch() {
  /**
   * Runs a search and replaces `results`. A search that is still running is cancelled, and a
   * cancelled search returns false without changing the results.
   * @returns whether there may be more pages to fetch with `fetchMore`
   * @throws if the request fails. The results are cleared first.
   */
  async function search(params: ISearchParams): Promise<boolean> {
    abortController.abort('[Search]: Searching...')
    const controller = new AbortController()
    abortController = controller

    try {
      const response = await fetch(`${ENDPOINTS.search}?${getQueryString(params)}`, {
        signal: controller.signal,
      })

      if (!response.ok) {
        throw new Error('Network response was not OK')
      }

      const incoming: unknown = await response.json()
      if (Array.isArray(incoming)) {
        results.value = (incoming as IRawResult[]).map(parseResult)
      }

      // A full page means the next page may have more items.
      return Array.isArray(incoming) && incoming.length === params.pageSize
    } catch (e) {
      if (controller.signal.aborted) {
        return false
      }
      results.value = []
      throw e
    }
  }

  /**
   * Fetches the page after the last result and appends it to `results`.
   * @returns whether there may be more pages to fetch
   * @throws if the request fails
   */
  async function fetchMore(params: ISearchParams): Promise<boolean> {
    const last = results.value[results.value.length - 1]
    if (!last) {
      return false
    }

    const response = await fetch(
      `${ENDPOINTS.search}?${getQueryString({ ...params, paginationToken: last._paginationToken })}`,
    )
    if (!response.ok) {
      throw new Error('Network response was not OK')
    }

    const incoming = (await response.json()) as IRawResult[]
    results.value = [...results.value, ...incoming.map(parseResult)]
    return incoming.length === params.pageSize
  }

  /** Runs a typeahead search and returns the items. */
  async function typeahead(params: ITypeaheadParams): Promise<ITypeaheadItem[]> {
    const response = await fetch(`${ENDPOINTS.typeahead}?${getQueryString(params)}`)
    if (!response.ok) {
      throw new Error('Network response was not OK')
    }
    return (await response.json()) as ITypeaheadItem[]
  }

  function clearResults() {
    results.value = []
  }

  return { results, search, fetchMore, typeahead, clearResults }
}
