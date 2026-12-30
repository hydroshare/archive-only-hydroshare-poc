# 6580: File-based resource landing page

Issue: https://github.com/hydroshare/hydroshare/issues/6580 (M3 in the tech design). Size: L.
Branch: `6580-landing-page`.

## Goal

The issue's acceptance criteria:

- A service account for listing and reading the GCS buckets is created in IaC and used by the Vue app to read
  metadata.
- The file-based landing page is lifted from the POC branch (`6016-dedicated-landing-page`).
- Downloads are disallowed, edit functionality is removed.
- Anything read from the Django database or API (views, downloads, owners, profiles, bag URL and so on) is
  removed or re-sourced. The page renders only what is in `dataset_metadata.json` (and the bucket listing).

The design already settles the approach (tech design: Read paths, API or contract changes, Security, User
interface), so this plan follows it. Deviations are listed at the end (none expected).

Not in scope: home page and branding (M4), the README preview, file preview, file downloads, the JSON-LD tag,
analytics.

## Spike (first step, before porting)

Goal: confirm GCS accepts SDK-generated pre-signed URLs from the HMAC key, and that a browser can use them
without a CORS preflight. Done in a scratch directory (not the repo), against the dev buckets, with a temporary
service account and key (or the first Terraform apply from commit 2):

- generate a pre-signed `GetObject` URL for `<id>/.hsjsonld/dataset_metadata.json` and a pre-signed
  `ListObjectsV2` URL for `<id>/data/contents/` with `@aws-sdk/s3-request-presigner`, `forcePathStyle` and
  `requestChecksumCalculation: 'WHEN_REQUIRED'`, and check the URLs have no extra checksum parameters;
- `curl` both URLs (200 with the key, and the object-name condition denies a `data/contents/` file);
- check the status code for a missing object in each bucket (404 or 403), which the bucket fallback needs;
- `fetch` them from a page served on another origin (for example `localhost`) and confirm the browser makes no
  preflight and the dev bucket's existing CORS rule is enough;
- check the IAM split: list works with `roles/storage.legacyBucketReader`, and get works only under `.hsjsonld/`.

If it works, proceed. If not, stop and bring the options to the programmer. The fallback is signed request
headers, which needs the `platform-recipes` CORS header change (the headers `Authorization`, `x-amz-date`,
`x-amz-content-sha256`, `x-amz-user-agent`, `amz-sdk-invocation-id`, `amz-sdk-request` added to the bucket rule's
`response_header`, which also affects prod). Nothing is decided in that case.

### Spike result (2026-12-22, dev buckets, Node with the SDK; passed)

- Pre-signed `GetObject` and `ListObjectsV2` URLs from the HMAC key return 200 with a plain GET. The URLs carry
  the query parameters `X-Amz-*` and `x-id`, and no checksum parameters.
- Responses carry `Access-Control-Allow-Origin: *` and an `OPTIONS` preflight answers 200 with
  `GET,HEAD,POST,PUT,DELETE`, so the existing bucket CORS rule is enough. No `platform-recipes` change is needed.
  A plain GET with no custom request headers needs no preflight. Confirmed from Node only. The first run in a real
  browser (the landing page) is the final check.
- IAM scope works. With the key, `<id>/.hsjsonld/dataset_metadata.json` is readable (200), and a content file
  under `data/contents/`, `bagit.txt`, `readme.txt` and `.hsmetadata/*.json` all return 403 `AccessDenied`.
- A missing object returns 404 `NoSuchKey` (not 403) in both buckets, so the bucket fallback treats 404 as a miss.
  Only 404 is a miss. Anything else is an error.
- The condition grammar for `resource.name` has no `contains` or `matches`, so the binding uses `startsWith` and
  `endsWith` (see `terraform/storage.tf`).
- List responses are S3 XML (`Key`, `Size`, `CommonPrefixes`, `IsTruncated`, `NextContinuationToken`). With
  `MaxKeys=1` the continuation token is present, so pagination works as planned.
- Data findings from the dev buckets: a resource can have no `data/contents/` at all (the sample resource
  `582060f0...` has only bag files and metadata), and a resource can have no `.hsjsonld/dataset_metadata.json`
  (`01eee7ee...` has content files but no metadata file). The page must show "not available" for the second case
  and an empty file list for the first. Resource `f806a39e...` is in the published bucket (status `Published`,
  10 files) and not in the resource bucket (404), which exercises the published-first order.

## Decisions (agreed in research)

