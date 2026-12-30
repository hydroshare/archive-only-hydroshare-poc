<!--
  Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
  discovery-atlas/frontend/src/components/landing-page/landing-page.vue,
  6016-dedicated-landing-page 670ce676d.

  Read-only. The page shows only what is in the resource's dataset_metadata.json and its file list.
-->
<script setup lang="ts">
import { CzFileExplorer, Notifications } from '@cznethub/cznet-vue-core'
import prettyBytes from 'pretty-bytes'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { useConfig } from '../../config'
import { useResource } from '../../composables/useResource'
import { buildToc, useToc } from '../../composables/useToc'
import { contentTypeLabels, contentTypeLogos } from '../../constants'
import {
  getCitations,
  getCollectionContents,
  getCollections,
  getResourceType,
  isCollection,
  isPublished,
} from '../../resource/derive'
import { getStatusColor, parseDate, safeUrl } from '../../resource/format'
import { getLicenseBadge } from '../../resource/license'
import { findVersionLinks, parseResourceId } from '../../resource/relations'
import { scrollToSection } from '../../resource/scroll'
import type { IRelation } from '../../resource/types'
import { getBoxLimits, parseSpatialCoverage } from '../../spatial-coverage'
import { createStorage, type StoredEntry } from '../../storage'
import SpatialCoverageMap from '../search-results/spatial-coverage-map.vue'
import AuthorProfile from './author-profile.vue'

const props = defineProps<{ resourceId: string }>()

const config = useConfig()
const { mdAndDown, smAndDown } = useDisplay()

const storage = config.storage ? createStorage(config.storage) : null
const {
  status,
  resource: data,
  error,
  files,
  filesLoading,
  filesError,
  load,
} = useResource(storage)
const { items: tocItems, setToc, clearToc } = useToc()

watch(
  () => props.resourceId,
  (resourceId) => {
    clearToc()
    void load(resourceId)
  },
  { immediate: true },
)

watch(data, (metadata) => {
  if (metadata) {
    setToc(buildToc(metadata))
  } else {
    clearToc()
  }
})

onBeforeUnmount(clearToc)

// Labels read as supporting context (small, uppercase, muted) so the values stand out.
const infoLabelAttr = {
  class: 'text-caption text-uppercase text-medium-emphasis font-weight-medium dataset-info__label',
}
const infoValueAttr = { class: 'text-body-2 dataset-info__value' }
const headingAttr = {
  class: 'section-heading text-subtitle-1 font-weight-bold text-uppercase mb-3',
}

// Newer and older versions, from the relations.
const versionAlerts = computed(() => {
  const links = findVersionLinks(data.value?.relation)
  return [
    links.replacedBy && {
      key: 'replaced-by',
      intro: 'A newer version of this resource',
      outro: 'that replaces this version.',
      link: links.replacedBy,
    },
    links.versionOf && {
      key: 'version-of',
      intro: 'An older version of this resource',
      outro: '.',
      link: links.versionOf,
    },
  ].filter((alert) => !!alert)
})

const resourceTypeKey = computed(() => (data.value ? getResourceType(data.value) : ''))
const resourceTypeLabel = computed(
  () => contentTypeLabels[resourceTypeKey.value] || resourceTypeKey.value,
)
const resourceTypeIcon = computed(() => contentTypeLogos[resourceTypeKey.value])

// The library's types are not part of its package exports, so the explorer's own prop type is used.
type RootDirectory = InstanceType<typeof CzFileExplorer>['rootDirectory']

// The explorer adds the `key` of every file and folder itself.
const rootDirectory = computed(
  () => ({ name: 'root', children: files.value }) as unknown as RootDirectory,
)

function sumSizes(entries: StoredEntry[]): number {
  return entries.reduce(
    (total, entry) => total + ('children' in entry ? sumSizes(entry.children) : entry.uploadedSize),
    0,
  )
}

const contentSize = computed(() => {
  const total = sumSizes(files.value)
  return total > 0 ? prettyBytes(total) : undefined
})

// Spatial coverage.
const geo = computed(() => data.value?.spatialCoverage?.geo ?? null)
const spatial = computed(() => parseSpatialCoverage(geo.value))
const boxLimits = computed(() =>
  spatial.value?.kind === 'box' ? getBoxLimits(spatial.value) : null,
)
const point = computed(() => (spatial.value?.kind === 'point' ? spatial.value : null))

