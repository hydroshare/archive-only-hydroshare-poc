<!--
  Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
  discovery-atlas/frontend/src/components/search/cd.search.vue,
  develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.
-->
<template>
  <v-combobox
    ref="searchInput"
    v-model="valueInternal"
    v-model:menu="menu"
    :items="hints"
    item-props
    item-title="key"
    item-value="key"
    density="compact"
    clearable
    :loading="isFetchingHints"
    hide-no-data
    variant="solo"
    v-bind="inputAttrs"
    no-filter
    hide-details
    @keydown.enter="onSearch"
    @click:clear="emit('clear')"
    @click="menu = true"
  >
    <template #item="{ props: itemProps, item }">
      <v-list-item
        v-bind="itemProps"
        density="compact"
        @pointerdown="onHintSelected($event, item.raw)"
        @keydown.enter="onHintSelected($event, item.raw)"
        @keydown.right="onHintRight(item.raw)"
      >
        <template #prepend>
          <v-icon
            size="x-small"
            :icon="item.raw.type === EnumHistoryTypes.DATABASE ? 'mdi-magnify' : 'mdi-history'"
          />
        </template>
        <template #title>
          <v-list-item-title
            :class="{ 'text-accent': item.raw.type !== EnumHistoryTypes.DATABASE }"
            class="font-weight-regular"
          >
            <span
              v-for="(part, index) in highlightParts(item.raw.key, valueInternal)"
              :key="index"
              :class="{ 'font-weight-bold': part.bold }"
              >{{ part.text }}</span
            >
          </v-list-item-title>
        </template>
        <template #append>
          <v-list-item-action
            v-if="item.raw.type !== EnumHistoryTypes.DATABASE"
            tabindex="-1"
            class="ma-0 pa-0"
          >
            <v-btn
              tabindex="-1"
              icon
              variant="text"
              size="x-small"
              @click.stop="deleteHint(item.raw)"
            >
              <v-icon>mdi-close</v-icon>
            </v-btn>
          </v-list-item-action>
        </template>
      </v-list-item>
    </template>

    <template v-if="appendSearchButton" #append>
      <v-list-item-action>
        <v-btn color="primary" @click="onSearch"> Search </v-btn>
      </v-list-item-action>
    </template>
  </v-combobox>
</template>

<script setup lang="ts">
import { from, fromEvent, type Subscription } from 'rxjs'
import { debounceTime, map, switchMap, tap } from 'rxjs/operators'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { VCombobox } from 'vuetify/components'
import { useSearch } from '../../composables/useSearch'
import { useSearchHistory } from '../../composables/useSearchHistory'
import { EnumHistoryTypes, type IHint, type ITypeaheadItem } from '../../types'
import { highlightParts } from '../../util'

const typeaheadDebounceTime = 500

const props = withDefaults(
  defineProps<{
    modelValue: string
    appendSearchButton?: boolean
    autoFocus?: boolean
    /** If `true`, `update:modelValue` is emitted on every keystroke, without debounce. */
    isEager?: boolean
    inputAttrs?: Record<string, unknown>
    targetField?: EnumHistoryTypes
  }>(),
  {
    appendSearchButton: true,
    autoFocus: false,
    isEager: false,
    inputAttrs: () => ({}),
    targetField: EnumHistoryTypes.TERM,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string | null]
  'hint-selected': [value: string | null]
  clear: []
}>()

const history = useSearchHistory()
const { typeahead } = useSearch()

const searchInput = useTemplateRef<InstanceType<typeof VCombobox>>('searchInput')

const valueInternal = ref<string | null>(props.modelValue || null)
const hints = ref<IHint[]>([])
const menu = ref(false)
const isFetchingHints = ref(false)
const rawDbHints = ref<ITypeaheadItem[]>([])
let typeaheadSubscription: Subscription | undefined

const localHints = computed<IHint[]>(() =>
  history.searchHints(valueInternal.value || '', props.targetField),
)

const dbHints = computed<IHint[]>(() => {
  const minCharacters = 3
  const value = (valueInternal.value ?? '').toLocaleLowerCase()

  const matches = rawDbHints.value
    .flatMap((item) => item.highlights ?? [])
    .flatMap((highlight) => highlight.texts)
    .filter(
      (text) =>
        text.type === 'hit' &&
        text.value.length > minCharacters &&
        text.value.toLowerCase().indexOf(value) >= 0,
    )
    .map((text) => text.value.toLowerCase())
    .filter((v) => v !== value && !localHints.value.some((h) => h.key === v))

  return [...new Set(matches)].slice(0, 10).map((key) => ({ type: EnumHistoryTypes.DATABASE, key }))
})

const typeaheadHints = computed<IHint[]>(() => {
  if (!valueInternal.value) {
    return localHints.value
  }
  return [...localHints.value, ...dbHints.value]
})

watch(valueInternal, () => {
  if (!valueInternal.value) {
    hints.value = localHints.value
  }
})

onMounted(async () => {
  try {
    await onTypeahead()
  } catch {
    // The hints stay as they are.
  }
  hints.value = typeaheadHints.value

  // Initially, set focus on the input, but hide the menu.
  if (props.autoFocus) {
    setTimeout(() => {
      searchInput.value?.focus()
      menu.value = false
    }, 0)
  }

  // https://www.learnrxjs.io/learn-rxjs/recipes/type-ahead
  if (searchInput.value) {
    typeaheadSubscription = fromEvent<Event>(searchInput.value.$el, 'input')
      .pipe(
        tap(() => {
          isFetchingHints.value = !!valueInternal.value
          // Show hints from local history while the database ones load.
          hints.value = localHints.value
          menu.value = true
          if (props.isEager) {
            emit('update:modelValue', valueInternal.value)
          }
        }),
        debounceTime(typeaheadDebounceTime),
        map((e) => (e.target as HTMLInputElement).value),
        switchMap(() => from(onTypeahead())),
      )
      .subscribe(() => {
        hints.value = typeaheadHints.value
        if (valueInternal.value) {
          isFetchingHints.value = false
        }
      })
  }
})

onBeforeUnmount(() => {
  typeaheadSubscription?.unsubscribe()
})

function onSearch() {
  menu.value = false
  emit('update:modelValue', valueInternal.value)
}

function onHintSelected(event: PointerEvent | KeyboardEvent, hint: IHint) {
  // Ignore clicks on the action buttons.
  if ((event.target as HTMLElement | null)?.classList.contains('mdi-close')) {
    return
  }

  valueInternal.value = hint.key
  isFetchingHints.value = !!valueInternal.value
  onSearch()
  emit('hint-selected', valueInternal.value)
}

function onHintRight(hint: IHint) {
  valueInternal.value = hint.key
  searchInput.value?.focus()
}

function deleteHint(hint: IHint) {
  history.deleteHint(hint.key, hint.type)
  hints.value = typeaheadHints.value
}

async function onTypeahead() {
  if (!valueInternal.value?.trim?.()) {
    isFetchingHints.value = false
    hints.value = typeaheadHints.value
    return
  }

  try {
    rawDbHints.value = await typeahead({ term: valueInternal.value, field: props.targetField })
    isFetchingHints.value = false
  } catch (e) {
    console.log(e)
  }
}
</script>
