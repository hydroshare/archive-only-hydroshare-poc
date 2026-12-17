<template>
  <span class="highlighted-text">
    <template v-for="(part, index) in parts" :key="index"
      ><mark v-if="part.mark">{{ part.text }}</mark
      ><template v-else>{{ part.text }}</template></template
    >
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { markHits } from '../../util'

const props = withDefaults(
  defineProps<{
    text: string
    /** Texts to mark wherever they occur in `text`. */
    hits?: string[]
  }>(),
  { hits: () => [] },
)

const parts = computed(() => markHits(props.text, props.hits))
</script>
