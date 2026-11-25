import { createApp } from 'vue'
import App from './App.vue'
import { configKey, loadConfig } from './config'
import { createAppRouter } from './router'

async function start() {
  const root = document.getElementById('app')!
  try {
    const config = await loadConfig()
    document.title = config.appName
    createApp(App).provide(configKey, config).use(createAppRouter()).mount(root)
  } catch (error) {
    console.error(error)
    root.textContent = 'Unable to load the application configuration.'
  }
}

void start()
