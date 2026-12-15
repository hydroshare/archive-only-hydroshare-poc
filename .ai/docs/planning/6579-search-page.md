# 6579: Search page (port the Discover app)

Issue: https://github.com/hydroshare/hydroshare/issues/6579 (M2 in the tech design). Size: L (the tech design
says M, but the port is a rewrite of the state layer and the root components, see the Changes section of the
tech design).
Branch: `6579-search-page`.

## Goal

The issue's acceptance criteria:

- The search page uses the existing Discover Vue app code.
- It is a first-class component of our SPA, not an iframe.
- It uses the endpoints built in #6578 (`/api/search`, `/api/typeahead`).
- It does not use legacy Vue 2 patterns.

The page replicates the behavior of the Discover search page in HydroShare as closely as possible: free-text
search with typeahead and history hints, sort, all filters, the results table with expanded rows, the spatial
coverage map, infinite scroll, and the URL query parameters.

Not in scope: the resource landing page (M3), home page and branding (M4), the read-only flag (nothing on the
search page edits or downloads), authentication, and the search payload projection (a follow-up).

## Decisions (agreed in research)

| Item | Decision |
|---|---|
| Source | Django repo `discovery-atlas/frontend`, mainly `develop`. Where the `6016-dedicated-landing-page` branch is better, take that. It has the search components already converted to `<script setup>`. Both commits recorded in the README and in file headers. |
| Approach | Port into `frontend/`, not extract with history (the class components, state and iframe parts are rewritten). |
| State | Plain composables (`ref` and `reactive`), no store library. Pinia can replace them later if needed, because components only use the composables' return values. |
| Components | `<script setup lang="ts">`. No `vue-facing-decorator`, Vuex, Vuex ORM, `vue-demi`, `vue-i18n`, `vue-cookies`, `vue-timeago3`, `vue-browser-detect-plugin`, `vite-ssg`, or the unplugin auto-imports. |
| UI library | Vuetify 3 (3.13.x, matching the 6016 branch). Not Vuetify 4. |
| `@cznethub/cznet-vue-core` | Pinned to the published `0.4.0`, used for toasts (`Notifications`, `CzNotifications`) and the styles import, as on 6016. The owner will publish a new version later with the landing page changes. A spike at the start checks it resolves cleanly (see below). |
| Result card link | Internal route `/resource/:resourceId` (placeholder page until M3), no `target`. Not the DOI link. |
| Default filters | Keep `sortBy=datePublished&order=desc&a=Published` when the URL has no query parameters. |
| Iframe code | Dropped: `window.parent.postMessage`, `host-viewport`, `target="_top"`, `APP_ORIGIN`. |
| Auth code | Dropped: `User` model, `guards.ts`, login and auth-redirect components. |
| Footer | Not ported (M4 builds the footer from configuration). |
| Unused endpoints | `typeahead_creator`, `content-types` and `isFetchingContentTypes` are not ported (no callers, and our service has no such routes). |
| Tests | Unit tests with `vitest` (`fetch` mocked). The programmer inspects the page in `make local-dev`. |

## Spike (first step, before porting)

Goal: confirm `@cznethub/cznet-vue-core@0.4.0` works with Vuetify 3. In a scratch directory (not the repo):

- install it with `vuetify@3.13.x`, and check `npm ls vuetify` for a second copy (the published package lists
  `vuetify ^4.1.5` as a dependency and `^3.9.0` as a peer);
- import `Notifications` and `CzNotifications` in a small page and show a toast;
- check whether the peer `vue-facing-decorator` is needed at runtime for those two exports.

If it resolves cleanly, proceed. If not (two Vuetify copies, or breakage), stop and bring the options to the
programmer (use `v-snackbar` for toasts now, or wait for the new publish). Nothing is decided in that case.

## Approach

### Dependencies (for approval)

Runtime: `vuetify` 3.13.x, `@cznethub/cznet-vue-core` 0.4.0, `@mdi/font`, `leaflet`, `leaflet.fullscreen`,
`rxjs` (typeahead debounce, kept to match behavior), `@vueuse/core` only if the intersection observer
helper (`v-intersect` is a Vuetify directive, so likely not needed). Peers of `cznet-vue-core` that
the spike shows are required (for example `@jsonforms/*` and `vue-facing-decorator`) are added only if the
two imports need them, and stated in the commit.
Dev: `vite-plugin-vuetify`, `sass`, `@types/leaflet`.
`@fortawesome/fontawesome-free` only if the ported markup uses `fa` icons (checked while porting, otherwise
dropped).

### Layout in `frontend/src/`

```text
config.ts                    existing, unchanged for now
main.ts                      add Vuetify plugin and cznet-vue-core styles
plugins/vuetify.ts           createVuetify with the theme and icon sets
constants.ts                 API_BASE ('/api'), ENDPOINTS, MIN_YEAR, MAX_YEAR, content type and sharing labels and images
types.ts                     ISearchParams, ITypeaheadParams, IResult, EnumShortParams, EnumHistoryTypes
util.ts                      getQueryString, formatDate
composables/
  useSearch.ts               results, search(), fetchMore(), typeahead(), abort handling, result parsing
  useSearchFilters.ts        filter ranges and open panels, persisted
  useSearchHistory.ts        history log, hints, delete, persisted
  persisted.ts               small localStorage-backed ref helper
components/search/search-box.vue            (from cd.search.vue)
components/search-results/search-results.vue
components/search-results/search-sidebar.vue
components/search-results/range-input.vue
components/search-results/spatial-coverage-map.vue
components/search-results/filter.ts
views/SearchView.vue         mounts the results page
public/img/                  the content type, sharing status and spatial icons the page uses
assets/css/                  the Vuetify settings and the global styles the page needs
```

