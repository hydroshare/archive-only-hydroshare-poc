# Issues found in the original code

Problems found in the HydroShare repository's Discover app (`discovery-atlas/frontend`) while porting it to
this repository. They are recorded so the fixes can be brought back to HydroShare. Each entry says what the
issue is, where it is, its status in the POC, and what the POC does about it.

Commits compared: `develop` at `134c856b6` and `6016-dedicated-landing-page` at `e8fd8d6db`. Paths are
relative to `discovery-atlas/frontend/src/` unless stated. Entries say whether they were checked by reading
the code only, or also against running behavior or data.

Add an entry whenever a port turns up a bug, an oversight or a surprising behavior, even if the POC does not
fix it. Give it a status (Fixed in the POC, Ported as is, Not ported, or Worked around in the POC), and say
what the POC does and whether it deliberately differs from the original.

## Search

### 1. A failed search shows no error

- **Where:** `models/search.model.ts` (`Search.search`) and `components/search-results/cd.search-results.vue`
  (`pushSearchRoute`).
- **Issue:** `Search.search` catches every error, logs it and returns `undefined`. The page's "Failed to perform
  search" toast, and the code that clears the results, sit in a `try` around `router.push`, which does not
  throw for a failed fetch. The toast is unreachable for network and HTTP errors, and the previous results stay
  on screen.
- **Status:** Fixed in the POC.
- **POC:** `search` clears the results and throws, and the results page shows the toast. A search cancelled by a
  newer one is not an error.
- **Checked:** by reading the code.

### 2. Search history is keyed by text only, so the type flips

- **Where:** `models/search-history.model.ts` (`primaryKey = "key"`, `log`, `deleteHint`).
- **Issue:** One entry exists per text. Searching "streamflow" as a term and later as a subject keyword
  replaces the entry and changes its type, so the term box stops offering it. Deleting a hint also deletes it
  for every field.
- **Status:** Fixed in the POC.
- **POC:** Entries are keyed by type and text, so each field has its own history. `deleteHint` takes the type.
- **Checked:** by reading the code.

### 3. `fetchMore` throws when there are no results, and changes its argument

- **Where:** `models/search.model.ts` (`Search.fetchMore`).
- **Issue:** It reads `results[results.length - 1]._paginationToken`, which throws a `TypeError` if the list is
  empty (for example if infinite scroll fires first). It also writes `paginationToken` onto the params object
  it was given.
- **Status:** Fixed in the POC.
- **POC:** Returns false when there are no results, and builds a new params object.
- **Checked:** by reading the code.

### 4. The temporal coverage default does not match its slider

- **Where:** `models/search-results.model.ts` (state), `components/search-results/cd.search-results.vue`
  (the `dataCoverage` filter).
- **Issue:** The state defaults `dataCoverage` to 2010 up to this year, but the slider's minimum is 1900 and
  "clear" resets it to 1900 up to this year. Enabling the filter starts at 2010, and clearing and re-enabling
  starts at 1900.
- **Status:** Ported as is.
- **POC:** Kept both values (`useSearchFilters`). Unclear which is intended.
- **Checked:** by reading the code.

### 5. State and persistence leftovers

- **Where:** `models/persistedPaths.ts`, `components/search-results/cd.search-sidebar.vue`, `constants.ts`,
  `types.ts`.
- **Issue:**
  - `persistedPaths` lists `entities.search-results.sort`, but that state has no `sort`.
  - The sidebar reads `Search.$state.isFetchingContentTypes`, which is not in the `Search` state, so it is
    always `undefined`. `ENDPOINTS` also defines `typeaheadCreator` and `contentTypes`, which nothing calls.
  - `types.ts` contains an unused sample `$search` pipeline (`const a = [...]`).
- **Status:** Not ported.
- **POC:** None of these are ported.
- **Checked:** by reading the code and searching for callers.

### 6. Result dates have no time zone

- **Where:** `util.ts` (`formatDate`).
- **Issue:** The API returns datetimes without a zone (for example `2020-03-04T05:06:07.123`), and
  `new Date(...)` parses them as local time. A date stored at midnight UTC could show as the previous day in
  zones west of UTC.
- **Status:** Ported as is.
- **POC:** Ported as is.
- **Checked:** by reading the code and the service's output on seed data. Not checked against beta data.

### 7. Search hints are rendered as HTML (stored XSS)

