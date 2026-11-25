<script setup lang="ts">
import { useConfig } from '../config'

const config = useConfig()
</script>

<template>
  <h1>Welcome to {{ config.appName }}</h1>
  <p>Placeholder for the app home page.</p>
</template>
