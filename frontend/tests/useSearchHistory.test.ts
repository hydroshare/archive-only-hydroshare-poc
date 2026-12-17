import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EnumHistoryTypes } from '../src/types'

beforeEach(() => {
  localStorage.clear()
  vi.resetModules()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

async function load() {
  return (await import('../src/composables/useSearchHistory')).useSearchHistory()
}

function keys(hints: { key: string }[]) {
  return hints.map((h) => h.key)
}

describe('useSearchHistory', () => {
  it('returns hints of one type, newest first', async () => {
    const history = await load()
    history.log('first', EnumHistoryTypes.TERM)
    vi.advanceTimersByTime(10)
    history.log('smith', EnumHistoryTypes.CREATOR)
    vi.advanceTimersByTime(10)
    history.log('second', EnumHistoryTypes.TERM)

    expect(keys(history.searchHints('', EnumHistoryTypes.TERM))).toEqual(['second', 'first'])
    expect(keys(history.searchHints('', EnumHistoryTypes.CREATOR))).toEqual(['smith'])
  })

  it('returns at most ten hints when there is no text', async () => {
    const history = await load()
    for (let i = 0; i < 12; i++) {
      history.log(`term ${i}`, EnumHistoryTypes.TERM)
      vi.advanceTimersByTime(1)
    }
    const hints = history.searchHints('   ', EnumHistoryTypes.TERM)
    expect(hints).toHaveLength(10)
    expect(hints[0].key).toBe('term 11')
  })

  it('matches text case-insensitively and excludes exact matches', async () => {
    const history = await load()
    history.log('Snow Water', EnumHistoryTypes.TERM)
    history.log('snow', EnumHistoryTypes.TERM)
    history.log('rain', EnumHistoryTypes.TERM)

    expect(keys(history.searchHints('SNOW', EnumHistoryTypes.TERM))).toEqual(['Snow Water'])
    expect(history.searchHints('xyz', EnumHistoryTypes.TERM)).toEqual([])
  })

  it('keeps the same text separately for each type', async () => {
    const history = await load()
    history.log('streamflow', EnumHistoryTypes.TERM)
    history.log('streamflow', EnumHistoryTypes.SUBJECT)

    expect(keys(history.searchHints('', EnumHistoryTypes.TERM))).toEqual(['streamflow'])
    expect(keys(history.searchHints('', EnumHistoryTypes.SUBJECT))).toEqual(['streamflow'])
  })

  it('moves a repeated value of the same type to the newest without duplicating it', async () => {
    const history = await load()
    history.log('a', EnumHistoryTypes.TERM)
    vi.advanceTimersByTime(10)
    history.log('b', EnumHistoryTypes.TERM)
    vi.advanceTimersByTime(10)
    history.log('a', EnumHistoryTypes.TERM)

    expect(keys(history.searchHints('', EnumHistoryTypes.TERM))).toEqual(['a', 'b'])
  })

  it('deletes a hint of one type only', async () => {
    const history = await load()
    history.log('a', EnumHistoryTypes.TERM)
    history.log('a', EnumHistoryTypes.SUBJECT)
    history.log('b', EnumHistoryTypes.TERM)
    history.deleteHint('a', EnumHistoryTypes.TERM)

    expect(keys(history.searchHints('', EnumHistoryTypes.TERM))).toEqual(['b'])
    expect(keys(history.searchHints('', EnumHistoryTypes.SUBJECT))).toEqual(['a'])
  })

  it('remembers the history in a new session', async () => {
    const first = await load()
    first.log('kept', EnumHistoryTypes.FUNDER)

    vi.resetModules()
    const second = await load()
    expect(keys(second.searchHints('', EnumHistoryTypes.FUNDER))).toEqual(['kept'])
  })

  it('repairs stored entries: unknown types become terms and entries without a key are dropped', async () => {
    localStorage.setItem(
      'slim-hydroshare:searchHistory',
      JSON.stringify([
        { key: 'old entry', date: 5 },
        { key: 'bad type', type: 'nonsense', date: 6 },
        { type: 'term', date: 7 },
        null,
      ]),
    )
    const history = await load()
    expect(keys(history.searchHints('', EnumHistoryTypes.TERM))).toEqual(['bad type', 'old entry'])
  })

  it('ignores stored data that is not a list', async () => {
    localStorage.setItem('slim-hydroshare:searchHistory', '{"a":1}')
    const history = await load()
    expect(history.searchHints('', EnumHistoryTypes.TERM)).toEqual([])
  })
})
