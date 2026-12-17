import { createApp } from 'vue'
import '@cznethub/cznet-vue-core/styles'
import App from './App.vue'
import { configKey, loadConfig } from './config'
import { createAppVuetify } from './plugins/vuetify'
import { createAppRouter } from './router'

async function start() {
  const root = document.getElementById('app')!
  try {
    const config = await loadConfig()
    document.title = config.appName
    createApp(App)
      .provide(configKey, config)
      .use(createAppVuetify())
      .use(createAppRouter())
      .mount(root)
  } catch (error) {
    console.error(error)
    root.textContent = 'Unable to load the application configuration.'
  }
}

void start()
