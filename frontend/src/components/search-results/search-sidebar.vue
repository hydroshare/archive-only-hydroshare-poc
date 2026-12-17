<!--
  Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
  discovery-atlas/frontend/src/components/search-results/cd.search-sidebar.vue,
  develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.
-->
<template>
  <div class="sidebar flex-shrink-0">
    <div class="sidebar--content">
      <div class="text-h6 mb-6">Filters</div>

      <!-- SUBJECT/KEYWORDS -->
      <search-box
        v-model="subjectText"
        :target-field="EnumHistoryTypes.SUBJECT"
        :append-search-button="false"
        :is-eager="true"
        :input-attrs="{
          variant: 'outlined',
          prependInnerIcon: subject.icon,
          label: subject.title,
        }"
        class="mt-6"
        @blur="emit('change')"
        @keyup.enter="emit('change')"
        @hint-selected="emit('change')"
        @clear="clearText(subject)"
      />

      <!-- CREATOR/CONTRIBUTOR NAME -->
      <search-box
        v-model="creatorText"
        :target-field="EnumHistoryTypes.CREATOR"
        :append-search-button="false"
        :is-eager="true"
        :input-attrs="{
          variant: 'outlined',
          prependInnerIcon: 'mdi-account-edit',
          label: creatorName.title,
        }"
        class="mt-6"
        @blur="emit('change')"
        @keyup.enter="emit('change')"
        @hint-selected="emit('change')"
        @clear="clearText(creatorName)"
      />

      <!-- FUNDER -->
      <search-box
        v-model="funderText"
        :target-field="EnumHistoryTypes.FUNDER"
        :append-search-button="false"
        :is-eager="true"
        :input-attrs="{
          variant: 'outlined',
          prependInnerIcon: fundingFunderName.icon,
          label: 'Funder',
        }"
        class="my-6"
        @blur="emit('change')"
        @keyup.enter="emit('change')"
        @hint-selected="emit('change')"
        @clear="clearText(fundingFunderName)"
      />

      <v-expansion-panels v-model="panels" multiple>
        <!-- TEMPORAL COVERAGE -->
        <v-expansion-panel tile>
          <v-expansion-panel-title class="py-0 px-4" color="grey-lighten-4">
            <v-switch
              v-model="dataCoverage.isEnabled"
              density="compact"
              hide-details
              color="primary"
              @click.stop=""
              @update:model-value="emit('change')"
            />
            <div class="ml-4 text-body-1 cursor-pointer">Temporal coverage</div>
          </v-expansion-panel-title>

          <v-expansion-panel-text>
            <range-input
              v-model="dataCoverageRange"
              :is-active="dataCoverage.isEnabled"
              :min="dataCoverage.min"
              :max="dataCoverage.max"
              @end="onFilterControlChange(dataCoverage)"
            />
          </v-expansion-panel-text>
        </v-expansion-panel>

        <!-- CONTENT TYPE -->
        <v-expansion-panel tile>
          <v-expansion-panel-title class="py-0 px-4" color="grey-lighten-3">
            <v-switch
              v-model="contentType.isEnabled"
              density="compact"
              hide-details
              color="primary"
              @click.stop=""
              @update:model-value="emit('change')"
            />
            <div class="ml-4 text-body-1 cursor-pointer">Content type</div>
          </v-expansion-panel-title>

          <v-expansion-panel-text>
            <div
              v-for="option of contentType.options"
              :key="option.value"
              class="d-flex justify-space-between align-center"
            >
              <v-checkbox
                v-model="contentType.value"
                :label="option.label"
                :value="option.value"
                hide-details
                density="compact"
                color="primary"
                @update:model-value="onFilterControlChange(contentType)"
              />

              <v-img
                v-if="option.logo"
                v-tooltip="option.label"
                :src="option.logo"
                :alt="option.label"
                width="30"
                max-width="30"
              />
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>

        <!-- AVAILABILITY -->
        <v-expansion-panel tile>
          <v-expansion-panel-title class="py-0 px-4" color="grey-lighten-3">
            <v-switch
              v-model="availability.isEnabled"
              density="compact"
              hide-details
              color="primary"
              @click.stop=""
              @update:model-value="emit('change')"
            />
            <div class="ml-4 text-body-1 cursor-pointer">Availability</div>
          </v-expansion-panel-title>

          <v-expansion-panel-text>
            <div
              v-for="option of availability.options"
              :key="option.value"
              class="d-flex justify-space-between align-center"
            >
              <v-checkbox
                v-model="availability.value"
                color="primary"
                :label="option.label"
                :value="option.value"
                hide-details
                density="compact"
                @update:model-value="onFilterControlChange(availability)"
              />

              <v-tooltip>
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
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>

        <!-- DATE CREATED -->
        <v-expansion-panel tile>
          <v-expansion-panel-title class="py-0 px-4" color="grey-lighten-4">
            <v-switch
              v-model="creationDate.isEnabled"
              density="compact"
              hide-details
              color="primary"
              @click.stop=""
              @update:model-value="emit('change')"
            />

            <div class="ml-4 text-body-1 cursor-pointer">Date created</div>
          </v-expansion-panel-title>

          <v-expansion-panel-text>
            <range-input
              v-model="creationDateRange"
              :is-active="creationDate.isEnabled"
              :min="creationDate.min"
              :max="creationDate.max"
              @end="onFilterControlChange(creationDate)"
            />
          </v-expansion-panel-text>
        </v-expansion-panel>

        <!-- PUBLICATION YEAR -->
        <v-expansion-panel tile>
          <v-expansion-panel-title class="py-0 px-4" color="grey-lighten-4">
            <v-switch
              v-model="publicationYear.isEnabled"
              density="compact"
              hide-details
              color="primary"
              @click.stop=""
              @update:model-value="emit('change')"
            />

            <div class="ml-4 text-body-1 cursor-pointer">Publication year</div>
          </v-expansion-panel-title>

          <v-expansion-panel-text>
            <range-input
              v-model="publicationYearRange"
              :is-active="publicationYear.isEnabled"
              :min="publicationYear.min"
              :max="publicationYear.max"
              @end="onFilterControlChange(publicationYear)"
            />
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>

      <v-btn
        :disabled="!isSomeFilterActive"
        class="mt-8"
        variant="outlined"
        block
        @click="clearFilters"
        >Clear Filters</v-btn
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, type WritableComputedRef } from 'vue'
import { useSearchFilters } from '../../composables/useSearchFilters'
import { EnumHistoryTypes } from '../../types'
import SearchBox from '../search/search-box.vue'
import type { Filter, ISearchFilters } from './filter'
import RangeInput from './range-input.vue'