// Collections: what this resource belongs to, and what a collection holds. Each entry is the citation
// of the other resource, which links to its page when its id can be read from the address.
interface CollectionRow {
  text: string
  resourceId: string | null
  href: string | null
}

function toRows(items: IRelation[]): CollectionRow[] {
  return items.map((item) => ({
    text: item.description?.trim() || item.url || '',
    resourceId: parseResourceId(item.url),
    href: safeUrl(item.url),
  }))
}

const collectionSections = computed(() => {
  const metadata = data.value
  if (!metadata) {
    return []
  }
  return [
    {
      id: 'collections',
      heading: 'This resource belongs to the following collections',
      rows: toRows(getCollections(metadata)),
    },
    {
      id: 'collection-contents',
      heading: 'Collection contents',
      rows: toRows(getCollectionContents(metadata)),
    },
  ].filter((section) => section.rows.length > 0)
})

// Related resources: links with an address, shown with the label of their kind.
interface RelatedRow {
  label: string
  description?: string | null
  url: string | null
}

const relatedRows = computed<RelatedRow[]>(() => {
  const metadata = data.value
  if (!metadata) {
    return []
  }
  return [
    ...(metadata.subjectOf ?? [])
      .filter((item) => item.url)
      .map((item) => ({
        label: 'Subject of',
        description: item.description,
        url: item.url ?? null,
      })),
    ...(metadata.relation ?? [])
      .filter((item) => item.url || item.description)
      .map((item) => ({
        label: item.name || 'Related',
        description: item.description,
        url: item.url ?? null,
      })),
  ]
})

// Citation.
const citations = computed(() => (data.value ? getCitations(data.value) : []))
const published = computed(() => (data.value ? isPublished(data.value) : false))
const collection = computed(() => (data.value ? isCollection(data.value) : false))
const potentialDoiUrl = computed(() => `https://doi.org/10.4211/hs.${props.resourceId}`)
const copiedCitation = ref<number | null>(null)
let copiedTimeout: ReturnType<typeof setTimeout> | undefined

async function onCopyCitation(citation: string, index: number) {
  // Collapse line breaks and repeated whitespace so the citation pastes as one line.
  await navigator.clipboard?.writeText(citation.replace(/\s+/g, ' ').trim())
  Notifications.toast({ message: 'Copied to clipboard', type: 'info' })
  copiedCitation.value = index
  clearTimeout(copiedTimeout)
  copiedTimeout = setTimeout(() => (copiedCitation.value = null), 2000)
}

onBeforeUnmount(() => clearTimeout(copiedTimeout))

const licenseBadge = computed(() => getLicenseBadge(data.value?.license?.name))

// Abstract: three lines with a "Show more" button, shown only when the text is cut off.
const showDescription = ref(false)
const isDescriptionClamped = ref(false)

function setDescriptionBannerRef(element: unknown) {
  if (!element || showDescription.value) {
    return
  }
  void nextTick(() => {
    const root = (element as { $el?: Element }).$el ?? (element as Element)
    const text = root.querySelector?.('.v-banner-text')
    if (text) {
      isDescriptionClamped.value = text.scrollHeight > text.clientHeight
    }
  })
}

// "Jump to section" menu, for screens that have no sidebar.
function onJump(selector: string | null) {
  if (selector) {
    scrollToSection(selector)
  }
}
</script>

