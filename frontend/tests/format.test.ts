import { describe, expect, it } from 'vitest'
import { getStatusColor, parseDate } from '../src/resource/format'

describe('getStatusColor', () => {
  it.each([
    ['Private', '#d9534f'],
    ['Discoverable', '#f0ad4e'],
    ['Public', '#5cb85c'],
    ['Published', '#4bb5c1'],
    ['published', '#4bb5c1'],
  ])('%s', (status, color) => {
    expect(getStatusColor(status)).toBe(color)
  })

  it.each([[undefined], [null], [''], ['draft']])('falls back to grey for %s', (status) => {
    expect(getStatusColor(status)).toBe('grey-darken-1')
  })
})

describe('parseDate', () => {
  it('formats a date as a long date', () => {
    expect(parseDate('2021-05-20T12:00:00')).toBe('May 20, 2021')
  })

  it.each([[undefined], [null], ['']])('returns an empty string for %s', (value) => {
    expect(parseDate(value)).toBe('')
  })

  it('returns the raw text when it is not a date', () => {
    expect(parseDate('sometime')).toBe('sometime')
  })
})
