// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// `getStatusColor` and `parseDate` of discovery-atlas/frontend/src/components/landing-page/shared.ts,
// 6016-dedicated-landing-page 670ce676d.

/**
 * The URL when it is an absolute http or https address, otherwise null. URLs in the metadata are typed
 * in by users, so anything else (for example `javascript:`) must not be used as a link.
 */
export function safeUrl(url: string | null | undefined): string | null {
  const value = (url ?? '').trim()
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

/** Sharing status chip color. */
export function getStatusColor(status?: string | null): string {
  switch ((status || '').toLowerCase()) {
    case 'private':
      return '#d9534f'
    case 'discoverable':
      return '#f0ad4e'
    case 'public':
      return '#5cb85c'
    case 'published':
      return '#4bb5c1'
    default:
      return 'grey-darken-1'
  }
}

/**
 * Long-form date for display, for example "July 23, 2026". Returns "" for a missing value and the
 * raw string for one that cannot be parsed.
 */
export function parseDate(value?: string | null): string {
  if (!value) {
    return ''
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return parsed.toLocaleString('default', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}