- **Where:** `components/search/cd.search.vue` (`v-html="boldStart(item.raw.key, valueInternal)"`).
- **Issue:** The hint text is put into the page as HTML. `boldStart` only wraps the typed text in `<b>` and
  does not escape anything. Database hints come from the highlights of indexed metadata (resource names,
  descriptions, keywords and creator names, which resource owners write), so a resource whose text contains
  HTML or script runs it in the browser of anyone whose typeahead matches it. History hints are the
  visitor's own text.
- **Status:** Fixed in the POC.
- **POC:** `highlightParts` splits the text around the match and the template renders the parts as text.
  The tests check that markup in a hint is shown as text and creates no elements.
- **Checked:** by reading the code. Not tried against a live deployment.

### 8. The range input changes its props and the shared initial range

- **Where:** `components/search-results/cd.range-input.vue` (`modelValue[0] = +$event`, and the `range`
  computed, which swaps values in place), and the `clear` functions in `cd.search-results.vue`
  (`state.creationDate = INITIAL_RANGE`).
- **Issue:** The component edits the array it was given instead of emitting a new one. `clear` stores the
  shared `INITIAL_RANGE` constant itself as the filter value, so typing in a cleared range edits the constant.
  Later clears, and the defaults, then start from the edited values.
- **Status:** Fixed in the POC.
- **POC:** The component emits new arrays and never edits its props, and the filter and defaults use copies of
  `INITIAL_RANGE`.
- **Checked:** by reading the code.

### 9. A range in the URL with one value throws

- **Where:** `components/search-results/filter.ts` (`Filter.loadFromRoute`).
- **Issue:** A range parameter is read with `.map`, which assumes the router gave an array. A URL such as
  `?py=2010` gives a string, so `loadFromRoute` throws a `TypeError` while the page is being set up.
- **Status:** Ported as is.
- **POC:** Same as the original. Valid URLs, which always carry both values, work.
- **Checked:** by reading the code. Not run.

### 10. The search box never stops listening to typing

- **Where:** `components/search/cd.search.vue` (the `fromEvent(..., "input")` subscription).
- **Issue:** The subscription is never unsubscribed, so a typeahead request that is in flight when the
  component goes away can still update its state.
- **Status:** Fixed in the POC.
- **POC:** The subscription is closed when the component is unmounted.
- **Checked:** by reading the code.

### 11. Sorting by relevance is shown as ascending

- **Where:** `components/search-results/cd.search-results.vue` (`sortOptions`) and
  `hs_rest_api/discovery_atlas.py` (`SearchQuery`, the `relevance` sort).
- **Issue:** Choosing Relevance sets `order=asc`, like the other sorts. The API sets no sort for relevance, so
  Atlas returns the most relevant results first whatever the order is, which is descending. The URL and the
  page's state say ascending, which is not what the results do.
- **Status:** Fixed in the POC.
- **POC:** Relevance defaults to `desc`, so the URL and the results agree. The service still ignores `order`
  for relevance.
- **Checked:** by reading the code.

### 12. Results are rendered as HTML (stored XSS)

- **Where:** `components/search-results/cd.search-results.vue` (`highlight`, `highlightCreators`, and the
  `v-html` bindings for the title, first author, authors, contributors and abstract).
- **Issue:** `highlight` sets the field as `innerHTML` of a new element, reads its `textContent`, wraps the
  hits in `<mark>` and the page inserts the result with `v-html`. Reading `innerHTML` parses the field as HTML
  (an `<img onerror>` runs even on a detached element), and `textContent` turns escaped text such as
  `&lt;img ...&gt;` back into real markup, which `v-html` then renders. Nothing sanitizes it. Resource owners
  write these fields, so their markup runs in the browser of anyone whose search lists the resource.
- **Status:** Fixed in the POC.
- **POC:** `htmlToText` parses the field with `DOMParser`, which does not run anything, and keeps only its text.
  `HighlightedText` renders that text with the hits in `<mark>` elements and no `v-html`. The tests check that
  an escaped or raw tag in a title, author or abstract creates no element.
- **Checked:** by reading the code. Not tried against a live deployment.

### 13. The expanded row puts a `td` inside a `div`

- **Where:** `components/search-results/cd.search-results.vue` (the `expanded-row` slot,
  `<div class="d-table-row"><td ...>`).