<template>
  <div>
    <v-skeleton-loader v-if="status === 'loading'" type="card" />

    <v-empty-state
      v-else-if="status === 'not-found'"
      icon="mdi-cloud-cancel"
      title="We couldn't find this resource."
    >
      <template #text>
        Check the URL, or <RouterLink :to="{ name: 'search' }">search</RouterLink> for it by name or
        author.
      </template>
    </v-empty-state>

    <v-empty-state
      v-else-if="status === 'error'"
      icon="mdi-alert-circle-outline"
      title="We couldn't load this resource."
      :text="error ?? ''"
    />

    <template v-else-if="data">
      <v-alert
        v-for="alert of versionAlerts"
        :key="alert.key"
        type="info"
        variant="tonal"
        class="mb-4"
      >
        {{ alert.intro }}
        <RouterLink
          v-if="alert.link.resourceId"
          :to="{ name: 'resource', params: { resourceId: alert.link.resourceId } }"
        >
          is available
        </RouterLink>
        <a
          v-else-if="safeUrl(alert.link.url)"
          :href="safeUrl(alert.link.url)!"
          target="_blank"
          rel="noopener"
        >
          is available
        </a>
        <template v-else>is available</template>
        {{ alert.outro }}
      </v-alert>

      <div id="overview" class="resource-header mb-6">
        <h1 class="text-h5 font-weight-bold ma-0 mb-2">{{ data.name }}</h1>

        <div class="d-flex align-center ga-2">
          <img
            v-if="resourceTypeIcon"
            :src="resourceTypeIcon"
            :alt="resourceTypeLabel"
            :title="resourceTypeLabel"
            class="resource-type-icon flex-shrink-0"
          />

          <v-chip
            v-if="data.creativeWorkStatus?.name"
            size="small"
            :color="getStatusColor(data.creativeWorkStatus.name)"
            :title="data.creativeWorkStatus.description ?? undefined"
            variant="flat"
            label
          >
            {{ data.creativeWorkStatus.name }}
          </v-chip>
        </div>
      </div>

      <v-divider />

      <v-select
        v-if="tocItems.length"
        class="mobile-toc mt-4"
        :items="tocItems"
        item-title="text"
        item-value="to"
        density="compact"
        variant="outlined"
        hide-details
        prepend-inner-icon="mdi-format-list-bulleted"
        label="Jump to section"
        :model-value="null"
        @update:model-value="onJump"
      >
        <template #item="{ props: itemProps, item }">
          <v-list-item
            v-bind="itemProps"
            :class="{ 'ps-8': item.raw.level && item.raw.level >= 4 }"
          />
        </template>
      </v-select>

      <div class="d-flex flex-column flex-lg-row mt-6 single-col-layout">
        <v-container class="page-content pa-0" :class="{ 'is-sm': mdAndDown }" fluid>
          <v-card id="details" variant="outlined" class="mb-6 details-card">
            <v-card-text class="pa-5">
              <v-row :no-gutters="smAndDown">
                <v-col cols="12" sm="6" class="dataset-info">
                  <template v-if="data.creator?.length">
                    <div v-bind="infoLabelAttr">Authors:</div>
                    <div v-bind="infoValueAttr">
                      <AuthorProfile
                        v-for="(creator, index) of data.creator"
                        :key="index"
                        :creator="creator"
                      />
                    </div>
                  </template>

                  <template v-if="data.publisher?.name">
                    <div v-bind="infoLabelAttr">Publisher:</div>
                    <div v-bind="infoValueAttr">
                      <a v-if="safeUrl(data.publisher.url)" :href="safeUrl(data.publisher.url)!">
                        {{ data.publisher.name }}
                      </a>
                      <template v-else>{{ data.publisher.name }}</template>
                    </div>
                  </template>

                  <template v-if="contentSize">
                    <div v-bind="infoLabelAttr">Resource Size:</div>
                    <div v-bind="infoValueAttr">~{{ contentSize }}</div>
                  </template>

                  <template v-if="data.inLanguage">
                    <div v-bind="infoLabelAttr">Language:</div>
                    <div v-bind="infoValueAttr">{{ data.inLanguage }}</div>
                  </template>

                  <template v-if="data.version">
                    <div v-bind="infoLabelAttr">Version:</div>
                    <div v-bind="infoValueAttr">{{ data.version }}</div>
                  </template>
                </v-col>

                <v-col cols="12" sm="6" class="dataset-info">
                  <template v-if="data.dateCreated">
                    <div v-bind="infoLabelAttr">Created:</div>
                    <div v-bind="infoValueAttr">{{ parseDate(data.dateCreated) }}</div>
                  </template>

                  <template v-if="data.dateModified">
                    <div v-bind="infoLabelAttr">Last updated:</div>
                    <div v-bind="infoValueAttr">{{ parseDate(data.dateModified) }}</div>
                  </template>

                  <template v-if="data.datePublished">
                    <div v-bind="infoLabelAttr">Published:</div>
                    <div v-bind="infoValueAttr">{{ parseDate(data.datePublished) }}</div>
                  </template>
                </v-col>
              </v-row>
            </v-card-text>
          </v-card>

          <div v-if="data.description" id="description" class="mb-6 field">
            <div v-bind="headingAttr">Abstract</div>
            <v-banner
              :ref="setDescriptionBannerRef"
              :text="data.description"
              :lines="showDescription ? undefined : 'three'"
              stacked
              class="pa-0 pb-4"
              :border="0"
            >
              <template #actions>
                <v-btn
                  v-if="isDescriptionClamped || showDescription"
                  size="x-small"
                  @click="showDescription = !showDescription"
                >
                  {{ showDescription ? 'Show less' : 'Show more' }}
                </v-btn>
              </template>

              <template #text>
                <div class="text-body-1 text-medium-emphasis">{{ data.description }}</div>
              </template>
            </v-banner>
          </div>

          <div v-if="!collection" id="content" class="mb-6 field">
            <div v-bind="headingAttr">Content</div>

            <!-- CzFileExplorer renders a fragment root, so an id passed to it is dropped. Wrap it so
                 #fileExplorer exists for the table of contents. -->
            <div id="fileExplorer" class="my-4">
              <v-skeleton-loader v-if="filesLoading" type="list-item-two-line" />
              <v-alert v-else-if="filesError" type="warning" variant="tonal">
                {{ filesError }}
              </v-alert>
              <p v-else-if="files.length === 0" class="text-body-2 text-medium-emphasis">
                This resource has no content files.
              </p>
              <CzFileExplorer
                v-else
                :key="resourceId"
                :root-directory="rootDirectory"
                :has-folders="true"
                :is-read-only="true"
              >
                <template #prepend><span /></template>
              </CzFileExplorer>
            </div>
          </div>

          <div v-if="data.funding?.length" id="funding" class="mb-6 field">
            <div v-bind="headingAttr">Funding</div>
            <p class="text-body-2 text-medium-emphasis mb-4">
              This resource was created using funding from the following sources:
            </p>
            <v-expansion-panels multiple elevation="1">
              <v-expansion-panel
                v-for="(funding, index) of data.funding"
                :key="index"
                :readonly="!(funding.description || funding.funder)"
              >
                <v-expansion-panel-title class="bg-grey-lighten-5">
                  <div>
                    <div class="text-body-2">{{ funding.name }}</div>

                    <div v-if="funding.identifier" class="text-body-2 font-weight-light">
                      Award number: {{ funding.identifier }}
                    </div>
                  </div>

                  <template v-if="!(funding.description || funding.funder)" #actions>
                    <span />
                  </template>
                </v-expansion-panel-title>
                <v-divider />

                <v-expansion-panel-text v-if="funding.description || funding.funder">
                  <div v-if="funding.description" class="pt-2 text-body-2 font-weight-light">
                    {{ funding.description }}
                  </div>
                  <template v-if="funding.funder">
                    <div class="d-flex align-center text-body-1 mt-4 mb-2">
                      <v-icon class="mr-2">mdi-domain</v-icon>
                      <div class="text-body-2 text-medium-emphasis">Funding Organization:</div>
                    </div>
                    <div class="text-body-2">
                      <div>{{ funding.funder.name }}</div>
                      <div>{{ funding.funder.address }}</div>
                      <a v-if="safeUrl(funding.funder.url)" :href="safeUrl(funding.funder.url)!">
                        {{ funding.funder.url }}
                      </a>
                    </div>
                  </template>
                </v-expansion-panel-text>
              </v-expansion-panel>
            </v-expansion-panels>
          </div>

          <div
            v-for="section of collectionSections"
            :id="section.id"
            :key="section.id"
            class="mb-6 field"
          >
            <div v-bind="headingAttr">{{ section.heading }}</div>
            <v-card variant="outlined" border="grey thin">
              <v-table class="related-resources-table">
                <tbody>
                  <tr v-for="(row, index) in section.rows" :key="index">
                    <td class="relation-url">
                      <RouterLink
                        v-if="row.resourceId"
                        :to="{ name: 'resource', params: { resourceId: row.resourceId } }"
                      >
                        {{ row.text }}
                      </RouterLink>
                      <a v-else-if="row.href" :href="row.href">{{ row.text }}</a>
                      <template v-else>{{ row.text }}</template>
                    </td>
                  </tr>
                </tbody>
              </v-table>
            </v-card>
          </div>

          <div v-if="relatedRows.length" id="related" class="mb-6 field">
            <div v-bind="headingAttr">Related Resources</div>
            <v-card variant="outlined" border="grey thin">
              <v-table class="related-resources-table">
                <tbody>
                  <tr v-for="(row, index) in relatedRows" :key="index">
                    <td class="relation-label">{{ row.label }}</td>
                    <td class="relation-url">
                      <div v-if="row.description">{{ row.description }}</div>
                      <a v-if="safeUrl(row.url)" :href="safeUrl(row.url)!">{{ row.url }}</a>
                      <template v-else-if="row.url">{{ row.url }}</template>
                    </td>
                  </tr>
                </tbody>
              </v-table>
            </v-card>
          </div>
        </v-container>

        <div class="sidebar break-word">
          <div>
            <v-card v-if="data.keywords?.length" id="subject" variant="flat" class="mb-6">
              <v-card-title class="sidebar-heading pa-0">Subject Keywords</v-card-title>
              <div>
                <v-chip
                  v-for="keyword of data.keywords"
                  :key="keyword"
                  size="small"
                  style="margin: 0.15rem"
                  variant="outlined"
                  class="bg-grey-lighten-5"
                  border="thin"
                >
                  {{ keyword }}
                </v-chip>
              </div>
            </v-card>

            <div v-if="spatial && geo" id="spatial" class="mb-6">
              <div class="sidebar-heading">Spatial Coverage</div>
              <v-card variant="outlined" border="grey thin">
                <v-card-text class="pa-0">
                  <SpatialCoverageMap :feature="geo" />
                </v-card-text>
                <template v-if="data.spatialCoverage?.name">
                  <v-divider />
                  <div class="d-flex align-center ga-2 px-4 py-3">
                    <v-icon size="16" color="primary">mdi-map-marker</v-icon>
                    <div>
                      <div v-bind="infoValueAttr">{{ data.spatialCoverage.name }}</div>
                      <div class="place-name-caption">Place/Area Name</div>
                    </div>
                  </div>
                </template>
                <v-divider />
                <v-expansion-panels accordion flat>
                  <v-expansion-panel>
                    <v-expansion-panel-title color="text-overline">Extent</v-expansion-panel-title>
                    <v-expansion-panel-text>
                      <v-card-text v-if="boxLimits">
                        <v-row class="align-start">
                          <v-col cols="12" class="dataset-info pa-0">
                            <div v-bind="infoLabelAttr">North Latitude:</div>
                            <div v-bind="infoValueAttr" class="text-right">
                              {{ boxLimits.north }}°
                            </div>
                            <div v-bind="infoLabelAttr">East Longitude:</div>
                            <div v-bind="infoValueAttr" class="text-right">
                              {{ boxLimits.east }}°
                            </div>
                            <div v-bind="infoLabelAttr">South Latitude:</div>
                            <div v-bind="infoValueAttr" class="text-right">
                              {{ boxLimits.south }}°
                            </div>
                            <div v-bind="infoLabelAttr">West Longitude:</div>
                            <div v-bind="infoValueAttr" class="text-right">
                              {{ boxLimits.west }}°
                            </div>
                          </v-col>
                        </v-row>
                      </v-card-text>
                      <v-card-text v-if="point">
                        <v-row class="align-start">
                          <v-col cols="12" class="dataset-info">
                            <div v-bind="infoLabelAttr">Latitude:</div>
                            <div v-bind="infoValueAttr">{{ point.latitude }}°</div>
                          </v-col>
                          <v-col cols="12" class="dataset-info">
                            <div v-bind="infoLabelAttr">Longitude:</div>
                            <div v-bind="infoValueAttr">{{ point.longitude }}°</div>
                          </v-col>
                        </v-row>
                      </v-card-text>
                    </v-expansion-panel-text>
                  </v-expansion-panel>
                  <v-expansion-panel>
                    <v-expansion-panel-title color="text-overline">
                      Coordinate System
                    </v-expansion-panel-title>
                    <v-expansion-panel-text>
                      <v-card-text class="dataset-info one-col pa-0">
                        <div v-bind="infoLabelAttr">Coordinate System/Geographic Projection:</div>
                        <div v-bind="infoValueAttr">WGS 84 EPSG:4326</div>
                        <div v-bind="infoLabelAttr">Coordinate Units:</div>
                        <div v-bind="infoValueAttr">Decimal degrees</div>
                      </v-card-text>
                    </v-expansion-panel-text>
                  </v-expansion-panel>
                </v-expansion-panels>
              </v-card>
            </div>

            <div v-if="data.temporalCoverage" id="temporal" class="mb-6">
              <div class="sidebar-heading">Temporal Coverage</div>
              <v-card variant="outlined" border="grey thin">
                <v-card-text>
                  <v-timeline align-top density="compact" line-color="info">
                    <!-- The start date is required and the end date is optional, so an open-ended
                         period shows no End Date row. -->
                    <v-timeline-item
                      v-if="data.temporalCoverage.startDate"
                      dot-color="primary"
                      icon="mdi-calendar"
                      fill-dot
                    >
                      <div>
                        <strong>Start Date</strong>
                        <div>{{ parseDate(data.temporalCoverage.startDate) }}</div>
                      </div>
                    </v-timeline-item>
                    <v-timeline-item
                      v-if="data.temporalCoverage.endDate"
                      dot-color="orange-darken-2"
                      icon="mdi-calendar"
                      fill-dot
                    >
                      <div>
                        <strong>End Date</strong>
                        <div>{{ parseDate(data.temporalCoverage.endDate) }}</div>
                      </div>
                    </v-timeline-item>
                  </v-timeline>
                </v-card-text>
              </v-card>
            </div>

            <div v-if="citations.length" id="citation" class="mb-6">
              <div class="sidebar-heading">How to cite</div>

              <div v-for="(citation, index) of citations" :key="index" class="citation-card">
                <div class="citation-text">{{ citation }}</div>
                <div class="citation-actions">
                  <v-btn
                    class="citation-copy"
                    size="small"
                    variant="tonal"
                    color="accent"
                    :prepend-icon="copiedCitation === index ? 'mdi-check' : 'mdi-content-copy'"
                    @click="onCopyCitation(citation, index)"
                  >
                    {{ copiedCitation === index ? 'Copied' : 'Copy citation' }}
                  </v-btn>
                </div>
              </div>

              <div v-if="!published" class="citation-note">
                <v-icon class="citation-note__icon" size="16">mdi-information-outline</v-icon>
                <div>
                  When permanently published, this resource will have a formal Digital Object
                  Identifier (DOI) and will be accessible at the following URL:
                  <a :href="potentialDoiUrl" target="_blank" rel="noopener">{{
                    potentialDoiUrl
                  }}</a>.
                </div>
              </div>
            </div>

            <v-card v-if="data.license" id="license" variant="flat" class="mb-6">
              <v-card-title class="sidebar-heading pa-0">License</v-card-title>
              <div class="text-body-2 text-medium-emphasis">
                <a
                  v-if="safeUrl(data.license.url)"
                  :href="safeUrl(data.license.url)!"
                  target="_blank"
                  rel="noopener"
                >
                  {{ data.license.name }}
                </a>
                <template v-else>{{ data.license.name }}</template>
              </div>
              <img
                v-if="licenseBadge"
                :src="licenseBadge"
                :alt="data.license.name ?? 'License'"
                class="cc-badge mt-2"
              />
            </v-card>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.details-card {
  border-color: rgba(0, 0, 0, 0.08) !important;
}