| Item | Decision |
|---|---|
| Source | Django repo `discovery-atlas/frontend` on `6016-dedicated-landing-page`, commit `670ce676d`. Ported into `frontend/` (not extracted with history). The commit goes in file headers and the README. |
| Storage access | A dedicated service account with an HMAC key, used by the browser through GCS's S3-compatible API. The SDK signs each request into a pre-signed URL (query string), and the browser fetches it with a plain GET. This needs no preflight and no bucket CORS header changes. The key is public. Not anonymous access. Confirmed by a spike first (see Spike). |
| Credential scope | List on both buckets, get only on `.hsjsonld/` objects. File contents cannot be read, so Preview and the README stay out (as in the design). |
| Config | `/config.json` gets only values the page uses: the storage endpoint, the two buckets and the key. There is no `readOnly` or download flag, because no code path reads one: the explorer is passed no download or preview callbacks. |
| Counts | View and download counts are dropped. |
| Owners, creator profiles | Dropped. No HydroShare profile links. Creator identifiers (ORCID and so on) come from the creator's `identifier` array in the file. |
| Alerts | Only "replaced by a newer version" and "an older version exists", derived from `relation`. All other Django-driven alerts are dropped. |
| Collections | Shown apart from other relations, each as a table of citations (the `description` of each entry, linked to `/resource/<id>` when the id can be read from the address): "This resource belongs to the following collections" from `isPartOf`, and "Collection contents" from `hasPart`. They sit after Funding and before Related Resources, have their own table of contents entries, and are not repeated in Related Resources. The original page's owner, sharing status and permission columns are not in the file, so they are not shown. |
| Explorer | `is-read-only`, no download, no zip, no bag, no preview, no get-file-URL action, no "View file metadata" (on the branch it sets state that nothing reads, so the menu item does nothing). |
| Table of contents | Kept: a sticky sidebar (`toc.vue`) on large screens and the "Jump to section" select on small ones. State in a composable, not Vuex ORM. |
| Route | `/resource/:resourceId`, the existing route. `ResourceView` hosts the page. |
| Not found | A resource whose metadata cannot be read shows "not available in this read-only deployment". |

## Findings from the sample file

Sample: `582060f00f6b443bb26e896426d9f62a/.hsjsonld/dataset_metadata.json` (dev resource bucket, public resource).

- Has `viewCount`, no `downloadCount`. Counts are dropped regardless.
- `creator` has no `identifier` in the sample (`null`). `contributor`, `relation`, `isPartOf` are present.
- `relation` entries are `{name: <HydroShare relation label>, description, url}`. The labels are in
  `hs_core/models.py` (`isVersionOf`: "This resource updates and replaces a previous version"; `isReplacedBy`:
  "This resource has been replaced by a newer version"). The url may be a HydroShare URL or a DOI URL.
- `dateCreated` and `dateModified` have time zones. `datePublished` is `null` for a non-published resource.
- The page template as ported does not render `contributor`, `relation` or `provider` (see "Audit" below).

## Approach

### Storage module (`frontend/src/storage.ts`)

The only module that talks to GCS, so it can later move to presigned URLs.

- `createStorageClient(config)`: an `S3Client` with `endpoint`, `forcePathStyle`, a placeholder region, the HMAC
  key as credentials and `requestChecksumCalculation: 'WHEN_REQUIRED'`. The client only signs. It never sends.
- `presign(command)`: `getSignedUrl` with a short expiry (the browser signs on each call, so the expiry only needs
  to cover the request).
- `fetchMetadata(resourceId)`: finds the bucket and returns the parsed metadata. It tries the published bucket
  first, then the resource bucket (two requests at most): pre-sign `GetObject` of
  `<id>/.hsjsonld/dataset_metadata.json`, then `fetch` it with a plain GET. A miss (404, or 403 if the spike
  shows GCS returns that) tries the next bucket. If the status is known (navigating from a result) it may start
  with the right bucket. Resources in other zones are not supported.
- `listFiles(bucket, resourceId)`: the branch's recursive listing (`readRootFolder`), with the same
  hidden-suffix filter and without the console logging. Each level pre-signs a `ListObjectsV2` URL (prefix and
  delimiter `/`), fetches it and parses the XML with `DOMParser` (`Contents` keys and sizes, `CommonPrefixes`,
  and `IsTruncated` with the continuation token for folders over 1000 objects).
