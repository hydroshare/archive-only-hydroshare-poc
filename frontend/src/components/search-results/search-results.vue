<!--
  Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
  discovery-atlas/frontend/src/components/search-results/cd.search-results.vue,
  develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.
-->
<template>
  <div class="search-results text-body-1" :class="{ 'is-small': mdAndDown }">
    <div class="d-flex align-baseline flex-wrap">
      <div class="text-h5 font-weight-bold mr-2">Discover</div>
      <div class="text-medium-emphasis text-body-1 font-italic mr-auto">
        Public resources shared with the community
      </div>
    </div>
    <v-divider class="mt-2 mb-6" />
    <div class="d-md-block d-lg-flex">
      <search-sidebar :filters="filter" class="mr-0 mr-md-8" @change="pushSearchRoute" />

      <v-divider v-if="mdAndDown" class="my-8" />

      <div class="results-content-wrapper">
        <div class="results-content">
          <div class="d-flex flex-lg-row flex-column align-center gap-1 mb-6">
            <search-box
              v-model="searchQuery"
              :target-field="EnumHistoryTypes.TERM"
              :auto-focus="true"
              class="w-100 w-lg-auto"
              :input-attrs="{
                variant: 'outlined',
                prependInnerIcon: 'mdi-magnify',
                placeholder: 'Search all Public and Discoverable Resources',
              }"
              @update:model-value="pushSearchRoute"
              @clear="onSearchCleared"
            />

            <v-select
              v-model="sortDropdownBy"
              class="flex-grow-0 w-100 w-lg-auto"
              width="12rem"
              label="Sort results by"
              :items="sortOptions"
              item-title="title"
              return-object
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="onSortSelected"
            />
          </div>

          <div v-if="isSomeFilterActive" class="d-flex gap-1 mb-4 flex-wrap">
            <v-chip
              v-for="f of activeFilters"
              :key="f.name"
              color="primary"
              closable
              label
              @click:close="onFilterChipClosed(f)"
            >
              <v-icon v-if="f.icon" class="mr-2" :icon="f.icon" />
              <p>
                <span>{{ f.title }}: </span>
                <b>{{ f.getDisplayValue() }}</b>
              </p>
            </v-chip>
          </div>

          <div class="results-container mb-12">
            <v-data-table-virtual
              v-model:sort-by="sortTableBy"
              :headers="headers"
              :items="results"
              fixed-header
              class="elevation-2 text-body-1"
              hover
              :show-expand="true"
              density="compact"
              :loading="isSearching"
              :cell-props="cellProps"
              @update:sort-by="pushSearchRoute()"
            >
              <template #no-data>
                <div class="text-body-2 text-center py-4">
                  <v-empty-state text="No results found." icon="mdi-text-box-remove" />
                </div>
              </template>
              <template #loading>
                <div class="text-subtitle-2 text-center">Loading results...</div>
              </template>
              <template #[`item.icons`]="{ item }">
                <div class="d-flex align-center justify-start">
                  <v-img
                    v-if="contentTypeLogos[item.contentType]"
                    v-tooltip="contentTypeLabels[item.contentType]"
                    class="mr-2"
                    :src="contentTypeLogos[item.contentType]"
                    width="30"
                    max-width="30"
                  />

                  <template v-for="option of sharingStatusOptions" :key="option.value">
                    <v-tooltip v-if="item.sharingStatus === option.label">
                      <template #activator="{ props: activatorProps }">
                        <v-img
                          :src="option.icon"
                          v-bind="activatorProps"
                          class="img-access-icon flex-grow-0"
                          width="25"
                          :alt="option.label"
                        />
                      </template>
                      <div>
                        <b>{{ option.label }}</b>
                      </div>
                      <p>{{ option.hint }}</p>
                    </v-tooltip>
                  </template>

                  <v-img
                    v-if="hasSpatialFeatures(item)"
                    v-tooltip="'Contains Spatial Coverage'"
                    class="img-access-icon flex-grow-0"
                    width="25"
                    :src="sharingStatusIcons.SPATIAL"
                    alt="Contains Spatial Coverage"
                  />
                </div>
              </template>
              <template #[`item.name`]="{ item }">
                <RouterLink
                  v-if="item.resourceId"
                  :to="{ name: 'resource', params: { resourceId: item.resourceId } }"
                  class="text-decoration-none text-body-1"
                >
                  <highlighted-text
                    :text="htmlToText(item.name)"
                    :hits="getHits(item.highlights, ['name'])"
                  />
                </RouterLink>
                <highlighted-text
                  v-else
                  class="text-body-1"
                  :text="htmlToText(item.name)"
                  :hits="getHits(item.highlights, ['name'])"
                />
              </template>
              <template #[`item.creatorName`]="{ item }">
                <highlighted-text
                  :text="htmlToText(item.creator[0] ?? '')"
                  :hits="getHits(item.highlights, ['creator.name'])"
                />
              </template>
              <template #[`item.dateCreated`]="{ item }">
                <span v-if="item.dateCreated">{{ formatDate(item.dateCreated) }}</span>
              </template>
              <template #[`item.lastModified`]="{ item }">
                <span v-if="item.lastModified">{{ formatDate(item.lastModified) }}</span>
              </template>
              <template #expanded-row="{ item }">
                <td colspan="6">
                  <v-card class="mx-4" flat>
                    <v-card-text>
                      <div class="d-flex gap-2">
                        <div class="flex-grow-1">
                          <!-- CREATORS -->
                          <div class="d-flex">
                            <b class="flex-shrink-0">Author(s)</b>:
                            <p class="mb-2 ml-1">
                              <highlighted-text
                                :text="htmlToText(item.creator.join(' | '))"
                                :hits="getHits(item.highlights, ['creator', 'creator.name'])"
                              />
                            </p>
                          </div>

                          <!-- CONTRIBUTORS -->
                          <template v-if="item.contributors?.length">
                            <div class="d-flex">
                              <b class="flex-shrink-0">Contributors</b>:
                              <p class="mb-2 ml-1">
                                <highlighted-text
                                  :text="htmlToText(item.contributors.join(' | '))"
                                  :hits="
                                    getHits(item.highlights, ['contributors', 'contributor.name'])
                                  "
                                />
                              </p>
                            </div>
                          </template>

                          <!-- KEYWORDS -->
                          <div class="mb-2">
                            <b>Keywords</b>:
                            <v-chip
                              v-for="keyword of item.keywords"
                              :key="keyword"
                              size="small"
                              style="margin: 0.25rem"
                              variant="outlined"
                              class="bg-grey-lighten-5"
                              border="thin"
                              >{{ keyword }}</v-chip
                            >
                          </div>

                          <!-- ABSTRACT -->
                          <b>Abstract</b>:
                          <v-banner
                            :ref="(el) => setBannerRef(el, item)"
                            :text="item.description"
                            :lines="item._showMore ? undefined : 'three'"
                            stacked
                            class="pa-0 pb-4"
                            :border="0"
                          >
                            <template #actions>
                              <v-btn
                                v-if="item._isClamped || item._showMore"
                                size="x-small"
                                @click="item._showMore = !item._showMore"
                                >{{ item._showMore ? 'Show less' : 'Show more' }}</v-btn
                              >
                            </template>

                            <template #text>
                              <div class="text-body-2">
                                <highlighted-text
                                  :text="htmlToText(item.description)"
                                  :hits="getHits(item.highlights, ['description'])"
                                />
                              </div>
                            </template>
                          </v-banner>

                          <!-- DATE PUBLISHED -->
                          <p v-if="item.datePublished" class="mb-2">
                            <b>Date published</b>:
                            {{ formatDate(item.datePublished) }}
                          </p>

                          <!-- TEMPORAL COVERAGE -->
                          <p v-if="item.temporalCoverage" class="mb-2">
                            <b>Temporal Coverage</b>:
                            {{ formatDate(item.temporalCoverage.startDate) }}
                            -
                            {{ formatDate(item.temporalCoverage.endDate) }}
                          </p>

                          <!-- FUNDER BY -->
                          <p v-if="item.funding.length" class="mb-2">
                            <b>Funded by</b>: {{ item.funding.join(' | ') }}
                          </p>

                          <!-- NUMBER OF VIEWS -->
                          <p v-if="item.views"><b>Views</b>: {{ item.views }}</p>
                        </div>

                        <div v-if="item.spatialCoverage" class="mb-4">
                          <spatial-coverage-map :feature="item.spatialCoverage" />
                        </div>
                      </div>
                    </v-card-text>
                  </v-card>
                  <v-divider />
                </td>
              </template>
              <template #[`item.data-table-expand`]="{ internalItem, isExpanded, toggleExpand }">
                <v-btn
                  :icon="isExpanded(internalItem) ? 'mdi-chevron-up' : 'mdi-chevron-down'"
                  flat
                  class="bg-transparent"
                  @click="toggleExpand(internalItem)"
                />
              </template>
            </v-data-table-virtual>
            <v-progress-linear v-if="isFetchingMore" color="primary" indeterminate />
          </div>

          <div
            v-if="results.length"
            v-intersect="{
              handler: onIntersect,
              options: { threshold: [0, 0.5, 1.0] },
            }"
          />
          <div v-if="isFetchingMore" class="text-subtitle-2 text-center">
            <p>Loading more results...</p>
          </div>
          <div v-if="results.length && !hasMore" class="text-subtitle-2 text-center">
            End of results.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Notifications } from '@cznethub/cznet-vue-core'
