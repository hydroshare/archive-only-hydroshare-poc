import { inject, type InjectionKey } from 'vue'

/** Public runtime configuration served by the service at /config.json. */
export interface AppConfig {
  appName: string
}

export const configKey: InjectionKey<AppConfig> = Symbol('app-config')

export async function loadConfig(fetchFn: typeof fetch = fetch): Promise<AppConfig> {
  const response = await fetchFn('/config.json')
  if (!response.ok) {
    throw new Error(`Failed to load /config.json (HTTP ${response.status})`)
  }
  return (await response.json()) as AppConfig
}

export function useConfig(): AppConfig {
  const config = inject(configKey)
  if (!config) {
    throw new Error('App config was not provided')
  }
  return config
}
