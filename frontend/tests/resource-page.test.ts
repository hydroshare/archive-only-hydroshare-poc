import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, type Router } from 'vue-router'
import ResourcePage from '../src/components/resource/resource-page.vue'
import { configKey, type AppConfig } from '../src/config'
import { useToc } from '../src/composables/useToc'
import { createAppVuetify } from '../src/plugins/vuetify'
import { createAppRouter } from '../src/router'
import type { Storage, StoredEntry } from '../src/storage'

const createStorage = vi.hoisted(() => vi.fn())
vi.mock('../src/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/storage')>()),
  createStorage,
}))

const ID = '582060f00f6b443bb26e896426d9f62a'
const NEWER = 'ffffffffffffffffffffffffffffffff'

const config: AppConfig = {
  appName: 'Test App',
  storage: {
    endpointUrl: 'https://storage.example.com',
    bucketResource: 'res',
    bucketPublished: 'pub',
    accessKeyId: 'id',
    secretAccessKey: 'secret',
  },
}

/** A trimmed copy of a real public resource's dataset_metadata.json. */
const metadata = {
  '@type': 'ScientificDataset',
  additionalType: null,
  content_types: ['GeoRasterLogicalFile', 'CompositeResource'],
  name: 'Great Salt Lake Bathymetry',
  description: 'Digital Elevation Model for the Great Salt Lake, lake bed bathymetry.',
  creator: [
    {
      '@type': 'Person',
      email: 'dtarb@usu.edu',
      identifier: null,
      affiliation: {
        '@type': 'Organization',
        url: null,
        address: null,
        name: 'Utah State University',
      },
      name: 'David Tarboton',
    },
  ],
  keywords: ['Bathymetry', 'Great Salt Lake'],
  license: {
    name: 'This resource is shared under the Creative Commons Attribution CC BY.',
    url: 'http://creativecommons.org/licenses/by/4.0/',
  },
  publisher: null,
  inLanguage: 'eng',
  version: null,
  creativeWorkStatus: { name: 'Public', description: 'The resource is publicly accessible' },
  funding: [
    {
      name: 'Great Salt Lake Grant',
      identifier: 'ABC-123',
      description: null,
      funder: { name: 'National Science Foundation', url: 'https://www.nsf.gov/', address: null },
    },
  ],
  temporalCoverage: { startDate: '2000-01-01T00:00:00', endDate: '2010-12-31T00:00:00' },
  spatialCoverage: {
    name: 'Great Salt Lake',
    geo: { '@type': 'GeoShape', box: '41.87 -111.76 40.27 -114.23' },
  },
  hasPart: [],
  isPartOf: [
    {
      name: null,
      description: 'Collection of Great Salt Lake Data',
      url: 'http://www.hydroshare.org/resource/b6c4fcad40c64c4cb4dd7d4a25d0db6e',
    },
  ],
  relation: [
    {
      name: 'The content of this resource references',
      description: 'Baskin, R. L., (2005), Calculation of Area and Volume',
      url: 'http://pubs.water.usgs.gov/ofr20051327',
    },
    {
      name: 'This resource has been replaced by a newer version',
      description: null,
      url: `https://doi.org/10.4211/hs.${NEWER}`,
    },
  ],
  citation: ['Tarboton, D., Merck, M. (2026). Great Salt Lake Bathymetry, HydroShare'],
  viewCount: 11536,
  dateCreated: '2017-10-28T12:12:26+00:00',
  dateModified: '2026-03-13T12:57:03+00:00',
  datePublished: null,
}

const files: StoredEntry[] = [
  { name: 'depth.tif', isUploaded: true, file: null, uploadedSize: 1500 },
  { name: 'notes.txt', isUploaded: true, file: null, uploadedSize: 500 },
]

function fakeStorage(overrides: Partial<Storage> = {}): Storage {
  return {
    fetchMetadata: vi.fn().mockResolvedValue({ zone: 'resource', metadata }),
    listFiles: vi.fn().mockResolvedValue(files),
    ...overrides,
  }
}

let wrapper: VueWrapper | undefined
let router: Router