- **Issue:** Vuetify renders the slot inside a `tr`, so the content should be a `td`. The page wraps the `td`
  in a `div` styled as a table row, which is invalid HTML. Vue's template compiler warns about it.
- **Status:** Fixed in the POC.
- **POC:** The slot is a `td` with `colspan="6"`.
- **Checked:** by the compiler warning when running the tests.

### 14. The map reads `type`, but the metadata has `@type`

- **Where:** `components/search-results/cd.spatial-coverage-map.vue` (`feature["type"]`), and
  `hs_cloudnative_schemas/schema/base.py` (`GeoShape` and `GeoCoordinates`, `alias="@type"`).
- **Issue:** The map decides whether to draw a point or a box from `feature["type"]`. The metadata is written
  with `by_alias=True`, so the key is `@type`. If the indexed documents keep `@type`, `type` is undefined and
  nothing is drawn.
- **Status:** Worked around in the POC.
- **POC:** `parseSpatialCoverage` reads `@type` and falls back to `type`. The key inside `spatialCoverage.geo`
  is what tells a point (`GeoCoordinates`) from a box (`GeoShape`). The programmer reports that the documents
  have drifted: the schema now writes `@type`, but many existing documents still have `type`, so both are
  handled. Two seed documents now have a spatial coverage, written with `@type`.
- **Checked:** by reading the code, and the programmer's knowledge of the indexed documents. Not checked
  against beta data.

### 15. The map is never removed

- **Where:** `components/search-results/cd.spatial-coverage-map.vue`.
- **Issue:** The component creates a Leaflet map when it is shown and never calls `map.remove()`. Each time a
  result is expanded, the old map keeps its tile layers, controls and event listeners after the row closes.
- **Status:** Fixed in the POC.
- **POC:** The map is removed when the component is unmounted.
- **Checked:** by reading the code.

### 16. The satellite layer uses Google's tile servers directly

- **Where:** `components/search-results/cd.spatial-coverage-map.vue`
  (`https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}`).
- **Issue:** This is an unofficial Google Maps tile address, used without the Maps API. Google's terms do not
  allow that. Every visitor who opens a map also sends their address to Google and to OpenStreetMap.
- **Status:** Ported as is.
- **POC:** Same as the original, with the same layers. Kept for now while the POC is private, and recorded as a
  follow-up in the tech design. It needs a decision later: drop it, or use a provider that allows direct tile
  use.
- **Checked:** by reading the code. Not checked against Google's current terms.

### 17. The box order differs between the writers, and the code names it for one

- **Where:** `components/search-results/cd.spatial-coverage-map.vue` (`drawInitialShape`),
  `hs_core/hydroshare_schemaorg_adapter.py` (`to_dataset_spatial_coverage`, `develop` at `7785760f1`), and
  `hs_extract/hsextract/content_types/*/hs_cn_extraction.py`.
- **Issue:** A resource's own spatial coverage box is written `north east south west` (the adapter formats
  `{northlimit} {eastlimit} {southlimit} {westlimit}`). The aggregation extractors write `south west north east`.
  The map reads the box as `north east south west` and uses the two corners as latitude and longitude pairs, so the
  rectangle is right for both. The names are only right for a resource's own coverage.
- **Status:** Worked around in the POC.
- **POC:** The map reads the box as two corners, which is right for either order. The landing page labels a
  resource's own box as north, east, south and west (`getBoxLimits`), and says in its documentation that it must
  not be used for an aggregation's box.
- **Checked:** by reading the adapter and the extractors, and by the real metadata files the programmer
  provided, whose boxes are `north east south west`.

## Application shell and theme

### 18. Fonts and icons are loaded from a CDN, at a different version than the bundled one

- **Where:** `App.vue` (in the template, two `<link>` tags).
- **Issue:** The app links the Google Fonts Roboto stylesheet and `@mdi/font@6.x` from jsDelivr, while
  `package.json` bundles `@mdi/font` 7.4. This adds an external runtime dependency, and the two icon versions
  can differ.
- **Status:** Not ported.
- **POC:** Not ported. Icons come from the bundled `@mdi/font`.
- **Checked:** by reading the code.

### 19. The light theme `surface` color is missing its `#`

- **Where:** `modules/vuetify.ts` (`surface: "FFF"`).
- **Issue:** Vuetify expects a CSS color, so `FFF` is not valid.
- **Status:** Fixed in the POC.
- **POC:** Uses `#ffffff`.
- **Checked:** by reading the code.

