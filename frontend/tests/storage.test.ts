import { describe, expect, it, vi } from 'vitest'
import type { StorageConfig } from '../src/config'
import { createStorage, StorageError } from '../src/storage'

const config: StorageConfig = {
  endpointUrl: 'https://storage.example.com',
  bucketResource: 'res-bucket',
  bucketPublished: 'pub-bucket',
  accessKeyId: 'GOOG1EXAMPLEKEY',
  secretAccessKey: 'example-secret',
}

const ID = '582060f00f6b443bb26e896426d9f62a'

function response(status: number, body: string): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => JSON.parse(body),
    text: async () => body,
  } as Response
}

const missing = () => response(404, '<Error><Code>NoSuchKey</Code></Error>')

function listXml(files: [string, number][], folders: string[] = [], next?: string): string {
  const contents = files
    .map(([key, size]) => `<Contents><Key>${key}</Key><Size>${size}</Size></Contents>`)
    .join('')
  const prefixes = folders
    .map((p) => `<CommonPrefixes><Prefix>${p}</Prefix></CommonPrefixes>`)
    .join('')
  const token = next
    ? `<IsTruncated>true</IsTruncated><NextContinuationToken>${next}</NextContinuationToken>`
    : '<IsTruncated>false</IsTruncated>'
  return `<?xml version='1.0' encoding='UTF-8'?><ListBucketResult xmlns='http://doc.s3.amazonaws.com/2006-03-01'>${token}${contents}${prefixes}</ListBucketResult>`
}

function urlOf(fetchMock: ReturnType<typeof vi.fn>, call: number): URL {
  return new URL(fetchMock.mock.calls[call][0] as string)
}

describe('fetchMetadata', () => {
  it('signs a plain GET of the metadata file in the published bucket first', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, '{"name":"Published one"}'))
    const result = await createStorage(config, fetchMock as unknown as typeof fetch).fetchMetadata(
      ID,
    )

    expect(result).toEqual({ zone: 'published', metadata: { name: 'Published one' } })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const url = urlOf(fetchMock, 0)
    expect(url.origin).toBe('https://storage.example.com')
    expect(url.pathname).toBe(`/pub-bucket/${ID}/.hsjsonld/dataset_metadata.json`)
    expect(url.searchParams.get('X-Amz-Signature')).toBeTruthy()
    expect(url.searchParams.get('X-Amz-Credential')).toContain('GOOG1EXAMPLEKEY')
    expect(
      [...url.searchParams.keys()].some(
        (key) => key.toLowerCase().includes('checksum') && key !== 'X-Amz-Content-Sha256',
      ),
    ).toBe(false)
  })

  it('sends only the URL, with no headers, so the browser makes no preflight', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, '{}'))
    await createStorage(config, fetchMock as unknown as typeof fetch).fetchMetadata(ID)
    expect(fetchMock.mock.calls[0]).toHaveLength(1)
    expect(urlOf(fetchMock, 0).searchParams.get('X-Amz-SignedHeaders')).toBe('host')
  })

  it('falls back to the resource bucket on a 404', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(missing())
      .mockResolvedValueOnce(response(200, '{"name":"Private one"}'))
    const result = await createStorage(config, fetchMock as unknown as typeof fetch).fetchMetadata(
      ID,
    )

    expect(result).toEqual({ zone: 'resource', metadata: { name: 'Private one' } })
    expect(urlOf(fetchMock, 0).pathname.startsWith('/pub-bucket/')).toBe(true)
    expect(urlOf(fetchMock, 1).pathname.startsWith('/res-bucket/')).toBe(true)
  })

  it('tries the resource bucket first when it is preferred', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, '{}'))
    const result = await createStorage(config, fetchMock as unknown as typeof fetch).fetchMetadata(
      ID,
      'resource',
    )
    expect(result?.zone).toBe('resource')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(urlOf(fetchMock, 0).pathname.startsWith('/res-bucket/')).toBe(true)
  })

  it('returns null when neither bucket has the file', async () => {
    const fetchMock = vi.fn().mockResolvedValue(missing())
    const result = await createStorage(config, fetchMock as unknown as typeof fetch).fetchMetadata(
      ID,
    )
    expect(result).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('throws, without trying the next bucket, on a failure that is not a 404', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response(403, '<Error><Code>AccessDenied</Code></Error>'))
    const storage = createStorage(config, fetchMock as unknown as typeof fetch)
    await expect(storage.fetchMetadata(ID)).rejects.toMatchObject({
      name: 'StorageError',
      status: 403,
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('throws when the file is not valid JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, 'not json'))
    await expect(
      createStorage(config, fetchMock as unknown as typeof fetch).fetchMetadata(ID),
    ).rejects.toThrow('not valid JSON')
  })

  it('wraps a network failure', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const storage = createStorage(config, fetchMock as unknown as typeof fetch)
    await expect(storage.fetchMetadata(ID)).rejects.toBeInstanceOf(StorageError)
  })
})

