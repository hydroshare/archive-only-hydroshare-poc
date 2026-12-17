// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// discovery-atlas/frontend/src/util.ts, develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

import type { IResult, ISearchParams, ITypeaheadParams } from './types'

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

/** The text of an HTML fragment. The fragment is parsed without running anything in it. */
export function htmlToText(html: string): string {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent ?? ''
}

export interface IMarkPart {
  text: string
  mark: boolean
}

/** Splits `text` so that every occurrence of any of the `hits` (case sensitive) is marked. */
export function markHits(text: string, hits: string[]): IMarkPart[] {
  const ranges: [number, number][] = []
  for (const hit of new Set(hits)) {
    if (!hit) {
      continue
    }
    for (let i = text.indexOf(hit); i >= 0; i = text.indexOf(hit, i + hit.length)) {
      ranges.push([i, i + hit.length])
    }
  }

  // Merge overlapping occurrences.
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1])
  const merged: [number, number][] = []
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1]
    if (last && start <= last[1]) {
      last[1] = Math.max(last[1], end)
    } else {
      merged.push([start, end])
    }
  }

  const parts: IMarkPart[] = []
  let position = 0
  for (const [start, end] of merged) {
    parts.push({ text: text.slice(position, start), mark: false })
    parts.push({ text: text.slice(start, end), mark: true })
    position = end
  }
  parts.push({ text: text.slice(position), mark: false })
  return parts.filter((part) => part.text)
}

/** The hit texts of the highlights whose path is one of `paths`. */
export function getHits(highlights: IResult['highlights'], paths: string[]): string[] {
  return highlights
    .filter((highlight) => paths.includes(highlight.path))
    .flatMap((highlight) => highlight.texts.filter((t) => t.type === 'hit').map((t) => t.value))
}
