// Read access to the resource buckets, from the browser. This is the only module that talks to
// storage, so it can later be replaced by presigned URLs issued by the service.
//
// The metadata file and the file listing are read through GCS's S3-compatible API. Each request is
// signed into its URL (query string) with the read-only HMAC key from /config.json and then fetched
// with a plain GET, so the browser sends no custom headers and needs no CORS preflight.
//
// Provenance: the file listing and the hidden file filter are ported from the HydroShare repository
// (https://github.com/hydroshare/hydroshare), discovery-atlas/frontend/src/components/landing-page/
// shared.ts (`readRootFolder`), 6016-dedicated-landing-page 670ce676d.

import { GetObjectCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import type { StorageConfig } from './config'

/** Which bucket holds a resource. Published resources are in their own bucket. */
export type BucketZone = 'published' | 'resource'

/** A file in the listing, in the shape the file explorer reads (it adds `key` itself). */
export interface StoredFile {
  name: string
  isUploaded: true
  file: null
  uploadedSize: number
}

/** A folder in the listing. */
export interface StoredFolder {
  name: string
  isUploaded: true
  children: StoredEntry[]
}

export type StoredEntry = StoredFile | StoredFolder

export interface FetchedMetadata {
  /** The bucket the metadata was found in. */
  zone: BucketZone
  /** The parsed `dataset_metadata.json`. */
  metadata: unknown
}

export interface Storage {
  /**
   * Reads a resource's `dataset_metadata.json`. Tries the published bucket and then the resource
   * bucket (or the other way round when `preferred` is `'resource'`), because a link has only the id.
   * @returns the metadata and the bucket it came from, or null when neither bucket has it
   * @throws StorageError for any failure other than a missing object, and for invalid JSON
   */
  fetchMetadata(resourceId: string, preferred?: BucketZone): Promise<FetchedMetadata | null>
  /**
   * Lists a resource's content files and folders (`<id>/data/contents/`), with folders expanded.
   * @throws StorageError if a listing request fails
   */
  listFiles(zone: BucketZone, resourceId: string): Promise<StoredEntry[]>
}

export class StorageError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'StorageError'
  }
}

/** Seconds a signed URL stays valid. It is used immediately, so this only needs to cover the request. */
const URL_EXPIRY_SECONDS = 60

/** Files that HydroShare writes for its own use and that are not content. */
const HIDDEN_FILE_SUFFIXES = [
  '_meta.xml',
  '_resmap.xml',
  'hs_user_metadata.json',
  '.hs_user_metadata.json',
  '_schema.json',
  '_schema_values.json',
]

function isHiddenFileName(name: string): boolean {
  const lower = name.toLowerCase()
  return HIDDEN_FILE_SUFFIXES.some((suffix) => lower.endsWith(suffix))
}

function text(parent: Element, tag: string): string | undefined {
  return parent.getElementsByTagName(tag)[0]?.textContent ?? undefined
}

interface ListPage {
  files: { key: string; size: number }[]
  folders: string[]
  nextToken?: string
}

function parseListPage(xml: string): ListPage {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new StorageError('The file listing is not valid XML')
  }
  const root = doc.documentElement
  const files = Array.from(root.getElementsByTagName('Contents')).map((item) => ({
    key: text(item, 'Key') ?? '',
    size: Number(text(item, 'Size') ?? 0),
  }))
  const folders = Array.from(root.getElementsByTagName('CommonPrefixes')).map(
    (item) => text(item, 'Prefix') ?? '',
  )
  // `IsTruncated` and `NextContinuationToken` are children of the root, so the lookup finds them.
  const truncated = text(root, 'IsTruncated') === 'true'
  return { files, folders, nextToken: truncated ? text(root, 'NextContinuationToken') : undefined }
}

export function createStorage(config: StorageConfig, fetchFn: typeof fetch = fetch): Storage {
  // The client only signs. Nothing is sent through it.
  const client = new S3Client({
    region: 'auto',
    endpoint: config.endpointUrl,
    forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    // Do not add checksum parameters to the signed URL.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })

  const buckets: Record<BucketZone, string> = {
    published: config.bucketPublished,
    resource: config.bucketResource,
  }

  /** Fetches a signed URL with a plain GET. */
  async function get(url: string): Promise<Response> {
    try {
      return await fetchFn(url)
    } catch (error) {
      throw new StorageError(`The storage request failed: ${(error as Error).message}`)
    }
  }

  const signing = { expiresIn: URL_EXPIRY_SECONDS }

  async function fetchMetadata(
    resourceId: string,
    preferred: BucketZone = 'published',
  ): Promise<FetchedMetadata | null> {
    const zones: BucketZone[] =
      preferred === 'published' ? ['published', 'resource'] : ['resource', 'published']
    for (const zone of zones) {
      const response = await get(
        await getSignedUrl(
          client,
          new GetObjectCommand({
            Bucket: buckets[zone],
            Key: `${resourceId}/.hsjsonld/dataset_metadata.json`,
          }),
          signing,
        ),
      )
      if (response.status === 404) {
        continue
      }
      if (!response.ok) {
        throw new StorageError(
          `Failed to read the metadata (HTTP ${response.status})`,
          response.status,
        )
      }
      try {
        return { zone, metadata: await response.json() }
      } catch {
        throw new StorageError('The metadata file is not valid JSON')
      }
    }
    return null
  }

  /** Reads every page of one folder level. */
  async function listLevel(zone: BucketZone, prefix: string): Promise<ListPage> {
    const all: ListPage = { files: [], folders: [] }
    let token: string | undefined
    do {
      const response = await get(
        await getSignedUrl(
          client,
          new ListObjectsV2Command({
            Bucket: buckets[zone],
            Prefix: prefix,
            Delimiter: '/',
            ContinuationToken: token,
          }),
          signing,
        ),
      )
      if (!response.ok) {
        throw new StorageError(
          `Failed to list the files (HTTP ${response.status})`,
          response.status,
        )
      }
      const page = parseListPage(await response.text())
      all.files.push(...page.files)
      all.folders.push(...page.folders)
      token = page.nextToken
    } while (token)
    return all
  }

  async function listFolder(zone: BucketZone, prefix: string): Promise<StoredEntry[]> {
    const page = await listLevel(zone, prefix)

    const files: StoredFile[] = page.files
      // S3 clients create a zero-byte object named like the folder to represent it.
      .filter((item) => item.key !== prefix)
      .map((item) => ({ ...item, name: item.key.slice(prefix.length) }))
      .filter((item) => item.name.length > 0 && !isHiddenFileName(item.name))
      .map((item) => ({ name: item.name, isUploaded: true, file: null, uploadedSize: item.size }))

    const folders: StoredFolder[] = await Promise.all(
      page.folders.map(async (folderPrefix) => ({
        name: folderPrefix.slice(prefix.length).replace(/\/$/, ''),
        isUploaded: true as const,
        children: await listFolder(zone, folderPrefix),
      })),
    )

    return [...folders, ...files]
  }

  return {
    fetchMetadata,
    listFiles: (zone, resourceId) => listFolder(zone, `${resourceId}/data/contents/`),
  }
}
