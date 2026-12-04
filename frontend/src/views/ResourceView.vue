<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()
</script>

<template>
  <h1>Resource</h1>
  <p>
    Placeholder for the resource landing page: <code>{{ route.params.resourceId }}</code>
  </p>
</template>