.resource-type-icon {
  height: 32px;
  width: 32px;
}

.cc-badge {
  height: 32px;
  width: auto;
  display: block;
}

.section-heading {
  color: rgb(var(--v-theme-accent));
  letter-spacing: 0.05em;
  padding-bottom: 0.4rem;
  margin-bottom: 0.75rem;
  border-bottom: 2px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.sidebar-heading {
  color: rgb(var(--v-theme-accent));
  letter-spacing: 0.05em;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
  font-weight: 700;
  line-height: 1.375rem;
  text-transform: uppercase;
}

// Below 1280px the sidebar sections are interleaved with the main ones, in this order.
.single-col-layout {
  gap: 1.5rem;

  @media (max-width: 1279px) {
    gap: 0;

    > .page-content,
    > .sidebar,
    > .sidebar > div {
      display: contents;
    }

    #details {
      order: 1;
    }
    #description {
      order: 2;
    }
    #subject {
      order: 3;
    }
    #spatial {
      order: 4;
    }
    #temporal {
      order: 5;
    }
    #content {
      order: 6;
    }
    #funding {
      order: 7;
    }
    #collections {
      order: 8;
    }
    #collection-contents {
      order: 9;
    }
    #related {
      order: 10;
    }
    #citation {
      order: 11;
    }
    #license {
      order: 12;
    }
  }
}

