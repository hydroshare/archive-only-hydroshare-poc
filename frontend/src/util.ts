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
