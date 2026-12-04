<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
import { useConfig } from './config'

const config = useConfig()
</script>

<template>
  <header>
    <strong>{{ config.appName }}</strong>
    <nav>
      <RouterLink to="/">Home</RouterLink>
      <RouterLink to="/search/">Search</RouterLink>
    </nav>
  </header>
  <main>
    <RouterView />
  </main>
</template>

<style>
body {
  font-family: system-ui, sans-serif;
  margin: 0;
}

header {
  display: flex;
  gap: 2rem;
  align-items: center;
  padding: 1rem 2rem;
  border-bottom: 1px solid #ddd;
}

nav {
  display: flex;
  gap: 1rem;
}

main {
  padding: 2rem;
}
</style>