const props = defineProps<{
  filters: ISearchFilters
}>()

const emit = defineEmits<{
  /** A filter was turned on or off, or its value was committed. */
  change: []
}>()

const { panels } = useSearchFilters()

/** A text filter as the string the search box edits. */
function textModel(filter: Filter): WritableComputedRef<string> {
  return computed({
    get: () => (filter.value as string | null) ?? '',
    set: (value) => {
      filter.value = value ?? ''
    },
  })
}

/** A range filter as the pair of numbers the range input edits. */
function rangeModel(filter: Filter): WritableComputedRef<[number, number]> {
  return computed({
    get: () => filter.value as [number, number],
    set: (value) => {
      filter.value = value
    },
  })
}

// The page owns the filters and this component edits them in place.
const {
  availability,
  contentType,
  dataCoverage,
  creationDate,
  publicationYear,
  subject,
  creatorName,
  fundingFunderName,
} = props.filters

const subjectText = textModel(subject)
const creatorText = textModel(creatorName)
const funderText = textModel(fundingFunderName)
const dataCoverageRange = rangeModel(dataCoverage)
const creationDateRange = rangeModel(creationDate)
const publicationYearRange = rangeModel(publicationYear)

const isSomeFilterActive = computed(() =>
  Object.values(props.filters).some((filter: Filter) => filter.isActive()),
)

function clearText(filter: Filter) {
  filter.value = ''
  emit('change')
}

function onFilterControlChange(filter: Filter) {
  filter.isEnabled = true
  emit('change')
}

function clearFilters() {
  const wasSomeActive = isSomeFilterActive.value
  Object.values(props.filters).forEach((filter: Filter) => filter.clear())

  if (wasSomeActive) {
    emit('change')
  }
}
</script>

<style scoped>
.sidebar {
  width: 20rem;
}

.v-expansion-panel--active,
.v-expansion-panel--active:not(:first-child),
.v-expansion-panel--active + .v-expansion-panel {
  margin-top: 1px;
}
</style>
