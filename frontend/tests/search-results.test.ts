import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, type Router } from 'vue-router'
import App from '../src/App.vue'
import { configKey } from '../src/config'
import { createAppVuetify } from '../src/plugins/vuetify'
import { createAppRouter } from '../src/router'
import type { IRawResult } from '../src/parse-result'
import { showElement } from './intersection'

const fetchMock = vi.fn()
let wrapper: VueWrapper | undefined
let router: Router

/** A 32 character hex resource id made from a short name, so a test can tell it from the index `_id`. */
function resourceIdOf(id: string): string {
  const hex = Array.from(new TextEncoder().encode(id))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  return hex.padEnd(32, '0').slice(0, 32)
}

function raw(id: string, document: Record<string, unknown> = {}, highlights = []): IRawResult {
  return {
    _id: `index-id-${id}`,
    paginationToken: `token-${id}`,
    highlights,
    document: [
      {
        name: `Resource ${id}`,
        _s3_filepath: `${resourceIdOf(id)}/.hsjsonld/dataset_metadata.json`,
        description: `Description of ${id}`,
        creator: [{ name: `Author ${id}` }],
        contributor: [],
        keywords: ['hydrology'],
        funding: [],
        dateCreated: '2020-01-15T12:00:00',
        dateModified: '2021-03-03T12:00:00',
        datePublished: '2021-02-02T12:00:00',
        identifier: [`https://doi.org/10.4211/${id}`],
        content_types: ['GeoRasterLogicalFile', 'CompositeResource'],
        creativeWorkStatus: { name: 'Published' },
        ...document,
      },
    ],
  } as IRawResult
}

function respondWith(results: IRawResult[]) {
  fetchMock.mockImplementation(async (url: string) => ({
    ok: true,
    json: async () => (url.includes('/api/typeahead') ? [] : results),
  }))
}

function searchRequests() {
  return fetchMock.mock.calls
    .map(([url]) => new URL(url, 'http://localhost'))
    .filter((url) => url.pathname === '/api/search')
}

async function mountAt(path: string) {
  router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [router, createAppVuetify()],
      provide: { [configKey as symbol]: { appName: 'Test App' } },
    },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  localStorage.clear()
  respondWith([])
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('the search page request', () => {
  it('goes to the default filters when the URL has no query', async () => {
    await mountAt('/search/')

    expect(router.currentRoute.value.query).toMatchObject({
      sortBy: 'datePublished',
      order: 'desc',
      a: 'Published',
    })
    const [request] = searchRequests()
    expect(request.searchParams.get('sortBy')).toBe('datePublished')
    expect(request.searchParams.get('order')).toBe('desc')
    expect(request.searchParams.getAll('creativeWorkStatus')).toEqual(['Published'])
    expect(request.searchParams.get('pageSize')).toBe('20')
    expect(request.searchParams.get('pageNumber')).toBe('1')
  })

  it('keeps a query that is given', async () => {
    await mountAt('/search/?q=water&sortBy=name&order=asc')

    expect(router.currentRoute.value.fullPath).toBe('/search/?q=water&sortBy=name&order=asc')
    const [request] = searchRequests()
    expect(request.searchParams.get('term')).toBe('water')
    expect(request.searchParams.get('sortBy')).toBe('name')
    expect(request.searchParams.get('order')).toBe('asc')
    expect(request.searchParams.has('creativeWorkStatus')).toBe(false)
  })

  it('sends the filters of the URL', async () => {
    await mountAt('/search/?q=x&a=Published&a=Public&py=2015&py=2020&an=Smith&sj=snow&f=NSF')

    const [request] = searchRequests()
    expect(request.searchParams.getAll('creativeWorkStatus')).toEqual(['Published', 'Public'])
    expect(request.searchParams.get('publishedStart')).toBe('2015')
    expect(request.searchParams.get('publishedEnd')).toBe('2020')
    expect(request.searchParams.get('creatorName')).toBe('Smith')
    expect(request.searchParams.get('keyword')).toBe('snow')
    expect(request.searchParams.get('fundingFunderName')).toBe('NSF')
  })
})