- The `?_=Date.now()` cache-busting in the branch is dropped. A plain GET is cached by the browser and GCS
  according to the object's `Cache-Control`. If stale metadata shows up in testing, it is recorded as a
  follow-up (see the design's Caching).

### Service and Terraform

Service (`service/hs_discover_api/config.py`):

- New settings: `STORAGE_ENDPOINT_URL` (default `https://storage.googleapis.com`), `STORAGE_BUCKET_RESOURCE`,
  `STORAGE_BUCKET_PUBLISHED`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` (a `SecretStr`, public by
  design).
- `public_config()` adds a `storage` object with those five values (explicit allowlist, as today).
- Validation: the storage settings are optional so search-only runs still start, but `/config.json` omits
  `storage` when they are unset and the page shows a clear configuration error.

Terraform (`terraform/`):

- `google_service_account` `storage-reader`.
- `google_storage_hmac_key` for it. Its secret lands in state (restrict state access, per the design).
- On each of the two buckets (referenced by name, in the beta project):
  - `roles/storage.legacyBucketReader` (list) with no condition. It also grants `storage.buckets.get`.
  - `roles/storage.objectViewer` with an IAM condition limiting object names to `.hsjsonld/` (expression and
    the list/get split are verified with `terraform plan` and a test, see below).
- New variables: `storage_bucket_resource`, `storage_bucket_published`, optionally `storage_endpoint_url`.
- The key and bucket names are passed to Cloud Run as plain env vars (they are public).
- `terraform.tfvars`: dev bucket names `hydroshare-sandbox-dev-cloud-native-resource` and
  `hydroshare-sandbox-dev-cloud-native-published`.

Bucket CORS (done by the programmer in `platform-recipes`, see below).

### Frontend structure (`frontend/src/`)

```text
config.ts                          AppConfig gets `storage`
storage.ts                         S3 client, fetchMetadata, listFiles
resource/types.ts                  IResourceMetadata and parts (from the dataset_metadata.json shape)
resource/relations.ts              parse relation urls, find replaced-by and version-of
resource/format.ts                 parseDate, getStatusColor (from shared.ts)
composables/useResource.ts         loads metadata and files, loading and not-found state
composables/useToc.ts              toc items and ready flag (replaces User.$state.toc)
components/resource/ResourcePage.vue   from landing-page.vue
components/resource/AuthorProfile.vue  from cd.author-profile.vue (profile link removed)
components/resource/identifier-attrs.ts
components/resource/Toc.vue        from toc.vue (+ toc-active.ts)
views/ResourceView.vue             lays out the page and the TOC
public/img/cc-badges/              6 license badges
public/img/identifiers/            ORCID, ResearchGate, ResearcherID, Google Scholar icons
```

`constants.ts` already has the content type labels and logos used by the page (checked while porting).

### What is removed from `landing-page.vue`

- Everything listed in the research summary under Django-coupled parts: the `window.parent` reads and
  `postMessage`, `User` calls, the S3 proxy and cookie client, the Edit/Delete/Manage access buttons and
  dialogs, the owners block, view and download counts, the Downloads row, the alerts other than the two relation
  alerts, the README card and `readme-s3.ts`/`markdown.ts` (no `markdown-it`, `highlight.js`, `dompurify`,
  `github-markdown-css`), file preview and the file URL dialog, the explorer's download props, the iframe
  scrolling code, and `viewCount`/`downloadCount` query params.
- The CC badge and identifier icon URLs move from `/static/static/img/...` to `/img/...`.
- The "when published this resource will have a DOI" note stays (it is derived from the ID and status, not
  the database).

### Relation parsing (`resource/relations.ts`)

- `parseResourceId(url)`: returns the 32-hex resource ID from either a HydroShare URL (any
  `hydroshare.org` host, path `/resource/<id>`, optional trailing path or slash) or a DOI (`doi:`, `doi.org/` or
  `dx.doi.org/` followed by `10.4211/hs.<id>`). Anything else returns null.
- `findVersionLinks(relations)`: matches an entry's `name` to the two labels above (case-insensitive, trimmed)
  and returns `{ replacedBy, versionOf }` as `/resource/<id>` routes, or the original url when no ID can be
  parsed. Matching display text is brittle, so this is recorded as a risk in the Follow-ups.
- The alert links are internal router links.

### Audit (acceptance criterion: render everything in the file)

Every top-level field of the sample is checked against the page in a table in the commit message or PR:
rendered, deliberately not rendered (and why), or not applicable. The branch does not render `contributor`,
`relation` or `provider`. Agreed: render `relation` entries (label, description, link) in Related Resources,
since they are in the file and not in the database. Contributors and `provider` are listed in the audit table as
not rendered. `sharing_status`, `status`, `doi`, `additional_metadata`, `content_types` and `resource_id` are
checked against real files and listed the same way.

### Other

- Dependencies (approved): `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` and `pretty-bytes`. Nothing
  else is added beyond what #6579 installed (`dompurify`, `markdown-it`, `highlight.js` are not needed).
- Local development: the local stack has only the Atlas container. For now, `.env` points `STORAGE_*` at the dev
  buckets with the generated key (the dev buckets allow all origins). No MinIO container is added. A
  containerized store with seed data is a follow-up.

## Platform-recipes change (programmer)

None expected. The dev stack already has `resource_cors_allowed_origins = ["*"]`, and a pre-signed plain GET
needs only the existing origin match. Prod uses `["*"]` too. The spike confirms this. Only if it fails, and the
programmer chooses signed request headers, the `cors` block of `google_storage_bucket.zones` in
`module/data_stores.tf` needs these headers added. `module/` is shared, so that would also change prod's buckets:

```hcl
cors {
  origin = var.resource_cors_allowed_origins
  method = ["GET", "HEAD", "POST", "PUT", "DELETE"]
  response_header = [
    "Content-Type",
    "Content-Disposition",
    "X-CSRFToken",
    "Authorization",
    "x-amz-date",
    "x-amz-content-sha256",
    "x-amz-user-agent",
    "amz-sdk-invocation-id",
    "amz-sdk-request",
  ]
  max_age_seconds = 3600
}
```

The exact list would be confirmed first by trying it on one bucket with `gcloud storage buckets update <bucket>
--cors-file=cors.json` and loading a landing page from the local dev server.

## Tests

Unit tests with `vitest` (SDK and `fetch` mocked), `pytest` for the service:

- `relations`: HydroShare URLs (http, https, `www`, `beta`, trailing slash and path), DOI forms (`https://doi.org/`,
  `doi:`), non-matching urls, labels that match, case and whitespace, and no relations.
