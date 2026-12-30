import { inject, type InjectionKey } from 'vue'

/** Read-only access to the resource buckets. The key is public and can only read metadata. */
export interface StorageConfig {
  endpointUrl: string
  bucketResource: string
  bucketPublished: string
  accessKeyId: string
  secretAccessKey: string
}

/** Public runtime configuration served by the service at /config.json. */
export interface AppConfig {
  appName: string
  /** Absent when the service has no storage settings, so the landing page cannot load resources. */
  storage?: StorageConfig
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
