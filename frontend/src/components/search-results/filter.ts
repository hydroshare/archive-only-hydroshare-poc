// Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
// discovery-atlas/frontend/src/components/search-results/filter.ts,
// develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.

import type { LocationQuery } from 'vue-router'
import { INITIAL_RANGE, MAX_YEAR, MIN_YEAR } from '../../constants'
import type { EnumHistoryTypes, EnumShortParams } from '../../types'

export enum EnumFilterTypes {
  RANGE = 'Range',
  SELECT_MULTIPLE = 'Select Multiple',
  SELECT_ONE = 'Select One',
  NUMBER = 'Number',
  STRING = 'String',
}

export interface IFilterOption {
  value: string
  label: string
  hint?: string
  icon?: string
  logo?: string
}

/** A range is two years, a multiple select is a list of values, and a string filter is text. */
export type FilterValue = [number, number] | string[] | string | null

export interface IFilterParams {
  name: string
  title: string
  urlLabel: EnumShortParams
  type: EnumFilterTypes
  icon?: string
  /** Used by range filters. Defaults to `MIN_YEAR`. */
  min?: number
  /** Used by range filters. Defaults to `MAX_YEAR`. */
  max?: number
  /** Required for select filters. */
  options?: IFilterOption[]
  historyType?: EnumHistoryTypes
  getter?: () => FilterValue
  setter?: (value: FilterValue) => void
  clear?: () => void
}

/**
 * One search filter: its value, whether it is enabled, and how it maps to the search API's query
 * parameters (`getQueryParams`) and to the page URL (`getRouteParams`, `loadFromRoute`). The value
 * can live elsewhere by passing `getter` and `setter`.
 */
export class Filter {
  min?: number
  max?: number
  options?: IFilterOption[]
  type: EnumFilterTypes
  name: string
  title: string
  icon?: string
  urlLabel: EnumShortParams
  historyType?: EnumHistoryTypes
  private _value: FilterValue = null
  private _isEnabled = false
  private _getter?: () => FilterValue
  private _setter?: (value: FilterValue) => void
  private _clear?: () => void

  constructor(params: IFilterParams) {
    this.name = params.name
    this.title = params.title
    this.urlLabel = params.urlLabel
    this.type = params.type

    if (this.type === EnumFilterTypes.RANGE) {
      this.min = params.min ?? MIN_YEAR
      this.max = params.max ?? MAX_YEAR
    } else if (
      this.type === EnumFilterTypes.SELECT_MULTIPLE ||
      this.type === EnumFilterTypes.SELECT_ONE
    ) {
      this.options = params.options
    }

    this._getter = params.getter
    this._setter = params.setter
    this._clear = params.clear
    this.historyType = params.historyType
    this.icon = params.icon
  }

  get value(): FilterValue {
    return this._getter ? this._getter() : this._value
  }

  set value(value: FilterValue) {
    if (this._setter) {
      this._setter(value)
    } else {
      this._value = value
    }
  }

  get isEnabled() {
    return this._isEnabled
  }

  set isEnabled(value: boolean) {
    this._isEnabled = value
  }

  isActive(): boolean {
    if (this.type === EnumFilterTypes.RANGE) {
      return this.isEnabled
    }
    if (this.type === EnumFilterTypes.SELECT_MULTIPLE) {
      return this.isEnabled && !!(this.value as string[] | null)?.length
    }
    return !!this.value
  }

  enable() {
    this.isEnabled = true
  }

  disable() {
    this.isEnabled = false
  }

  toggle() {
    this.isEnabled = !this.isEnabled
  }

  clear() {
    if (this._clear) {
      this._clear()
    } else {
      this.value = this.type === EnumFilterTypes.RANGE ? [...INITIAL_RANGE] : null
    }
    this.disable()
  }

  /** The value as text for a chip: a range as "2010 to 2020", a select as its option labels. */
  getDisplayValue(): string {
    const value = this.value
    if (this.type === EnumFilterTypes.RANGE && Array.isArray(value)) {
      return `${value[0]} to ${value[1]}`
    }
    if (Array.isArray(value)) {
      const labels = (value as string[]).map(
        (v) => this.options?.find((option) => option.value === v)?.label ?? v,
      )
      return labels.join(', ')
    }
    return value ?? ''
  }

  /** The parameters of the search API request. Empty when the filter is off. */
  getQueryParams(): Record<string, FilterValue | number> {
    if (!this.isEnabled || !this.value) {
      return {}
    }
    if (this.type === EnumFilterTypes.RANGE) {
      const [start, end] = this.value as [number, number]
      return { [`${this.name}Start`]: start, [`${this.name}End`]: end }
    }
    return { [this.name]: this.value }
  }

  /** The parameters of the page URL. A parameter is undefined when the filter is off. */
  getRouteParams(): Record<string, string[] | string | null | undefined> {
    if (this.type === EnumFilterTypes.RANGE) {
      return {
        [this.urlLabel]: this.isEnabled
          ? (this.value as number[]).map((n) => n.toString())
          : undefined,
      }
    }
    if (this.type === EnumFilterTypes.SELECT_MULTIPLE) {
      return {
        [this.urlLabel]: this.isEnabled ? (this.value as string[] | null) || undefined : undefined,
      }
    }
    return { [this.urlLabel]: (this.value as string | null) || undefined }
  }

  /** Sets the value from the page URL and enables the filter, if the URL has this filter. */
  loadFromRoute(query: LocationQuery) {
    const param = query[this.urlLabel]
    if (!param) {
      return
    }

    this.isEnabled = true

    if (this.type === EnumFilterTypes.RANGE) {
      this.value = (param as string[]).map((n) => +n) as [number, number]
    } else if (this.type === EnumFilterTypes.SELECT_MULTIPLE) {
      this.value = [param].flat() as string[]
    } else {
      this.value = param as string
    }
  }
}

/** The filters of the search page. */
export interface ISearchFilters {
  availability: Filter
  contentType: Filter
  dataCoverage: Filter
  creationDate: Filter
  publicationYear: Filter
  subject: Filter
  creatorName: Filter
  fundingFunderName: Filter
}
