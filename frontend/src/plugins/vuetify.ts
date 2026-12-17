import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify, type ThemeDefinition } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { aliases, mdi } from 'vuetify/iconsets/mdi'

export const lightTheme: ThemeDefinition = {
  dark: false,
  colors: {
    primary: '#1976d2',
    surface: '#ffffff',
    navbar: '#cfd8dc',
    accent: '#4bb5c1',
    'accent-darken-1': '#2a7c87',
  },
}

/**
 * All components are registered globally because the cznet-vue-core components resolve Vuetify
 * components by name (for example `v-checkbox`) at runtime.
 */
export function createAppVuetify() {
  return createVuetify({
    components,
    directives,
    theme: {
      defaultTheme: 'lightTheme',
      themes: { lightTheme },
      variations: { colors: ['primary', 'secondary'], lighten: 4, darken: 4 },
    },
    icons: { defaultSet: 'mdi', aliases, sets: { mdi } },
  })
}