.sidebar {
  flex-basis: 22rem;
  flex-shrink: 0;
  min-width: 0;

  @media (max-width: 1279px) {
    flex-basis: auto;
    width: 100%;
  }
}

.mobile-toc {
  background: rgb(var(--v-theme-surface));

  // The sidebar table of contents hides itself below 1100px. Show this select only in that range so
  // the two never overlap.
  @media (min-width: 1100px) {
    display: none !important;
  }
}

.page-content {
  flex-grow: 1;
  max-width: 100%;
  min-width: 0;

  // Below the desktop width the details grid is one column. Keep a small row gap so stacked label and
  // value pairs do not run together.
  &.is-sm {
    .dataset-info {
      grid-template-columns: 1fr;
      column-gap: 0;
      row-gap: 0.25rem;
    }

    .dataset-info__label {
      margin-top: 0.5rem;
    }

    .dataset-info__label:first-child {
      margin-top: 0;
    }
  }
}

:deep(.map-container) {
  height: 15rem;
}

.citation-card {
  padding: 1rem 1rem 0.75rem;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-left: 3px solid rgb(var(--v-theme-accent));
  border-radius: 4px;
  background-color: rgba(var(--v-theme-accent), 0.04);

  & + .citation-card {
    margin-top: 0.75rem;
  }
}

