<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ResourcePage from '../components/resource/resource-page.vue'
import ResourceToc from '../components/resource/resource-toc.vue'

const route = useRoute()
const resourceId = computed(() => String(route.params.resourceId))
</script>

<template>
  <div class="resource-layout">
    <ResourceToc />
    <!-- Keyed by the id, so opening another resource (for example a newer version) starts afresh. -->
    <ResourcePage :key="resourceId" :resource-id="resourceId" class="resource-content" />
  </div>
</template>

<style scoped>
.resource-layout {
  display: flex;
  align-items: flex-start;
  gap: 1.5rem;
}

/* Tighter on smaller laptops, so the space goes to the content. */
@media (max-width: 1439px) {
  .resource-layout {
    gap: 1rem;
  }
}

.resource-content {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