### State (composables)

- `useSearch`: module-level `reactive` state holding `results`. `search(params)` aborts the in-flight request,
  fetches `ENDPOINTS.search`, parses with `parseResult` (ported from `Search._parseResult`, a pure exported
  function) and returns whether there may be more pages. `fetchMore(params)` appends the next page using the
  last result's pagination token. `typeahead(params)` returns the raw list. Failures are logged as today, and
  the toast shown by the page stays.
- `useSearchFilters`: the publication year, data coverage and creation date ranges, and the open panels,
  persisted to localStorage under the app name, with the same defaults.
- `useSearchHistory`: `log`, `searchHints(text, type)` and `deleteHint(key)`, persisted. Keeps the existing
  hint rules (most recent first, type filter, substring match, 10 when empty) and the migration of entries
  without a valid type.
- `persisted.ts`: `usePersistedRef(key, default)` with `JSON` parse and stringify, tolerant of bad or missing
  stored values.

### Components

Port from the 6016 branch's `<script setup>` versions (compared against `develop`), then:

- Replace `Search.$state`, `SearchResults.commit` and `SearchHistory.*` with the composables.
- Replace the `Notifications` import with the one from `cznet-vue-core`, same as today.
- Replace `$t(...)` with the literal text.
- Result name link: `<RouterLink :to="{ name: 'resource', params: { resourceId: item.id } }">`.
- Remove `sendRouteParams` and the iframe handling.
- Remove the unused `typeahead_creator` and `content-types` references.
- Keep the route-query logic (`EnumShortParams`, `Filter.loadFromRoute`) so URLs behave as in HydroShare.

The router's `/search/` route adds a `beforeEnter` guard that redirects an empty query to
`?sortBy=datePublished&order=desc&a=Published`.

### Build and dev

- `vite.config.ts`: add `vite-plugin-vuetify` with the settings file for styles. Existing proxy of `/api` and
  `/config.json` stays.
- The app header and the placeholder home page from M0 stay (M4 replaces them). The header keeps its links.
- `API_BASE` is the relative `/api`, so no `VITE_APP_*` build variables are needed for the search page.

### Docs

- README: provenance rows for the ported files (source repo, `develop` commit and the 6016 commit).
- Provenance header comment in each ported file.
- `tests/manual-checklist.md`: add a search page section (default view, filters, sort, typeahead, history, map,
  infinite scroll, URL round trip, card link to the resource placeholder).
- The tech design's Follow-ups and "Changes and diversions" are updated only for anything new found while
  porting, after approval (see the Deviations rule in AGENTS.md).

## Tests

All unit tests with `vitest`, `fetch` mocked, run by `make test`:

- `util`: `getQueryString` (primitives, arrays, falsey values dropped, encoding) and `formatDate`.
- `parseResult`: a canned API document maps to the `IResult` fields, including missing optional fields,
  keywords as strings and objects, and the pagination token.
- `useSearch`: `search` calls the right URL, aborts a previous request, returns the has-more flag, and
  `fetchMore` appends and sends the last token. `typeahead` returns the list. Non-OK responses are handled.
- `useSearchFilters` and `useSearchHistory`: defaults, persistence round trip, corrupt stored values, hint
  rules and the type migration.
- `filter.ts`: loading each filter type from a route query and writing it back (the URL round trip).
- Components (`@vue/test-utils` with Vuetify and a memory router): results render from a mocked response, the
  name link goes to `/resource/:id`, the empty state, the default-query redirect, sort and filter changes
  update the query, and a filter change triggers a new search.
- Router: `/search/` with no query redirects to the default filters, and an explicit query is left alone.

The map is checked by hand in `make local-dev`, because Leaflet needs a real layout.

## Commits

Each commit includes its tests. I run `eslint`, `vue-tsc`, `vitest` and prettier (`make lint` and `make test`)
before proposing it, and always ask before committing.

1. Spike result recorded in the plan (no repo change), then add Vuetify, `cznet-vue-core` and the other
   approved dependencies, the Vuetify plugin and theme, and the build config. The existing tests still pass.
2. Add the shared types, constants, util and `parseResult`, with tests.
3. Add the persisted helper, `useSearch`, `useSearchFilters` and `useSearchHistory`, with tests.
4. Port the filter model, range input and search box, with tests.
5. Port the sidebar and results page (table, expanded rows, sort, infinite scroll, internal links) and wire
   `SearchView` and the default-query redirect, with tests.
6. Port the spatial coverage map, the icons and images.
7. Docs: README provenance, manual checklist.

## Deploy (programmer)

Build and push the image, `terraform plan` and `apply` (no infrastructure change expected), then run the
manual checklist's search section through the proxy against beta. Local check first with `make local-dev`.

## Open items

- The spike result (whether `cznet-vue-core` 0.4.0 resolves cleanly with Vuetify 3).
- Whether `@fortawesome/fontawesome-free` and `@vueuse/core` are needed (decided while porting).
- The exact `develop` and 6016 commits recorded for provenance (taken at port time).