describe('the results', () => {
  it('shows the resource type icon of each result, read from content_types', async () => {
    respondWith([
      raw('comp', { content_types: ['CSVLogicalFile', 'CompositeResource'] }),
      raw('coll', { content_types: ['CollectionResource'] }),
      raw('none', { content_types: ['SomethingNew'] }),
    ])
    await mountAt('/search/?q=x')

    // The type icons are the only images named like `...48x48.png`. A result of an unknown type has none.
    const icons = wrapper!
      .findAllComponents({ name: 'VImg' })
      .map((image) => image.props('src') as string)
      .filter((src) => /48x48\.png$/.test(src))
    expect(icons).toEqual(['/img/composite48x48.png', '/img/collection48x48.png'])
  })

  it('lists each result with its first author and dates', async () => {
    respondWith([raw('a1'), raw('b2')])
    const page = await mountAt('/search/?q=x')

    const rows = page.findAll('tbody tr.v-data-table__tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('Resource a1')
    expect(rows[0].text()).toContain('Author a1')
    expect(rows[0].text()).toContain('1/15/2020')
    expect(rows[0].text()).toContain('3/03/2021')
  })

  it('links a result to its resource page, by the resource id and not the index id', async () => {
    respondWith([raw('a1')])
    const page = await mountAt('/search/?q=x')

    const link = page.find('tbody a')
    expect(link.attributes('href')).toBe(`/resource/${resourceIdOf('a1')}`)
    expect(link.attributes('href')).not.toContain('index-id')
    expect(link.attributes('target')).toBeUndefined()
  })

  it('shows the title without a link when the resource id cannot be read', async () => {
    respondWith([raw('a1', { _s3_filepath: undefined, url: undefined, identifier: undefined })])
    const page = await mountAt('/search/?q=x')

    expect(page.find('tbody a').exists()).toBe(false)
    expect(page.find('tbody tr.v-data-table__tr').text()).toContain('Resource a1')
  })

  it('says when there are no results', async () => {
    const page = await mountAt('/search/?q=x')
    expect(page.text()).toContain('No results found.')
  })

  it('marks the hits in the title and shows the text as it is', async () => {
    respondWith([
      raw('a1', { name: 'Snow water data' }, [
        { path: 'name', score: 1, texts: [{ type: 'hit', value: 'water' }] },
      ] as never),
    ])
    const page = await mountAt('/search/?q=water')

    const link = page.find('tbody a')
    expect(link.text()).toBe('Snow water data')
    expect(link.findAll('mark').map((mark) => mark.text())).toEqual(['water'])
  })

  it('never turns the text of a result into markup', async () => {
    const encoded = '&lt;img src=x onerror=alert(1)&gt;'
    respondWith([
      raw('a1', {
        name: encoded,
        description: '<img src=y onerror=alert(2)> Abstract',
        creator: [{ name: encoded }],
      }),
    ])
    const page = await mountAt('/search/?q=x')
    await page.find('tbody tr.v-data-table__tr button').trigger('click')
    await flushPromises()

    expect(page.find('tbody a').text()).toBe('<img src=x onerror=alert(1)>')
    expect(page.find('tbody tr.v-data-table__tr').text()).toContain('<img src=x onerror=alert(1)>')
    expect(document.body.querySelector('img[src="x"]')).toBeNull()
    expect(document.body.querySelector('img[src="y"]')).toBeNull()
    expect(page.text()).toContain('Abstract')
  })

  it('shows the details of a result when it is expanded', async () => {
    respondWith([
      raw('a1', {
        contributor: [{ name: 'Lee, K.' }],
        funding: [{ funder: { name: 'NSF' } }],
        viewCount: 42,
        temporalCoverage: { startDate: '2000-01-01T12:00:00', endDate: '2010-12-31T12:00:00' },
      }),
    ])
    const page = await mountAt('/search/?q=x')
    expect(page.text()).not.toContain('Abstract')

    await page.find('tbody tr.v-data-table__tr button').trigger('click')
    await flushPromises()

    const text = page.text()
    expect(text).toContain('Abstract')
    expect(text).toContain('Description of a1')
    expect(text).toContain('Author(s): Author a1')
    expect(text).toContain('Contributors: Lee, K.')
    expect(text).toContain('hydrology')
    expect(text).toContain('Funded by: NSF')
    expect(text).toContain('Views: 42')
    expect(text).toContain('Date published: 2/02/2021')
    expect(text).toContain('Temporal Coverage: 1/01/2000 - 12/31/2010')
  })
})

describe('the spatial coverage', () => {
  const coverage = {
    '@type': 'Place',
    geo: { '@type': 'GeoShape', box: '35.0 -114.5 43.0 -105.5' },
  }

  it('shows a map when a result with a spatial coverage is expanded', async () => {
    respondWith([raw('a1', { spatialCoverage: coverage })])
    const page = await mountAt('/search/?q=x')
    expect(page.find('[aria-label="Contains Spatial Coverage"]').exists()).toBe(true)
    expect(page.find('.leaflet-container').exists()).toBe(false)

    await page.find('tbody tr.v-data-table__tr button').trigger('click')
    await flushPromises()

    expect(page.find('.leaflet-container').exists()).toBe(true)
  })

  it('shows no map and no icon for a result without a spatial coverage', async () => {
    respondWith([raw('a1')])
    const page = await mountAt('/search/?q=x')
    await page.find('tbody tr.v-data-table__tr button').trigger('click')
    await flushPromises()

    expect(page.find('[aria-label="Contains Spatial Coverage"]').exists()).toBe(false)
    expect(page.find('.leaflet-container').exists()).toBe(false)
  })
})

describe('searching again', () => {
  it('shows a message and no results when the search fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('network'))
    const page = await mountAt('/search/?q=x')

    expect(document.body.textContent).toContain('Failed to perform search')
    expect(page.text()).toContain('No results found.')
  })

  it('goes to the typed term when enter is pressed', async () => {
    const page = await mountAt('/search/?q=x&sortBy=name&order=asc')
    const box = page.find('.results-content input[type="text"]')
    await box.setValue('snow')
    await box.trigger('keydown.enter')

    await vi.waitFor(() => expect(router.currentRoute.value.query.q).toBe('snow'))
    await flushPromises()
    expect(router.currentRoute.value.query.sortBy).toBe('name')
    expect(searchRequests().at(-1)?.searchParams.get('term')).toBe('snow')
  })

  it('sorts by a column when its header is clicked', async () => {
    const page = await mountAt('/search/?q=x&sortBy=datePublished&order=desc')
    const title = page.findAll('th').find((th) => th.text() === 'Title')
    await title!.trigger('click')

    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toMatchObject({ sortBy: 'name', order: 'asc' }),
    )
    await flushPromises()
    expect(searchRequests().at(-1)?.searchParams.get('sortBy')).toBe('name')
  })

  it('sorts by relevance, most relevant first, when no sort is given', async () => {
    const page = await mountAt('/search/?q=x')
    const box = page.find('.results-content input[type="text"]')
    await box.setValue('snow')
    await box.trigger('keydown.enter')

    await vi.waitFor(() => expect(router.currentRoute.value.query.q).toBe('snow'))
    expect(router.currentRoute.value.query).toMatchObject({ sortBy: 'relevance', order: 'desc' })
  })

  it('uses descending order when relevance is chosen in the sort menu', async () => {
    const page = await mountAt('/search/?q=x&sortBy=name&order=asc')
    await page.find('.v-select .v-field').trigger('mousedown')
    await flushPromises()
    const relevance = [...document.body.querySelectorAll('.v-list-item')].find(
      (item) => item.textContent?.trim() === 'Relevance',
    )
    ;(relevance as HTMLElement).click()

    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toMatchObject({ sortBy: 'relevance', order: 'desc' }),
    )
  })

  it('shows a chip for an active filter, and removes the filter when it is closed', async () => {
    const page = await mountAt('/search/?q=x&a=Published&py=2015&py=2020')

    const chips = page.findAll('.v-chip').map((chip) => chip.text())
    expect(chips).toContain('Availability: Published')
    expect(chips).toContain('Publication year: 2015 to 2020')

    const chip = page.findAll('.v-chip').find((c) => c.text().startsWith('Availability'))
    await chip!.find('.v-chip__close').trigger('click')

    await vi.waitFor(() => expect(router.currentRoute.value.query.a).toBeUndefined())
    await flushPromises()
    expect(router.currentRoute.value.query.a).toBeUndefined()
    expect(router.currentRoute.value.query.py).toEqual(['2015', '2020'])
    expect(searchRequests().at(-1)?.searchParams.has('creativeWorkStatus')).toBe(false)
  })
})