import { computed, nextTick, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import {
  contentTypeLabels,
  contentTypeLogos,
  sharingStatusIcons,
  sharingStatusOptions,
} from '../../constants'
import { useSearch } from '../../composables/useSearch'
import { useSearchHistory } from '../../composables/useSearchHistory'
import { EnumHistoryTypes, EnumShortParams, type IResult, type ISearchParams } from '../../types'
import { formatDate, getHits, htmlToText } from '../../util'
import SearchBox from '../search/search-box.vue'
import type { Filter, ISearchFilters } from './filter'
import { createSearchFilters } from './search-filters'
import HighlightedText from './highlighted-text.vue'
import SearchSidebar from './search-sidebar.vue'
import SpatialCoverageMap from './spatial-coverage-map.vue'

interface SortOption {
  key: string
  title?: string
  order?: boolean | 'asc' | 'desc'
}

const sortOptions: SortOption[] = [
  { key: 'relevance', title: 'Relevance', order: 'desc' },
  { key: 'viewCount', title: 'Most Viewed', order: 'desc' },
  { key: 'name', title: 'Title', order: 'asc' },
  { key: 'creatorName', title: 'First Author', order: 'asc' },
  { key: 'dateCreated', title: 'Date Created', order: 'asc' },
  { key: 'lastModified', title: 'Last Modified', order: 'asc' },
  { key: 'datePublished', title: 'Date Published', order: 'desc' },
]

// The sort is not done in the table: the API sorts, so the columns do not sort their rows.
const headers = [
  { title: '', key: 'icons', width: 60, minWidth: 60, sortable: false },
  { title: 'Title', key: 'name', minWidth: 200, sortRaw: () => 1 },
  {
    title: 'First Author',
    key: 'creatorName',
    minWidth: 150,
    maxWidth: 300,
    width: 'auto',
    sortRaw: () => 1,
  },
  { title: 'Date Created', key: 'dateCreated', width: 'auto', nowrap: true, sortRaw: () => 1 },
  { title: 'Last Modified', key: 'lastModified', width: 'auto', nowrap: true, sortRaw: () => 1 },
]

const { mdAndDown } = useDisplay()
const route = useRoute()
const router = useRouter()
const { results, search, fetchMore } = useSearch()
const history = useSearchHistory()

const searchQuery = ref('')
const pageNumber = ref(1)
const pageSize = ref(20)
const hasMore = ref(true)
const isSearching = ref(false)
const isFetchingMore = ref(false)
const sortTableBy = ref<SortOption[]>([]) // Used by the table
const sortDropdownBy = ref<SortOption>(sortOptions[0]) // Used by the dropdown

// Reactive so that the filters' own state (value, enabled) updates the page. The cast restores the
// private members that the reactive type leaves out.
const filter = reactive(createSearchFilters()) as ISearchFilters

const registeredFilters = computed(() => Object.values(filter))
const activeFilters = computed(() => registeredFilters.value.filter((f) => f.isActive()))
const isSomeFilterActive = computed(() => registeredFilters.value.some((f) => f.isActive()))

/** Search query parameters */
const queryParams = computed<ISearchParams>(() => {
  let params: ISearchParams = {
    term: searchQuery.value,
    pageSize: pageSize.value,
    pageNumber: pageNumber.value,
  }

  if (sortTableBy.value[0]) {
    params.sortBy = sortTableBy.value[0].key
    params.order = sortTableBy.value[0].order as 'asc' | 'desc'
  }

  registeredFilters.value.forEach((f) => {
    params = { ...params, ...f.getQueryParams() }
  })

  return params
})

/** Route query parameters with short keys. These are the parameters needed to repeat a search. */
const routeParams = computed(() => {
  let params: Record<string, string | string[] | null | undefined> = {
    [EnumShortParams.QUERY]: searchQuery.value,
  }

  // If sorting by a table column, use that sort
  if (sortTableBy.value[0]) {
    params.sortBy = sortTableBy.value[0].key
    params.order = sortTableBy.value[0].order as string
  }

  registeredFilters.value.forEach((f) => {
    params = { ...params, ...f.getRouteParams() }
  })
  return params
})

loadRouteParams()
void runSearch()

function cellProps({ column }: { column: { key?: string } }) {
  return { class: { isSorted: column.key === sortTableBy.value[0]?.key } }
}

function onIntersect(_isIntersecting: boolean, entries: IntersectionObserverEntry[]) {
  const isIntersecting = entries[0]?.intersectionRatio >= 0.5
  if (
    isIntersecting &&
    results.value.length &&
    hasMore.value &&
    !isSearching.value &&
    !isFetchingMore.value
  ) {
    void loadMore()
  }
}

function logHistory() {
  if (queryParams.value.term) {
    history.log(queryParams.value.term, EnumHistoryTypes.TERM)
  }

  registeredFilters.value.forEach((f) => {
    const value = typeof f.value === 'string' ? f.value.trim() : ''
    if (f.historyType && value) {
      history.log(value, f.historyType)
    }
  })
}

/**
 * Pushes the desired search to the router. The page is keyed by the route, so it is created again
 * with the new query parameters.
 */
function pushSearchRoute() {
  logHistory()
  router.push({ name: 'search', query: routeParams.value }).catch((e: unknown) => console.error(e))
}

function onSearchCleared() {
  searchQuery.value = ''
  pushSearchRoute()
}

function onSortSelected(option: SortOption) {
  sortTableBy.value[0] = option
  void nextTick(pushSearchRoute)
}

function onFilterChipClosed(f: Filter) {
  f.clear()
  pushSearchRoute()
}

async function runSearch() {
  hasMore.value = true
  isSearching.value = true
  pageNumber.value = 1

  try {
    hasMore.value = await search(queryParams.value)
  } catch (e) {
    console.error(e)
    hasMore.value = false
    Notifications.toast({ message: 'Failed to perform search', type: 'error' })
  }
  isSearching.value = false
}

/** Get the next page of results. */
async function loadMore() {
  pageNumber.value++
  isFetchingMore.value = true
  try {
    hasMore.value = await fetchMore(queryParams.value)
  } catch (e) {
    console.error(e)
    Notifications.toast({ message: 'Failed to load more results', type: 'error' })
  }
  isFetchingMore.value = false
}

/** Marks a result when its description is cut off, so the show more button can appear. */
function setBannerRef(el: unknown, item: IResult) {
  if (el && !item._showMore) {
    void nextTick(() => {
      const bannerEl = (el as { $el?: Element }).$el ?? (el as Element)
      const textEl = bannerEl.querySelector('.v-banner-text')
      if (textEl) {
        item._isClamped = textEl.scrollHeight > textEl.clientHeight
      }
    })
  }
}

/** Load route query parameters into component values. */
function loadRouteParams() {
  searchQuery.value = (route.query[EnumShortParams.QUERY] as string | undefined) ?? ''
  registeredFilters.value.forEach((f) => f.loadFromRoute(route.query))

  const sortBy = sortOptions.find((option) => option.key === route.query.sortBy)
  if (sortBy) {
    sortTableBy.value = [{ key: sortBy.key, order: route.query.order === 'desc' ? 'desc' : 'asc' }]
    sortDropdownBy.value = sortBy
  } else {
    sortTableBy.value = [sortOptions[0]]
    sortDropdownBy.value = sortOptions[0]
  }
}

function hasSpatialFeatures(result: IResult): boolean {
  return !!result.spatialCoverage
}
</script>

<style scoped>
:deep(.v-table tr.v-data-table__tr:nth-of-type(even) td) {
  background: #f7f7f7;
}

:deep(.v-table tr.v-data-table__tr:nth-of-type(even) td.isSorted) {
  background: #eee !important;
}

:deep(.v-table .v-data-table__th--sorted),
:deep(.v-table .v-data-table__td.isSorted) {
  background: #f7f7f7 !important;
}

:deep(.v-table tr.v-data-table__tr td) {
  padding-top: 1rem;
  padding-bottom: 1rem;
}

.search-results.is-small .sidebar {
  width: 100%;
}

.results-content-wrapper {
  flex: 1 1 auto;
}

.results-container * {
  word-break: break-word;
}

.results-container a {
  text-decoration: none;
}

.results-container a:hover {
  text-decoration: underline !important;
}

:deep(.v-select--chips .v-select__selections .v-chip--select:first-child) {
  margin-top: 1rem;
}
</style>
