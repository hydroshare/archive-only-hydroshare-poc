import { afterEach, describe, expect, it, vi } from 'vitest'
import { useResource } from '../src/composables/useResource'
import type { Storage, StoredEntry } from '../src/storage'

const ID = '582060f00f6b443bb26e896426d9f62a'

const entries: StoredEntry[] = [{ name: 'a.csv', isUploaded: true, file: null, uploadedSize: 1 }]

function fakeStorage(overrides: Partial<Storage> = {}): Storage {
  return {
    fetchMetadata: vi
      .fn()
      .mockResolvedValue({ zone: 'resource', metadata: { name: 'A resource' } }),
    listFiles: vi.fn().mockResolvedValue(entries),
    ...overrides,
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useResource', () => {
  it('starts loading', () => {
    expect(useResource(fakeStorage()).status.value).toBe('loading')
  })

  it('loads the metadata and then the files from the bucket the metadata was found in', async () => {
    const storage = fakeStorage()
    const state = useResource(storage)

    await state.load(ID)

    expect(storage.fetchMetadata).toHaveBeenCalledWith(ID, undefined)
    expect(storage.listFiles).toHaveBeenCalledWith('resource', ID)
    expect(state.status.value).toBe('ready')
    expect(state.zone.value).toBe('resource')
    expect(state.resource.value).toEqual({ name: 'A resource' })
    expect(state.files.value).toEqual(entries)
    expect(state.filesLoading.value).toBe(false)
    expect(state.filesError.value).toBeNull()
  })

  it('does not list the files of a collection, which has none', async () => {
    const storage = fakeStorage({
      fetchMetadata: vi.fn().mockResolvedValue({
        zone: 'resource',
        metadata: { name: 'A collection', content_types: ['CollectionResource'] },
      }),
    })
    const state = useResource(storage)

    await state.load(ID)

    expect(state.status.value).toBe('ready')
    expect(storage.listFiles).not.toHaveBeenCalled()
    expect(state.files.value).toEqual([])
    expect(state.filesLoading.value).toBe(false)
    expect(state.filesError.value).toBeNull()
  })

  it('passes the preferred bucket on', async () => {
    const storage = fakeStorage()
    await useResource(storage).load(ID, 'published')
    expect(storage.fetchMetadata).toHaveBeenCalledWith(ID, 'published')
  })

  it('shows the resource as soon as the metadata arrives, while the files load', async () => {
    const files = deferred<StoredEntry[]>()
    const state = useResource(fakeStorage({ listFiles: vi.fn().mockReturnValue(files.promise) }))

    const loading = state.load(ID)
    await vi.waitFor(() => expect(state.status.value).toBe('ready'))
    expect(state.filesLoading.value).toBe(true)
    expect(state.files.value).toEqual([])

    files.resolve(entries)
    await loading
    expect(state.filesLoading.value).toBe(false)
    expect(state.files.value).toEqual(entries)
  })

  it('is not-found when neither bucket has the metadata', async () => {
    const storage = fakeStorage({ fetchMetadata: vi.fn().mockResolvedValue(null) })
    const state = useResource(storage)

    await state.load(ID)

    expect(state.status.value).toBe('not-found')
    expect(state.resource.value).toBeNull()
    expect(storage.listFiles).not.toHaveBeenCalled()
  })

  it('is an error when the metadata cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const state = useResource(
      fakeStorage({ fetchMetadata: vi.fn().mockRejectedValue(new Error('boom')) }),
    )

    await state.load(ID)

    expect(state.status.value).toBe('error')
    expect(state.error.value).toBe('The resource could not be loaded.')
  })

  it.each([[null], [[]], ['text'], [42]])(
    'is an error when the metadata is %j',
    async (metadata) => {
      const state = useResource(
        fakeStorage({ fetchMetadata: vi.fn().mockResolvedValue({ zone: 'resource', metadata }) }),
      )
      await state.load(ID)
      expect(state.status.value).toBe('error')
      expect(state.error.value).toContain('expected format')
    },
  )

  it('keeps the resource and reports an error when only the file list fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const state = useResource(
      fakeStorage({ listFiles: vi.fn().mockRejectedValue(new Error('boom')) }),
    )

    await state.load(ID)

    expect(state.status.value).toBe('ready')
    expect(state.resource.value).toEqual({ name: 'A resource' })
    expect(state.files.value).toEqual([])
    expect(state.filesError.value).toBe('The files could not be loaded.')
    expect(state.filesLoading.value).toBe(false)
  })

  it('is an error when storage is not configured', async () => {
    const state = useResource(null)
    await state.load(ID)
    expect(state.status.value).toBe('error')
    expect(state.error.value).toContain('not configured')
  })

  it('clears the previous resource when another one is loaded', async () => {
    const fetchMetadata = vi
      .fn()
      .mockResolvedValueOnce({ zone: 'resource', metadata: { name: 'First' } })
      .mockResolvedValueOnce(null)
    const state = useResource(fakeStorage({ fetchMetadata }))

    await state.load(ID)
    expect(state.files.value).toEqual(entries)

    await state.load('other')
    expect(state.status.value).toBe('not-found')
    expect(state.resource.value).toBeNull()
    expect(state.zone.value).toBeNull()
    expect(state.files.value).toEqual([])
  })

  it('ignores a slow load that has been replaced by a newer one', async () => {
    const slow = deferred<{ zone: 'resource'; metadata: unknown }>()
    const fetchMetadata = vi
      .fn()
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce({ zone: 'published', metadata: { name: 'Newer' } })
    const state = useResource(fakeStorage({ fetchMetadata }))

    const first = state.load('first')
    await state.load('second')
    slow.resolve({ zone: 'resource', metadata: { name: 'Older' } })
    await first

    expect(state.resource.value).toEqual({ name: 'Newer' })
    expect(state.zone.value).toBe('published')
  })
})
