import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

beforeEach(() => {
  localStorage.clear()
  vi.resetModules()
})

async function load() {
  return import('../src/composables/persisted')
}

describe('persistedRef', () => {
  it('uses the default when nothing is stored', async () => {
    const { persistedRef, parseNumberArray } = await load()
    expect(persistedRef('a', [1], parseNumberArray).value).toEqual([1])
  })

  it('writes changes, including nested ones, to localStorage', async () => {
    const { persistedRef, parseNumberArray } = await load()
    const state = persistedRef<number[]>('a', [], parseNumberArray)
    state.value.push(3)
    await nextTick()
    expect(localStorage.getItem('slim-hydroshare:a')).toBe('[3]')
  })

  it('restores a stored value in a new instance', async () => {
    const first = await load()
    first.persistedRef<number[]>('a', [], first.parseNumberArray).value = [4, 5]

    vi.resetModules()
    const second = await load()
    expect(second.persistedRef<number[]>('a', [], second.parseNumberArray).value).toEqual([4, 5])
  })

  it('uses the default for invalid JSON', async () => {
    localStorage.setItem('slim-hydroshare:a', '{not json')
    const { persistedRef, parseNumberArray } = await load()
    expect(persistedRef('a', [1], parseNumberArray).value).toEqual([1])
  })

  it('uses the default when the parser rejects the stored value', async () => {
    localStorage.setItem('slim-hydroshare:a', JSON.stringify(['x']))
    const { persistedRef, parseNumberArray } = await load()
    expect(persistedRef('a', [1], parseNumberArray).value).toEqual([1])
  })

  it('keeps working when storage throws', async () => {
    const { persistedRef, parseNumberArray } = await load()
    const state = persistedRef<number[]>('a', [], parseNumberArray)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    state.value = [9]
    expect(state.value).toEqual([9])
    vi.restoreAllMocks()
  })
})

describe('parseNumberRange', () => {
  it('accepts only two finite numbers', async () => {
    const { parseNumberRange } = await load()
    expect(parseNumberRange([2010, 2020])).toEqual([2010, 2020])
    expect(parseNumberRange([2010])).toBeUndefined()
    expect(parseNumberRange([2010, '2020'])).toBeUndefined()
    expect(parseNumberRange([2010, null])).toBeUndefined()
    expect(parseNumberRange('x')).toBeUndefined()
  })
})