describe('listFiles', () => {
  const prefix = `${ID}/data/contents/`

  it('lists one folder level with a signed list request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, listXml([[`${prefix}a.csv`, 12]])))
    const entries = await createStorage(config, fetchMock as unknown as typeof fetch).listFiles(
      'resource',
      ID,
    )

    expect(entries).toEqual([{ name: 'a.csv', isUploaded: true, file: null, uploadedSize: 12 }])
    const url = urlOf(fetchMock, 0)
    expect(url.pathname).toBe('/res-bucket/')
    expect(url.searchParams.get('list-type')).toBe('2')
    expect(url.searchParams.get('prefix')).toBe(prefix)
    expect(url.searchParams.get('delimiter')).toBe('/')
    expect(fetchMock.mock.calls[0]).toHaveLength(1)
  })

  it('lists the published bucket for a published resource', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, listXml([])))
    await createStorage(config, fetchMock as unknown as typeof fetch).listFiles('published', ID)
    expect(urlOf(fetchMock, 0).pathname).toBe('/pub-bucket/')
  })

  it('expands folders recursively, folders before files', async () => {
    const fetchMock = vi.fn(async (input: string) => {
      const prefixParam = new URL(input).searchParams.get('prefix')
      if (prefixParam === prefix) {
        return response(200, listXml([[`${prefix}top.txt`, 1]], [`${prefix}data/`]))
      }
      if (prefixParam === `${prefix}data/`) {
        return response(200, listXml([[`${prefix}data/inner.csv`, 2]], [`${prefix}data/deep/`]))
      }
      return response(200, listXml([[`${prefix}data/deep/leaf.nc`, 3]]))
    })
    const entries = await createStorage(config, fetchMock as unknown as typeof fetch).listFiles(
      'resource',
      ID,
    )

    expect(entries).toEqual([
      {
        name: 'data',
        isUploaded: true,
        children: [
          {
            name: 'deep',
            isUploaded: true,
            children: [{ name: 'leaf.nc', isUploaded: true, file: null, uploadedSize: 3 }],
          },
          { name: 'inner.csv', isUploaded: true, file: null, uploadedSize: 2 },
        ],
      },
      { name: 'top.txt', isUploaded: true, file: null, uploadedSize: 1 },
    ])
  })

  it('hides the files HydroShare writes for its own use and the folder marker object', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response(
        200,
        listXml([
          [prefix, 0],
          [`${prefix}keep.csv`, 5],
          [`${prefix}readme_meta.xml`, 5],
          [`${prefix}Thing_resmap.XML`, 5],
          [`${prefix}hs_user_metadata.json`, 5],
          [`${prefix}.hs_user_metadata.json`, 5],
          [`${prefix}x_schema.json`, 5],
          [`${prefix}x_schema_values.json`, 5],
        ]),
      ),
    )
    const entries = await createStorage(config, fetchMock as unknown as typeof fetch).listFiles(
      'resource',
      ID,
    )
    expect(entries.map((entry) => entry.name)).toEqual(['keep.csv'])
  })

  it('reads every page of a listing', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(200, listXml([[`${prefix}a.txt`, 1]], [], 'TOKEN 1')))
      .mockResolvedValueOnce(response(200, listXml([[`${prefix}b.txt`, 2]])))
    const entries = await createStorage(config, fetchMock as unknown as typeof fetch).listFiles(
      'resource',
      ID,
    )

    expect(entries.map((entry) => entry.name)).toEqual(['a.txt', 'b.txt'])
    expect(urlOf(fetchMock, 0).searchParams.has('continuation-token')).toBe(false)
    expect(urlOf(fetchMock, 1).searchParams.get('continuation-token')).toBe('TOKEN 1')
  })

  it('decodes XML entities in names', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response(200, listXml([[`${prefix}a &amp; b.csv`, 1]])))
    const entries = await createStorage(config, fetchMock as unknown as typeof fetch).listFiles(
      'resource',
      ID,
    )
    expect(entries[0].name).toBe('a & b.csv')
  })

  it('returns an empty list when the resource has no content files', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, listXml([])))
    expect(
      await createStorage(config, fetchMock as unknown as typeof fetch).listFiles('resource', ID),
    ).toEqual([])
  })

  it('throws when a listing request fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(500, 'oops'))
    await expect(
      createStorage(config, fetchMock as unknown as typeof fetch).listFiles('resource', ID),
    ).rejects.toMatchObject({ name: 'StorageError', status: 500 })
  })

  it('throws when the listing is not valid XML', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, '<ListBucketResult><Contents>'))
    await expect(
      createStorage(config, fetchMock as unknown as typeof fetch).listFiles('resource', ID),
    ).rejects.toThrow('not valid XML')
  })
})