async function mountPage(storage: Storage | null, appConfig: AppConfig = config) {
  createStorage.mockReturnValue(storage)
  router = createAppRouter(createMemoryHistory())
  await router.push(`/resource/${ID}`)
  await router.isReady()
  wrapper = mount(ResourcePage, {
    props: { resourceId: ID },
    attachTo: document.body,
    global: {
      plugins: [router, createAppVuetify()],
      provide: { [configKey as symbol]: appConfig },
      stubs: { SpatialCoverageMap: true },
    },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  createStorage.mockReset()
  vi.restoreAllMocks()
  useToc().clearToc()
})

describe('ResourcePage', () => {
  it('shows what is in the metadata file', async () => {
    const page = await mountPage(fakeStorage())
    const text = page.text()

    expect(page.find('h1').text()).toBe('Great Salt Lake Bathymetry')
    expect(text).toContain('Public')
    expect(text).toContain('David Tarboton')
    expect(text).toContain('eng')
    expect(text).toContain('October 28, 2017')
    expect(text).toContain('March 13, 2026')
    expect(text).toContain('Digital Elevation Model')
    expect(text).toContain('Bathymetry')
    expect(text).toContain('Great Salt Lake Grant')
    expect(text).toContain('Award number: ABC-123')
    expect(text).toContain('Start Date')
    expect(text).toContain('January 1, 2000')
    expect(text).toContain('Tarboton, D., Merck, M. (2026)')
    expect(text).toContain('Creative Commons Attribution CC BY')
    expect(page.find('#license img').attributes('src')).toBe('/img/cc-badges/CC-BY.png')
  })

  it('shows the resource type, read from content_types, next to the status', async () => {
    const page = await mountPage(fakeStorage())
    const icon = page.find('#overview img')
    expect(icon.attributes('src')).toBe('/img/composite48x48.png')
    expect(icon.attributes('alt')).toBe('Composite Resource')
  })

  it('shows no resource type icon when the type is not known', async () => {
    const page = await mountPage(
      fakeStorage({
        fetchMetadata: vi.fn().mockResolvedValue({
          zone: 'resource',
          metadata: { ...metadata, content_types: ['SomethingNew'] },
        }),
      }),
    )
    expect(page.find('#overview img').exists()).toBe(false)
  })

  it('names the box limits north, east, south and west', async () => {
    const page = await mountPage(fakeStorage())
    await page.find('#spatial .v-expansion-panel-title').trigger('click')
    await flushPromises()

    const text = page.find('#spatial').text()
    expect(text).toContain('Great Salt Lake')
    expect(text).toMatch(/North Latitude:\s*41\.87°/)
    expect(text).toMatch(/East Longitude:\s*-111\.76°/)
    expect(text).toMatch(/South Latitude:\s*40\.27°/)
    expect(text).toMatch(/West Longitude:\s*-114\.23°/)
  })

  it('lists the relations, with each relation described', async () => {
    const page = await mountPage(fakeStorage())
    const rows = page.findAll('#related tr').map((row) => row.text())

    expect(
      rows.some(
        (row) =>
          row.startsWith('The content of this resource references') &&
          row.includes('Baskin, R. L.') &&
          row.includes('http://pubs.water.usgs.gov/ofr20051327'),
      ),
    ).toBe(true)
  })

  describe('collections', () => {
    const MEMBER = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
    const OTHER = '0123456789abcdef0123456789abcdef'

    async function mountWith(extra: Record<string, unknown>) {
      return mountPage(
        fakeStorage({
          fetchMetadata: vi
            .fn()
            .mockResolvedValue({ zone: 'resource', metadata: { ...metadata, ...extra } }),
        }),
      )
    }

    it('lists the collections the resource belongs to, as citations that link to their pages', async () => {
      const page = await mountPage(fakeStorage())
      const section = page.find('#collections')

      expect(section.find('.section-heading').text()).toBe(
        'This resource belongs to the following collections',
      )
      const link = section.find('tr a')
      expect(link.text()).toBe('Collection of Great Salt Lake Data')
      expect(link.attributes('href')).toBe('/resource/b6c4fcad40c64c4cb4dd7d4a25d0db6e')
      expect(page.find('#collection-contents').exists()).toBe(false)
    })

    it('shows no content section or file explorer for a collection, and does not list files', async () => {
      const storage = fakeStorage({
        fetchMetadata: vi.fn().mockResolvedValue({
          zone: 'resource',
          metadata: {
            ...metadata,
            content_types: ['CollectionResource'],
            isPartOf: [],
            hasPart: [
              {
                description: 'First (2020). A member, HydroShare',
                url: `http://www.hydroshare.org/resource/${MEMBER}`,
              },
            ],
          },
        }),
      })
      const page = await mountPage(storage)

      expect(page.find('#content').exists()).toBe(false)
      expect(page.find('#fileExplorer').exists()).toBe(false)
      expect(page.find('#overview img').attributes('src')).toBe('/img/collection48x48.png')
      expect(page.text()).not.toContain('Resource Size:')
      expect(storage.listFiles).not.toHaveBeenCalled()
      expect(page.find('#collection-contents').exists()).toBe(true)
      const toc = useToc().items.value.map((item) => item.to)
      expect(toc).not.toContain('#content')
      expect(toc).not.toContain('#fileExplorer')
      expect(toc).toContain('#collection-contents')
    })

    it('still shows the file explorer for a resource that is not a collection', async () => {
      const page = await mountPage(fakeStorage())
      expect(page.find('#content').exists()).toBe(true)
      expect(page.find('#fileExplorer').exists()).toBe(true)
    })

    it('lists the contents of a collection under their own heading', async () => {
      const page = await mountWith({
        isPartOf: [],
        hasPart: [
          {
            description: 'First (2020). A member, HydroShare',
            url: `http://www.hydroshare.org/resource/${MEMBER}`,
          },
          {
            description: 'Second (2021). Another member, HydroShare',
            url: `https://doi.org/10.4211/hs.${OTHER}`,
          },
        ],
      })
      const section = page.find('#collection-contents')

      expect(section.find('.section-heading').text()).toBe('Collection contents')
      const links = section.findAll('tr a')
      expect(links.map((link) => link.text())).toEqual([
        'First (2020). A member, HydroShare',
        'Second (2021). Another member, HydroShare',
      ])
      expect(links.map((link) => link.attributes('href'))).toEqual([
        `/resource/${MEMBER}`,
        `/resource/${OTHER}`,
      ])
      expect(page.find('#collections').exists()).toBe(false)
    })

    it('shows both tables for a collection that is itself in another collection', async () => {
      const page = await mountWith({
        hasPart: [{ description: 'A member', url: `http://www.hydroshare.org/resource/${MEMBER}` }],
      })
      expect(page.find('#collections').exists()).toBe(true)
      expect(page.find('#collection-contents').exists()).toBe(true)
    })

    it('does not repeat collections in the related resources table', async () => {
      const page = await mountWith({
        hasPart: [{ description: 'A member', url: `http://www.hydroshare.org/resource/${MEMBER}` }],
      })
      const related = page.find('#related').text()
      expect(related).not.toContain('Is part of')
      expect(related).not.toContain('Has part')
      expect(related).not.toContain('Collection of Great Salt Lake Data')
      expect(related).not.toContain('A member')
    })

    it('drops the related resources section when only collections are left', async () => {
      const page = await mountWith({ relation: [], subjectOf: [] })
      expect(page.find('#related').exists()).toBe(false)
      expect(page.find('#collections').exists()).toBe(true)
    })

    it('links an address that is not a HydroShare resource, and shows the URL when there is no citation', async () => {
      const page = await mountWith({
        isPartOf: [
          { description: 'An outside collection', url: 'https://example.org/collection' },
          { description: null, url: 'https://example.org/no-citation' },
        ],
      })
      const links = page.findAll('#collections tr a')
      expect(links.map((link) => link.text())).toEqual([
        'An outside collection',
        'https://example.org/no-citation',
      ])
      expect(links.map((link) => link.attributes('href'))).toEqual([
        'https://example.org/collection',
        'https://example.org/no-citation',
      ])
    })

    it('shows a citation without a link when there is no usable address', async () => {
      const page = await mountWith({
        isPartOf: [
          { description: 'No address', url: null },
          { description: 'Unsafe address', url: 'javascript:alert(1)' },
        ],
      })
      expect(page.findAll('#collections tr a')).toHaveLength(0)
      expect(page.find('#collections').text()).toContain('No address')
      expect(page.find('#collections').text()).toContain('Unsafe address')
    })
  })

  it('links the newer version, given as a DOI, to its page in this app', async () => {
    const page = await mountPage(fakeStorage())
    const alert = page.find('.v-alert')

    expect(alert.text().replace(/\s+/g, ' ')).toContain(
      'A newer version of this resource is available that replaces this version.',
    )
    expect(alert.find('a').attributes('href')).toBe(`/resource/${NEWER}`)
  })

  it('has no edit, delete, share, download or preview controls and no view counts', async () => {
    const page = await mountPage(fakeStorage())
    const text = page.text()

    for (const word of [
      'Edit',
      'Delete',
      'Manage access',
      'Download',
      'Preview',
      'Owners',
      'views',
    ]) {
      expect(text).not.toContain(word)
    }
    expect(text).not.toContain('11,536')
    expect(
      page.findAll('a').some((link) => /download|bag|\.zip/i.test(link.attributes('href') ?? '')),
    ).toBe(false)
  })

  it('shows the resource size from the file list', async () => {
    const page = await mountPage(fakeStorage())
    expect(page.text()).toContain('Resource Size:')
    expect(page.text()).toContain('~2 kB')
  })

  it('shows the files in the file explorer', async () => {
    const page = await mountPage(fakeStorage())
    const explorer = page.find('#fileExplorer')
    expect(explorer.text()).toContain('depth.tif')
    expect(explorer.text()).toContain('notes.txt')
  })

  it('fills in the table of contents from the metadata and clears it when closed', async () => {
    const page = await mountPage(fakeStorage())
    const { items } = useToc()
    expect(items.value.map((item) => item.to)).toEqual([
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
      '#related',
      '#citation',
      '#license',
    ])
    expect(page.find('#overview').exists()).toBe(true)

    page.unmount()
    wrapper = undefined
    expect(items.value).toEqual([])
  })

  it('reads the resource named by the page and asks storage for it', async () => {
    const storage = fakeStorage()
    await mountPage(storage)
    expect(storage.fetchMetadata).toHaveBeenCalledWith(ID, undefined)
    expect(storage.listFiles).toHaveBeenCalledWith('resource', ID)
  })

  describe('when a file does not have everything', () => {
    it('shows a bare resource without the optional sections', async () => {
      const bare = { name: 'Bare resource', creativeWorkStatus: null }
      const page = await mountPage(
        fakeStorage({
          fetchMetadata: vi.fn().mockResolvedValue({ zone: 'published', metadata: bare }),
        }),
      )

      expect(page.find('h1').text()).toBe('Bare resource')
      for (const id of [
        '#description',
        '#subject',
        '#spatial',
        '#temporal',
        '#funding',
        '#collections',
        '#collection-contents',
        '#related',
        '#citation',
        '#license',
      ]) {
        expect(page.find(id).exists()).toBe(false)
      }
      expect(page.find('.v-alert').exists()).toBe(false)
      expect(useToc().items.value.map((item) => item.to)).toEqual([
        '#overview',
        '#details',
        '#content',
        '#fileExplorer',
      ])
    })

    it('says so when the resource has no content files', async () => {
      const page = await mountPage(fakeStorage({ listFiles: vi.fn().mockResolvedValue([]) }))
      expect(page.find('#fileExplorer').text()).toContain('This resource has no content files.')
      expect(page.text()).not.toContain('Resource Size:')
    })

    it('keeps the resource and says so when the files cannot be listed', async () => {
      const page = await mountPage(
        fakeStorage({ listFiles: vi.fn().mockRejectedValue(new Error('boom')) }),
      )
      expect(page.find('h1').text()).toBe('Great Salt Lake Bathymetry')
      expect(page.find('#fileExplorer').text()).toContain('The files could not be loaded.')
    })

    it('does not link an address that is not http or https', async () => {
      const unsafe = {
        name: 'Unsafe links',
        publisher: { name: 'A publisher', url: 'javascript:alert(1)' },
        license: { name: 'My license', url: 'javascript:alert(2)' },
        funding: [{ name: 'Grant', funder: { name: 'Funder', url: 'javascript:alert(3)' } }],
        relation: [{ name: 'References', description: null, url: 'javascript:alert(4)' }],
        creator: [
          { name: 'Someone', affiliation: { name: 'Somewhere', url: 'javascript:alert(5)' } },
        ],
      }
      const page = await mountPage(
        fakeStorage({
          fetchMetadata: vi.fn().mockResolvedValue({ zone: 'resource', metadata: unsafe }),
        }),
      )
      await page.find('.v-expansion-panel-title').trigger('click')
      await flushPromises()

      const hrefs = page.findAll('a').map((link) => link.attributes('href') ?? '')
      expect(hrefs.filter((href) => href.startsWith('javascript:'))).toEqual([])
      expect(page.text()).toContain('A publisher')
      expect(page.text()).toContain('My license')
      expect(page.find('#related').text()).toContain('javascript:alert(4)')
    })
  })

  describe('when the resource cannot be shown', () => {
    it('says the resource could not be found, and links to the search page, when no bucket has it', async () => {
      const page = await mountPage(fakeStorage({ fetchMetadata: vi.fn().mockResolvedValue(null) }))
      expect(page.text()).toContain("We couldn't find this resource.")
      expect(page.text().replace(/\s+/g, ' ')).toContain(
        'Check the URL, or search for it by name or author.',
      )
      expect(page.text()).not.toContain('read-only deployment')
      expect(page.find('.v-empty-state a').attributes('href')).toBe('/search/')
      expect(page.find('.v-empty-state a').text()).toBe('search')
      expect(page.find('h1').exists()).toBe(false)
      expect(useToc().items.value).toEqual([])
    })

    it('says the resource could not be loaded when the metadata cannot be read', async () => {
      const page = await mountPage(
        fakeStorage({ fetchMetadata: vi.fn().mockRejectedValue(new Error('403')) }),
      )
      expect(page.text()).toContain("We couldn't load this resource.")
      expect(page.text()).toContain('The resource could not be loaded.')
    })

    it('says storage is not configured when the service sends no storage settings', async () => {
      const page = await mountPage(null, { appName: 'Test App' })
      expect(page.text()).toContain('Storage is not configured')
    })
  })
})
