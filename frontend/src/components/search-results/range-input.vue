<!--
  Ported from the HydroShare repository (https://github.com/hydroshare/hydroshare):
  discovery-atlas/frontend/src/components/search-results/cd.range-input.vue,
  develop 134c856b6 and 6016-dedicated-landing-page e8fd8d6db.
-->
<template>
  <div>
    <v-range-slider
      :model-value="modelValue"
      :class="{ 'grayed-out': !isActive }"
      :min="min"
      :max="max"
      color="primary"
      class="mb-1"
      step="1"
      track-size="1"
      thumb-size="15"
      hide-details
      @update:model-value="emit('update:modelValue', $event as [number, number])"
      @end="emit('end')"
    />
    <v-row :class="{ 'grayed-out': !isActive }">
      <v-col>
        <v-text-field
          :model-value="modelValue[0]"
          type="number"
          :min="min"
          :max="max"
          label="Start"
          variant="outlined"
          density="compact"
          focusable
          @update:model-value="emit('update:modelValue', [Number($event), modelValue[1]])"
          @blur="commit"
          @keyup.enter="commit"
        />
      </v-col>

      <v-col>
        <v-text-field
          :model-value="modelValue[1]"
          type="number"
          :min="min"
          :max="max"
          label="End"
          variant="outlined"
          density="compact"
          @update:model-value="emit('update:modelValue', [modelValue[0], Number($event)])"
          @blur="commit"
          @keyup.enter="commit"
        />
      </v-col>
    </v-row>
  </div>
</template>

<script setup lang="ts">
import { clampRange } from '../../util'

const props = withDefaults(
  defineProps<{
    modelValue: [number, number]
    isActive: boolean
    min?: number
    max?: number
  }>(),
  { min: 0, max: 0 },
)

const emit = defineEmits<{
  'update:modelValue': [value: [number, number]]
  /** The user finished changing the range. */
  end: []
}>()

/** Emits the range ordered and clipped to the limits, then signals the end of the change. */
function commit() {
  emit('update:modelValue', clampRange(props.modelValue, props.min, props.max))
  emit('end')
}
</script>

<style scoped>
.grayed-out {
  opacity: 0.55;
}
</style>
