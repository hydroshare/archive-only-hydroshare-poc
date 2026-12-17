<script setup lang="ts">
import { useRoute } from 'vue-router'
import SearchResults from '../components/search-results/search-results.vue'

const route = useRoute()
</script>

<template>
  <!-- The page is created again for each search, so it always starts from the URL. -->
  <SearchResults :key="route.fullPath" />
</template>
