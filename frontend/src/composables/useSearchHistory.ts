// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// the logic of discovery-atlas/frontend/src/models/search-history.model.ts,
// develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

import { EnumHistoryTypes, type IHint } from '../types'
import { persistedRef } from './persisted'

interface IHistoryEntry {
  key: string
  type: EnumHistoryTypes
  date: number
}

const validTypes: string[] = Object.values(EnumHistoryTypes)

/** Drops entries without a key, and gives an unknown or missing type the term type. */
function parseEntries(stored: unknown): IHistoryEntry[] | undefined {
  if (!Array.isArray(stored)) {
    return undefined
  }
  return (stored as Record<string, unknown>[]).flatMap((entry) => {
    if (!entry || typeof entry.key !== 'string') {
      return []
    }
    return [
      {
        key: entry.key,
        type: validTypes.includes(entry.type as string)
          ? (entry.type as EnumHistoryTypes)
          : EnumHistoryTypes.TERM,
        date: typeof entry.date === 'number' ? entry.date : 0,
      },
    ]
  })
}

const entries = persistedRef<IHistoryEntry[]>('searchHistory', [], parseEntries)

/** Records a search term (or filter value) and offers it back as a hint for the same field. */
export function useSearchHistory() {
  /** Remembers a value for a field. A value already in that field's history moves to the newest. */
  function log(key: string, type: EnumHistoryTypes) {
    const entry = { key, type, date: Date.now() }
    const index = entries.value.findIndex((e) => e.key === key && e.type === type)
    if (index >= 0) {
      entries.value.splice(index, 1, entry)
    } else {
      entries.value.push(entry)
    }
  }

  /**
   * History hints of one type, newest first. With no text, the ten newest. With text, the entries
   * that contain it and are longer than it.
   */
  function searchHints(searchString: string, type: EnumHistoryTypes): IHint[] {
    const text = searchString.trim().toLowerCase()
    const hints = entries.value
      .filter((e) => e.type === type)
      .sort((a, b) => b.date - a.date)
      .map((e) => ({ type: e.type, key: e.key }))

    if (!text) {
      return hints.slice(0, 10)
    }
    return hints.filter((hint) => {
      const value = hint.key.toLowerCase()
      return value.includes(text) && value.length > text.length
    })
  }

  function deleteHint(key: string, type: EnumHistoryTypes) {
    entries.value = entries.value.filter((e) => !(e.key === key && e.type === type))
  }

  return { log, searchHints, deleteHint }
}
