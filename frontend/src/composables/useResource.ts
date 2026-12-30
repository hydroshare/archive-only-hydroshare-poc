import { ref, shallowRef } from 'vue'
import { isCollection } from '../resource/derive'
import type { IResourceMetadata } from '../resource/types'
import type { BucketZone, Storage, StoredEntry } from '../storage'

export type ResourceStatus = 'loading' | 'ready' | 'not-found' | 'error'

/**
 * Loads one resource: its metadata first, so the page can show as soon as it arrives, and then its
 * file list. The state belongs to the caller, so each resource page has its own.
 *
 * @param storage the storage to read from, or null when the service has no storage settings
 */
export function useResource(storage: Storage | null) {
  const status = ref<ResourceStatus>('loading')
  const resource = shallowRef<IResourceMetadata | null>(null)
  const zone = ref<BucketZone | null>(null)
  const error = ref<string | null>(null)

  const files = ref<StoredEntry[]>([])
  const filesLoading = ref(false)
  const filesError = ref<string | null>(null)

  // Each call to `load` takes the next number from this counter and keeps it. After every `await`, a
  // call whose number is no longer the latest knows a newer `load` has started, so it stops without
  // touching the state. Without this, a slow response for resource A could replace resource B's page.
  let latest = 0

  function reset() {
    resource.value = null
    zone.value = null
    error.value = null
    files.value = []
    filesLoading.value = false
    filesError.value = null
  }

  /**
   * Loads a resource by id and replaces the state.
   * @param preferred the bucket to try first, when it is known (for example from a search result)
   */
  async function load(resourceId: string, preferred?: BucketZone): Promise<void> {
    const loadId = ++latest
    status.value = 'loading'
    reset()

    if (!storage) {
      status.value = 'error'
      error.value = 'Storage is not configured, so resources cannot be loaded.'
      return
    }

    let fetched
    try {
      fetched = await storage.fetchMetadata(resourceId, preferred)
    } catch (e) {
      if (loadId !== latest) return
      console.error('Failed to load the resource metadata', e)
      status.value = 'error'
      error.value = 'The resource could not be loaded.'
      return
    }
    // A newer load has started. Drop this result.
    if (loadId !== latest) return

    if (!fetched) {
      status.value = 'not-found'
      return
    }
    if (
      typeof fetched.metadata !== 'object' ||
      fetched.metadata === null ||
      Array.isArray(fetched.metadata)
    ) {
      status.value = 'error'
      error.value = 'The resource metadata is not in the expected format.'
      return
    }

    resource.value = fetched.metadata as IResourceMetadata
    zone.value = fetched.zone
    status.value = 'ready'

    // A collection has no files of its own to list.
    if (isCollection(resource.value)) {
      return
    }

    filesLoading.value = true
    try {
      const listed = await storage.listFiles(fetched.zone, resourceId)
      if (loadId !== latest) return
      files.value = listed
    } catch (e) {
      if (loadId !== latest) return
      console.error('Failed to list the resource files', e)
      filesError.value = 'The files could not be loaded.'
    } finally {
      // Only the latest load owns the loading flag.
      if (loadId === latest) filesLoading.value = false
    }
  }

  return { status, resource, zone, error, files, filesLoading, filesError, load }
}