- `storage`: pre-signed URLs have the expected host, path, bucket and no extra headers or checksum parameters;
  `fetchMetadata` tries published then resource, stops at the first hit, returns null when both miss and
  propagates non-miss errors; `listFiles` parses canned `ListObjectsV2` XML (files, folders, truncation and
  continuation), builds the tree, hides the metadata suffixes and recurses. `fetch` is mocked.
- `useResource` and `useToc`: loading, not-found and error states, toc built from the fields present.
- `config`: `storage` is parsed.
- Components (`@vue/test-utils`, Vuetify, memory router): the page renders the sample file's fields; no Edit,
  Delete, Download or Preview controls exist; the replaced-by alert links to `/resource/<id>`; the not-found
  state; the TOC lists only present sections.
- Service: `/config.json` includes `storage` only when set and never the Atlas URL; settings validation.
- Terraform: `terraform fmt -check`, `validate`, and `plan` shown to the programmer.

Checked by hand in `make local-dev` against the dev buckets: sample resource (public), a published resource
(published bucket first), a missing ID, a private resource ID (still readable by design, see the design's
private metadata exposure), and a resource with creator identifiers.

## Commits

Each includes its tests. I run `make lint` and `make test` (and the Terraform checks) before proposing it and
ask before committing.

1. Spike result recorded in the plan (no repo change). Add the plan (this file) first.
2. Terraform: storage service account, HMAC key, bucket bindings and variables. Service: storage settings and
   `/config.json`, with tests. Frontend `AppConfig`. (The spike needs a key, so the programmer applies this
   first, or makes a temporary key for the spike.)
3. Add the storage module (client, pre-signing, `fetchMetadata`, `listFiles`) and the AWS SDK and presigner
   dependencies, with tests.
4. Add the resource types, format helpers and relation parsing, with tests.
5. Add `useResource`, `useToc` and the TOC component, with tests.
6. Port the landing page and author profile, the icons and badges, and wire `ResourceView`, with tests.
7. Local storage layer (see "Local storage" below), with tests for the seed logic.
8. Docs: README provenance, deploy guide (storage key, local storage), `.env.example`, manual checklist, issues
   found in `original-code-issues.md`, and the tech design's changes section.

## Local storage (added after commit 6)

The landing page reads the buckets from the browser, so a local stack without storage reads the beta buckets
with a real key, while search already runs on a local seeded Atlas. The local stack gets an S3-compatible store
with seeded buckets, so `make local-dev` needs nothing from beta.

**Spike (passed, 2026-12-30).** A throwaway SeaweedFS 4.59 container with its S3 gateway and filer:

- Pre-signed `GetObject` and `ListObjectsV2` (prefix and delimiter) from the SDK return 200, with `CommonPrefixes`
  for folders. A missing object is 404 `NoSuchKey`, a missing bucket 404 `NoSuchBucket`, a bad signature 403.