describe('more results', () => {
  const fullPage = Array.from({ length: 20 }, (_, i) => raw(`p1-${i}`))

  /** The empty element after the table, which reports when the end of the list is visible. */
  function endMarker(page: VueWrapper) {
    return page.find('.results-content > div:not([class])').element
  }

  it('asks for the next page when the end of the list comes into view', async () => {
    respondWith(fullPage)
    const page = await mountAt('/search/?q=x')
    expect(searchRequests()).toHaveLength(1)

    respondWith([raw('p2-0')])
    showElement(endMarker(page))
    await flushPromises()

    expect(searchRequests()).toHaveLength(2)
    expect(searchRequests()[1].searchParams.get('paginationToken')).toBe('token-p1-19')
    expect(searchRequests()[1].searchParams.get('pageNumber')).toBe('2')
    expect(page.findAll('tbody tr.v-data-table__tr')).toHaveLength(21)
    expect(page.text()).toContain('End of results.')
  })

  it('says so when more results cannot be loaded', async () => {
    respondWith(fullPage)
    const page = await mountAt('/search/?q=x')

    fetchMock.mockRejectedValue(new TypeError('network'))
    showElement(endMarker(page))
    await flushPromises()

    expect(document.body.textContent).toContain('Failed to load more results')
    expect(page.findAll('tbody tr.v-data-table__tr')).toHaveLength(20)
  })

  it('does not ask for more when the first page was not full', async () => {
    respondWith([raw('a1')])
    const page = await mountAt('/search/?q=x')

    expect(page.text()).toContain('End of results.')
    showElement(endMarker(page))
    await flushPromises()
    expect(searchRequests()).toHaveLength(1)
  })
})
