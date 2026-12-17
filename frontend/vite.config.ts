import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// The service listens on 8080 locally (make local-service). Proxy the API and config to it so the
// SPA can use the same relative URLs as in production.
const service = 'http://localhost:8080'

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      '/api': service,
      '/config.json': service,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    server: { deps: { inline: ['vuetify', '@cznethub/cznet-vue-core'] } },
  },
})
