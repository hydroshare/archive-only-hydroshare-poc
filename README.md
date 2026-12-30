# Slim HydroShare POC

Slim HydroShare is a proof of concept for a lightweight, configurable version of HydroShare. The POC is
repository-only: it is read-only,
has no authentication, and reads data already produced by the existing HydroShare application (the beta
MongoDB Atlas index and the beta GCS buckets).

## Quick start

Requirements: `uv`, Node (see `.nvmrc`, use `nvm install` then `nvm use`), Docker, and for deployment
`terraform` and `gcloud`.

```sh
cp .env.example .env     # local configuration, never commit it
make setup               # install Python and frontend dependencies
make test                # unit tests
make lint                # static checks
make local-atlas         # local Atlas container with the search index and sample documents (port 27018)
make local-storage       # local S3-compatible store (SeaweedFS) with the sample resources' files (port 8333)
make local-dev           # local Atlas and store, then the API (:8080) and the Vite frontend together, with reload
make up                  # or: the whole stack in containers at http://localhost:8080
pre-commit install       # optional: run checks before each commit
```

Run `make help` to list every target.

## Run the app locally

Needs only Docker, `uv` and Node. It does not use beta: the search index is a local Atlas container loaded with
sample resources.

1. Set up once:

   ```sh
   source ~/.nvm/nvm.sh && nvm use    # the Node version in .nvmrc
   cp .env.example .env
   make setup
   ```

2. Start it:

   ```sh
   make local-dev
   ```

   This starts the local Atlas container (port 27018), creates the search index and loads the sample documents.
   Then it runs the API on port 8080 and the Vite dev server on port 5173, both with reload. `make local-dev`
   points the API at the local Atlas whatever `.env` says.

3. Open http://localhost:5173. The API documentation is at http://localhost:8080/api/docs.

Stop the servers with Ctrl+C, and stop the Atlas container with `make down`. To run the whole stack in
containers instead (the built image, at http://localhost:8080), run `make local-atlas` once, then `make up`.

## Use the deployed app

The app runs on Cloud Run in the `repository-only-hydroshare` project (`us-central1`). It is private: only the
members in `invoker_members` (`terraform/terraform.tfvars`) can call it, and anyone else gets a 403. To open it:

1. Install `gcloud` and log in as one of those members: `gcloud auth login`.
2. Start the proxy, which runs requests as you, and leave it running:

   ```sh
   make proxy-app
   ```

3. Open http://localhost:8081. The API documentation is at http://localhost:8081/api/docs, and for example
   `curl "localhost:8081/api/search?term=water"` calls the API.

To give someone else access, add them to `invoker_members` and apply Terraform. Deploying a new version, and
making the service public, are in the [deploy guide](docs/deploy.md).

## Guides

- [Deploying to Cloud Run](docs/deploy.md)
- [Manual test checklist](tests/manual-checklist.md)
- [Technical design](.ai/docs/planning/project_tech_design.md)
- [Discovery (options considered)](.ai/docs/planning/project_discovery.md)
- [Agent guidance](AGENTS.md)

## Provenance of copied code

Each copy is recorded here with the source repository and commit, and in a header comment in the copied file.

| File | Source (in https://github.com/hydroshare/hydroshare) | Commit |
|---|---|---|
| `service/hs_discover_api/search_query.py` | `hs_rest_api/discovery_atlas.py` (query builder, search and typeahead pipelines) | `4529dc3c4` (develop) |
| `docker/atlas-local/fuzzy_search.json` | `hs_discover/search_indexes/fuzzy_search.json` (copied unchanged) | `4529dc3c4` (develop) |
| `docker/atlas-local/createIndex.js` | `hs_discover/search_indexes/createIndex.js` (adapted: paths, names, and it can be run again) | `4529dc3c4` (develop) |
| The resource landing page in `frontend/src/` (`components/resource/`, `resource/`, `composables/useResource.ts`, `composables/useToc.ts`, `storage.ts`) and its images in `frontend/public/img/` | `discovery-atlas/frontend/src/components/landing-page/` (`landing-page.vue`, `cd.author-profile.vue`, the table of contents and the file explorer wiring, rewritten without the Django, edit, download and preview code). Each ported file names its source in a header comment | `670ce676d` (6016-dedicated-landing-page) |
| The search page in `frontend/src/` (components, composables, types, helpers) and `frontend/public/img/` | `discovery-atlas/frontend/` (the Discover app's search components and models, rewritten as Vue 3 `<script setup>` components and composables, and its images). Each ported file names its source in a header comment | `134c856b6` (develop), `e8fd8d6db` (6016-dedicated-landing-page) |
