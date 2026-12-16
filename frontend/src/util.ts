// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// discovery-atlas/frontend/src/util.ts, develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

import type { ISearchParams, ITypeaheadParams } from './types'

type QueryParams = ISearchParams | ITypeaheadParams | Record<string, string>

/** Stringifies the non-array values and drops the falsy ones. */
function stringifyPrimitiveParamValues(params: QueryParams): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, value]) => !Array.isArray(value) && !!value)
      .map(([key, value]) => [key, String(value)]),
  )
}

/**
 * Turns the non-empty array values into repeated parameters, for example
 * `{ foo: ['bar', 'baz'] }` gives `'&foo=bar&foo=baz'`.
 */
function stringifyArrayParamValues(params: QueryParams): string {
  return Object.entries(params)
    .filter(([, value]) => Array.isArray(value) && value.length > 0)
    .map(([key, value]) =>
      (value as unknown[]).map((v) => `&${key}=${encodeURIComponent(String(v))}`).join(''),
    )
    .join('')
}

export function getQueryString(params: QueryParams): string {
  const primitiveParams = stringifyPrimitiveParamValues(params)
  const arrayParams = stringifyArrayParamValues(params)
  return `${new URLSearchParams(primitiveParams)}${arrayParams}`
}

export function formatDate(date: string): string {
  return new Date(date).toLocaleDateString('en-us', {
    year: 'numeric',
    month: 'numeric',
    day: '2-digit',
  })
}

/** Orders a range and clips it to `min` and `max`. */
export function clampRange(range: [number, number], min: number, max: number): [number, number] {
  const [start, end] = range[0] > range[1] ? [range[1], range[0]] : range
  return [Math.max(min, start), Math.min(max, end)]
}

export interface IHighlightPart {
  text: string
  bold: boolean
}

/**
 * Splits `title` at the first (case-sensitive) occurrence of `match`, so the occurrence can be shown
 * in bold without building HTML from the text.
 */
export function highlightParts(title: string, match: string | null): IHighlightPart[] {
  const index = match ? title.indexOf(match) : -1
  if (!match || index < 0) {
    return [{ text: title, bold: false }]
  }
  return [
    { text: title.slice(0, index), bold: false },
    { text: match, bold: true },
    { text: title.slice(index + match.length), bold: false },
  ].filter((part) => part.text)
}