- CORS works with no configuration: the response reflects the request's `Origin`, and a preflight returns 200.
- Objects `PUT` through the filer's plain HTTP API (`/buckets/<bucket>/<key>`) create the bucket and are visible
  through the S3 gateway, so seeding needs no S3 signing and no new Python dependency.
- The image has no `wget` or `curl`, so there is no compose health check. The seed script waits for the filer.

**Design.**

| Part | Choice |
|---|---|
| Store | `chrislusf/seaweedfs`, pinned to `4.59`, as a `storage` service in `docker-compose.yml`: `server -s3 -filer`, a volume, an identities file in `docker/storage-local/s3.json` with a throwaway key. Ports bound to `127.0.0.1`: 8333 (S3) and 8888 (filer, for seeding). |
| Buckets | `local-resource` and `local-published`, mirroring the two buckets. |
| Seed source | The documents in `docker/atlas-local/seed` are the contents of each resource's `dataset_metadata.json` plus Atlas-only fields. `scripts/seed-local-storage.py` writes `<id>/.hsjsonld/dataset_metadata.json` from them (without `_s3_filepath` and `first_creator`), into the published bucket when the status is `Published` and otherwise the resource bucket, and a few small files under `<id>/data/contents/`, so search results and landing pages match. One resource has no files, to show the empty state. |
| Seed additions | A collection (`content_types` has `CollectionResource`, `hasPart` lists seeded resources) and a pair of versions (`isReplacedBy` and `isVersionOf` relations), added to the Atlas seed too, so search and the landing page show them. |
| Safety | The script refuses any host that is not local, like `seed-local-atlas.py`. It is idempotent: it removes objects under the seeded ids and writes them again. |
| Wiring | `make local-storage` (start the store, seed), called by `make local-dev`. `local-dev` and the compose `service` set `STORAGE_*` to the local store, whatever `.env` says, as they do for Atlas. `.env.example` documents the local values. |
| Tests | The seed logic is a pure function (documents to objects, bucket choice, file layout, Atlas-only fields removed), unit tested. The store itself is checked by hand with `make local-dev` and the manual checklist. |

**Not reproduced locally.** The IAM rule that lets the public key read only `dataset_metadata.json`. That stays a
beta check. SeaweedFS is a local development tool only. It is not deployed.

## Deploy (programmer)

1. Build and push the image, `terraform plan` and `apply`. The apply creates the service account, the HMAC key
   and the bindings.
2. Run the landing page section of the manual checklist through the proxy against beta.
3. Only if the spike fails: apply the `platform-recipes` CORS header change first (tested on one bucket).

## Risks

- GCS may not accept the SDK's pre-signed URLs as expected (the spike decides, see Spike above for the fallback).
- The IAM condition expression and the list/get split need a real test. If object conditions also block list, the
  fallback is listing without a condition and conditional get only.
- A pre-signed URL embeds the key id in the URL. That is no extra exposure, since the key is already public.
- GCS may return 403 instead of 404 for a missing object, which the bucket fallback must treat as a miss.
- Relation labels are display text. A change in Django would stop the version alerts silently.
- The storage key is public (a recorded POC shortcut). Private resources' metadata is readable by ID, as the
  design accepts.

## Open items

- The spike result (pre-signed URLs, no preflight, IAM split, missing-object status).
- The exact `creator.identifier` shape (needs a file that has one).

## Follow-ups (recorded after approval)

- **Collection table columns.** The collection tables show only the citation. A title link with authors and
  sharing status, as on the original page, needs each member's own metadata file (one or two requests per
  member, so it needs paging for large collections). Owners are not in any file.
- **Pre-signed URLs in the browser.** Signing in the browser uses the public key (a recorded shortcut). The
  design's service-side presigning replaces it, and `storage.ts` is the seam.
- **Relation labels.** The version alerts match display text and may need a stable key from the file.
- **`@cznethub/cznet-vue-core` develop.** The published 0.4.0 is enough for the read-only page (checked: with
  `isReadOnly` and no handler props the explorer shows a plain tree and no menu). `develop` adds `customActions`,
  `downloadZipped` and `downloadArchive`, which matter only if downloads or a get-file-URL action come back. If
  that needs an unreleased build, the option is a vendored `npm pack` tarball in `frontend/vendor/` pinned to a
  commit (the Docker build and CI copy only `frontend/`, so a `file:../..` link does not work, and the package
  has no `prepare` script for a git dependency).

## Deviations from the design

The design describes signed requests with the AWS SDK. This plan signs the same requests into pre-signed URLs
(query string) with the same key and scope, so the CORS headers change in `platform-recipes` is not needed. To be
recorded in the tech design's "Changes and diversions from the design" once the spike passes and you approve.
