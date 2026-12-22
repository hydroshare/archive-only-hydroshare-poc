import { describe, expect, it, vi } from 'vitest'
import { loadConfig } from '../src/config'

function fakeFetch(body: unknown, init: { ok?: boolean; status?: number } = {}) {
  return vi.fn().mockResolvedValue({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: () => Promise.resolve(body),
  }) as unknown as typeof fetch
}

describe('loadConfig', () => {
  it('returns the app name from /config.json', async () => {
    const fetchFn = fakeFetch({ appName: 'Test App' })
    await expect(loadConfig(fetchFn)).resolves.toEqual({ appName: 'Test App' })
    expect(fetchFn).toHaveBeenCalledWith('/config.json')
  })

  it('returns the storage settings when the service sends them', async () => {
    const storage = {
      endpointUrl: 'https://storage.googleapis.com',
      bucketResource: 'res',
      bucketPublished: 'pub',
      accessKeyId: 'id',
      secretAccessKey: 'secret',
    }
    await expect(loadConfig(fakeFetch({ appName: 'Test App', storage }))).resolves.toEqual({
      appName: 'Test App',
      storage,
    })
  })

  it('rejects on a non-OK response', async () => {
    await expect(loadConfig(fakeFetch({}, { ok: false, status: 500 }))).rejects.toThrow('HTTP 500')
  })
})
