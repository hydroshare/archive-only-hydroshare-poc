# 6578: API layer (search and typeahead)

Issue: https://github.com/hydroshare/hydroshare/issues/6578 (M1 in the tech design). Size: M.
Branch: `6578-api-layer`.

## Goal

Replace the hello world endpoint with the real read-only API, as in the issue's acceptance criteria:

- `GET /api/search` and `GET /api/typeahead`, with the same request and response shape as the Django
  endpoints in `hs_rest_api/discovery_atlas.py`.
- The endpoints are documented through an OpenAPI spec.
- The endpoints are tested for consistency against the Django endpoints.

Also in M1 (tech design): `/ready`, the Atlas secret in Secret Manager, and the Cloud Run to Atlas network path.

Not in scope: SPA changes (M2, the SPA keeps using the placeholder pages), GCS access, caching, rate limiting,
search payload projection, and any write or auth path.

## Decisions (agreed in research)

| Item | Decision |
|---|---|
| Paths | `/api/search`, `/api/typeahead` (as in the tech design, not the issue's `/search`). |
| Health | `/health` stays. Add `/ready`, which pings Atlas. Remove `/api/hello`. |
| Source | `hs_rest_api/discovery_atlas.py`, Django repo `develop` at commit `4529dc3c4`. Recorded in a header comment and the README. |
| Validation errors | `400 {"detail": "<message>"}`, as Django returns, not FastAPI's 422. Needed so error responses match. |
| OpenAPI | FastAPI's generated spec, served at `/api/openapi.json` and `/api/docs`. GET routes only. |
| `DOCS_ENABLED` | Setting (default `true`) that turns the OpenAPI spec and docs page on or off, so a deployment can hide them without a code change. |
| Local Atlas | A local container in `docker-compose.yml` for local development and tests. |
| Manual consistency check | A script that runs against beta only (not local, not CI). |
| `pymongo` | Added as a dependency (approved). |
| `mongomock` | Not decided. See "Decision for later". |

## Approach

### Configuration (`config.py`)

Add to `Settings` (all private, none appear in `public_config()`):

- `atlas_connection_url: SecretStr` (required for the deployed service), `atlas_db_name`,
  `atlas_collection` (default `discovery`), `atlas_search_index` (default `fuzzy_search`).
- `search_relevance_score_threshold` (0.3), `search_fuzzy_min_term_length` (10), and the `SEARCH_BOOST_*` values
  with the Django defaults: name 5, phrase name 15, description 3, phrase description 9, keywords 3, phrase
  keywords 9, creator name 5, first creator name 5, contributor name 5, creator name filter 5, first creator
  name filter 5, contributor name filter 4, keyword filter 3, funder name filter 3, date published 10.
- `docs_enabled` (default `true`).

`create_app` and `create_api_only_app` fail fast with a clear message if the Atlas settings are missing. The
tests that build an app pass a `Settings` object, so they are not affected.

### Query builder (`service/hs_discover_api/search_query.py`)

Port `SearchQuery` as is, with the Django parts replaced:

- `settings.SEARCH_*` and `SEARCH_FUZZY_MIN_TERM_LENGTH` become a small frozen `SearchTuning` object (built from
  `Settings`) passed to the model, so the builder stays a pure, testable unit.
- The index name comes from settings instead of the literal `fuzzy_search`.
- Keep the pipeline and the validators identical. Two things to check while porting: the model validator
  `validate_date_range` returns nothing (check how the installed pydantic treats that), and `paginationToken`
  is a required field that the view always passes.
- A `build_search_pipeline(query)` function adds the `$skip` (only without a `paginationToken`), `$limit` and
  `$lookup` stages, as the Django view does. The typeahead pipeline is a second function.
- `convert_objectid` is ported (recursive `ObjectId` to string).

### Mongo client (`service/hs_discover_api/mongo.py`)

A small class that holds one `MongoClient` and exposes the collection and a `ping()`. It is created at app
startup and passed to the routes (no module-level state, no import-time connection). It does not import
anything from Django.

### Routes (`api.py`)

- `GET /api/search`: the same query parameters as Django, declared explicitly so they appear in the OpenAPI
  spec (with the descriptions and enums from the swagger decorators). Repeated `contentType` and
  `creativeWorkStatus` parameters become lists. Returns the aggregate result as a JSON array.
- `GET /api/typeahead`: `term`, `field`. Same paths per field as Django (`creator`, `subject`, `funder`,
  otherwise name, description, keywords and creator name).
- Parameters are read as strings and parsed by the model, so an invalid integer or year gives the same 400 as
  Django, with `{"detail": ...}`. Registered as an exception handler for the validation error.
- `GET /ready`: pings Atlas, 200 or 503. `GET /health` is unchanged and does not touch Atlas.
- Routes are plain `def` (pymongo is blocking), so FastAPI runs them in its thread pool.
- Only GET routes. Other methods stay 405 and unknown paths under `/api` stay 404 (already covered by
  `spa.py`).

### Local Atlas (`docker-compose.yml`, `docker/`)

- Add a `mongodb` service that matches the HydroShare repo's `local-dev.yml`: the `mongodb/mongodb-atlas-local`
  image (which supports Atlas Search), root user `user` and password `pass`, port 27017, the same data, config
  and mongot volumes, and the same healthcheck. Local connection string: `mongodb://user:pass@mongodb:27017/`
  (local-only throwaway credentials, as in that repo).
- The `fuzzy_search` index definition and its `createIndex.js` are copied from `hs_discover/search_indexes/` in
  the Django repo (same commit, provenance in a header and the README). Like that repo, the compose file
  mounts the directory into the container and the index is created with `mongosh` and `createIndex.js` (a
  `make` target wraps the command).
- `scripts/seed-local-atlas.py`: loads a small set of JSON-LD seed documents
  (`docker/atlas-local/seed/*.json`, written to match the documents `collect_file_to_catalog` produces, with
  dates parsed). It is for local development and manual tests. The unit tests do not use it.
- `make up` starts the stack. `.env.example` gets the new variables (local connection string, no secrets).

### Consistency check (`scripts/compare-with-django.py`)

Runs the same list of requests against the Django beta endpoint
(`https://beta.hydroshare.org/hsapi/discovery-atlas/search`, and `.../typeahead`, public and without
authentication) and the new service, and compares them. Run by hand, against beta only.

- Inputs: the two base URLs (arguments or environment), with the new service reached through
  `gcloud run services proxy` and an optional identity token.
- Cases: a free-text term (short and 10+ characters, so fuzzy is exercised), a multi-word term (phrase
  boosts), each sort option, each filter, multiple `contentType` and `creativeWorkStatus`, a date range,
  pagination (`pageNumber`, and a `paginationToken` taken from the first response), the empty term, invalid
  input (checks the 400 status and `detail`), and typeahead for each `field`.
- Compares the status code and the response: same number of results, same document IDs in the same order,
  same keys, and scores within a tolerance. Prints a diff for each difference and exits non-zero if any case
  differs. Differences from data changing between the two calls are possible, so it reports and does not
  fail hard on results beyond the first page.
- Uses `httpx` (already a dev dependency). No secrets in the repo.
- The tech design calls this a one-time check. The script makes it repeatable. The result is recorded in the
  manual test checklist.

### Infrastructure (`terraform/`)

- A new Secret Manager secret `atlas-connection-url` in this project (Terraform creates the secret, with no
  version, and the programmer adds the value with `gcloud`), with `roles/secretmanager.secretAccessor` for the
  runtime service account. The existing `atlas-url` secret is in another project and is not reused. The value
  is a connection string for a new Atlas user that can only read the discovery collection.
- Cloud Run: the secret injected as `ATLAS_CONNECTION_URL`, the new non-secret variables from Terraform
  variables, and `/ready` as an additional check (the startup probe stays on `/health` so an Atlas outage does
  not stop deploys, to be confirmed with the programmer).
- Enable the Secret Manager API in `apis.tf`.
- The Atlas network path needs no change: the shared cluster's IP access list already has `0.0.0.0/0`, so Cloud
  Run can connect with the new user's credentials over TLS. `docs/deploy.md` records this and the check
  (`/ready` returns 200). If the list is ever restricted, a static egress IP (Cloud NAT with a reserved
  address and Direct VPC egress) is the replacement.
- The read-only Atlas database user is created by the programmer in Atlas. The doc describes the role needed
  (`read` on the discovery collection).

### Docs

- `README.md`: provenance for the copied query builder and index definition.
- `docs/deploy.md`: the secret, Atlas user and allowlist steps, and the post-deploy checks (`/ready`, a smoke
  search through the proxy, the comparison script).
- `tests/manual-checklist.md`: the search and typeahead items from the tech design's manual testing section.
- `AGENTS.md`: update the layout for the new files.

## Tests

All run in CI with no network and no database.

- **Query builder** (`tests/service/test_search_query.py`): for each input (term, short and long for fuzzy,
  multi-word for phrase boosts, each sort option and the default, each filter, multiple values, date ranges,
  pagination with and without a token, empty and whitespace values), assert the pipeline. Invalid input is
  rejected: bad years, end before start, page values of 0 or less.
- **Routes** (`tests/service/test_api.py`): with the collection replaced by a stub that records the pipeline
  and returns canned results (including an `ObjectId`), check the response shape, the 400 body for invalid
  input, the typeahead `field` handling, `/ready` (200, and 503 when the ping fails), `/health` without
  touching Atlas, 405 for non-GET methods, and that the OpenAPI spec lists only GET operations for the
  endpoints and the parameters match the model.
- **Config** (`tests/service/test_config.py`): Atlas settings required, defaults, and `public_config()` has no
  Atlas or search values.
- The existing tests for the hello endpoint are removed with it.
- Manual: the comparison script and checklist against beta, and local search against the container.

## Decision for later

`mongomock` does not implement `$search` (it is an Atlas-only stage), so it cannot exercise the pipeline we
care about. The planned tests use a recording stub instead. I will propose if there is anywhere `mongomock`
would help (for example `convert_objectid` or the `$skip`/`$limit`/`$lookup` stages) when we get to the route
tests, and you can decide then.

## Commits

Each commit includes its tests, and I run `ruff`, `mypy` and `pytest` (and `terraform fmt -check`, `validate`
and `plan` for the Terraform one) before proposing it. Always ask before committing.

1. Add Atlas and search settings, and the `pymongo` dependency.
2. Port the query builder and its tests.
3. Add the Mongo client, `/api/search` and `/api/typeahead`, and their tests. Remove `/api/hello`.
4. Add `/ready` and the OpenAPI docs.
5. Add the local Atlas container, index definition, seed data and seed script.
6. Terraform: secret, API, and Cloud Run environment. Show the `terraform plan`. The programmer then
   deploys it, so the comparison script in the next commit can run against the deployed service.
7. Add the comparison script, manual checklist and docs.

## Deploy (programmer)

Create the secret version and the read-only Atlas user, add the allowlist entry, build and push the image,
`terraform plan` and `apply`, then check `/ready`, run a smoke search through the proxy and run the comparison
script. Commands go in `docs/deploy.md`.

## Open items

- None. The Atlas network option is settled (no allowlist change, see Infrastructure).
