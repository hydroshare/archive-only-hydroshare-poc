import { ref, watch, type Ref } from 'vue'

const STORAGE_PREFIX = 'slim-hydroshare:'

/**
 * A ref whose value is kept in localStorage under `slim-hydroshare:<key>`. `parse` receives the
 * stored JSON value and returns the value to use, or `undefined` to reject it. A stored value that
 * is missing, is not valid JSON, or is rejected is replaced by `defaultValue`. Storage failures
 * (private mode, quota) are ignored: the ref then lives in memory only.
 */
export function persistedRef<T>(
  key: string,
  defaultValue: T,
  parse: (stored: unknown) => T | undefined,
): Ref<T> {
  const storageKey = STORAGE_PREFIX + key
  let initial = defaultValue

  try {
    const stored = localStorage.getItem(storageKey)
    if (stored !== null) {
      initial = parse(JSON.parse(stored)) ?? defaultValue
    }
  } catch {
    // Keep the default.
  }

  const state = ref(initial) as Ref<T>

  watch(
    state,
    (value) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(value))
      } catch {
        // Persisting is best effort.
      }
    },
    { deep: true, flush: 'sync' },
  )

  return state
}

export function parseNumberRange(value: unknown): [number, number] | undefined {
  const isRange =
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  return isRange ? (value as [number, number]) : undefined
}

export function parseNumberArray(value: unknown): number[] | undefined {
  const isArray = Array.isArray(value) && value.every((n) => typeof n === 'number')
  return isArray ? (value as number[]) : undefined
}