### 20. The footer support email link does not interpolate

- **Where:** `components/base/cd.footer.vue` (`<a href="mailto:{{$t('footer.supportEmail')}}">`).
- **Issue:** Vue 3 does not interpolate `{{ }}` inside attributes, so the link is literally that text. It
  needs `:href="`mailto:${$t(...)}`"`.
- **Status:** Not ported.
- **POC:** The footer is not ported (it becomes configuration in M4).
- **Checked:** by reading the code only.

## Landing page branch (not part of search)

### 21. `sizeToBytes` mixes decimal and binary units

- **Where:** `util.ts` on `6016-dedicated-landing-page` (`sizeToBytes`).
- **Issue:** `kb = 1000` but `mb = 1024 * kb`, `gb = 1024 * mb` and `tb = 1024 * gb`, so "MB" is 1,024,000
  bytes and the larger units compound it.
- **Status:** Not ported.
- **POC:** Not ported yet (the landing page is M3).
- **Checked:** by reading the code.

### 23. Metadata URLs are used as links without checking the scheme (`javascript:`)

- **Where:** `components/landing-page/landing-page.vue` (`data.publisher.url`, `funding.funder.url`, the related
  resource `part.url` links, `data.license.url`) and `components/landing-page/cd.author-profile.vue`
  (`creator.affiliation.url`, `ident.url`, `creator.url`), on `6016-dedicated-landing-page` at `670ce676d`.
- **Issue:** The values come from `dataset_metadata.json`, which users edit, and are bound straight into `:href`. A
  value such as `javascript:...` becomes a link that runs script when clicked (stored XSS, as in #7 and #12).
- **Status:** Fixed in the POC.
- **POC:** `safeUrl` (`resource/format.ts`) returns a URL only when it is an absolute http or https address.
  Anything else is shown as text. This differs deliberately from the original.
- **Checked:** by reading the code, and by unit tests of `safeUrl`.

### 24. The author profile reads `creator.type`, but the metadata has `@type`

- **Where:** `components/landing-page/cd.author-profile.vue` (`props.creator?.type === "Organization"`), and
  `hs_cloudnative_schemas/schema/base.py` (`alias="@type"`), on `670ce676d`.
- **Issue:** Same cause as #14. The schema writes `@type`, so `type` is undefined and an organization is shown as a
  person.
- **Status:** Fixed in the POC.
- **POC:** The component reads `@type`.
- **Checked:** by reading the code and the schema. Not checked against a creator that is an organization in real
  data.

### 25. The resource type is read from `additionalType`, which does not hold it

- **Where:** `components/landing-page/landing-page.vue` (the comment "dataset_metadata.json's additionalType holds
  the HydroShare resource type", and `data.value?.additionalType || data.value?.["@type"]`), on `670ce676d`.
  The schema is `hs_cloudnative_schemas/schema/dataset.py` (`additionalType: Optional[AdditionalType]`).
- **Issue:** `additionalType` is an `AdditionalType`, which the extractors set to an aggregation type (for example
  `GEOGRAPHIC_RASTER`). The metadata files the programmer provided for this work have `additionalType: null`,
  and carry the resource type in `content_types` (for example `['GeoRasterLogicalFile', 'CompositeResource']`).
  The page therefore falls back to `@type`, and shows the wrong type and icon.
- **Status:** Worked around in the POC.
- **POC:** `getResourceType` reads the resource type from `content_types`. A collection is recognised by
  `CollectionResource` in `content_types`.
- **Checked:** by reading the schema and the extractors, and by the real metadata files. Not checked against every
  resource.

## In other repositories

### 22. `@cznethub/cznet-vue-core` 0.4.0 declares Vuetify twice

- **Where:** `cznethub/cznet-vue-core`, `package.json`.
- **Issue:** The published 0.4.0 lists `vuetify ^3.9.0` as a peer dependency and `vuetify ^4.1.5` as a
  dependency. A consumer on Vuetify 3 gets a second, nested Vuetify 4 that the library's own bundle imports.
  The `develop` source lists only a peer `^3.13.7`, so the published package does not match it. There are no git
  tags or release workflow linking a version to a commit.
- **Status:** Worked around in the POC.
- **POC:** `package.json` has an `overrides` entry that makes the library use the app's Vuetify.
- **Checked:** by installing the package in a scratch directory and in this repository.