.citation-text {
  min-width: 0;
  word-break: break-word;
  font-size: 0.875rem;
  line-height: 1.6;
  color: rgba(var(--v-theme-on-surface), 0.87);
}

.citation-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 0.75rem;
}

// Fixed width so swapping the label to "Copied" does not resize the button.
.citation-copy {
  min-width: 9.5rem;
  letter-spacing: 0.03em;
  text-transform: none;
}

.citation-note {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.75rem;
  min-width: 0;
  font-size: 0.75rem;
  line-height: 1.5;
  color: rgba(var(--v-theme-on-surface), 0.6);

  // The DOI URL has no break opportunities and would otherwise widen the section.
  > div {
    min-width: 0;
    overflow-wrap: anywhere;
  }
}

.citation-note__icon {
  flex-shrink: 0;
  margin-top: 0.1rem;
  opacity: 0.7;
}

.dataset-info {
  display: grid;
  grid-template-columns: max-content 1fr;
  column-gap: 1.5rem;
  row-gap: 0.5rem;
  justify-content: start;
  align-items: baseline;
  align-content: baseline;

  &.one-col {
    grid-template-columns: 1fr;
    row-gap: 0.25rem;
  }
}

.dataset-info__label {
  letter-spacing: 0.05em;
  line-height: 1.4;
}

.place-name-caption {
  font-size: 0.6875rem;
  letter-spacing: 0.05em;
  line-height: 1.2;
  text-transform: uppercase;
  color: rgba(0, 0, 0, 0.5);
}

.dataset-info__value {
  line-height: 1.4;
}

:deep(#fileExplorer .v-sheet) {
  background-color: #f6f6f6 !important;
}

// Long URLs wrap at any character so they do not force a horizontal scrollbar. The relation label
// stays on one line.
.related-resources-table {
  :deep(.relation-label) {
    white-space: nowrap;
    padding-right: 1.5rem !important;
  }

  :deep(.relation-url),
  :deep(.relation-url a) {
    overflow-wrap: anywhere;
    word-break: break-word;
  }
}
</style>
