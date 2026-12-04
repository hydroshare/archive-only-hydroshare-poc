# 6577: Bootstrap Slim HydroShare POC repo and services

Issue: https://github.com/hydroshare/hydroshare/issues/6577 (M0 in the tech design). Size: M.
Branch: `6577-project-scaffolding`.

## Goal

A deployable skeleton, as in the issue's acceptance criteria:

- Repo scaffolding for docker, infra and local dev.
- A Vue SPA with 3 routes and placeholder pages.
- A FastAPI service with a hello world endpoint and a config endpoint.
- One env var (`APP_NAME`) that flows through `/config.json` and shows on the pages.
- Deployed with Terraform to the `repository-only-hydroshare` GCP project, private, reached with
  `gcloud run services proxy`.

Not in scope: Atlas, search, GCS access, branding beyond `APP_NAME`, Vuetify (M2), `/ready` (M1), deploy
service account, CI access to GCP.

## Decisions (agreed in research)

| Item | Decision |
|---|---|
| GCP project | `repository-only-hydroshare` (new, dedicated) |
| Region | `us-central1` (matches the buckets) |
| Invoker | `user:cporter-borden@cuahsi.org` via a list variable, so more members or a group can be added |
| Demo env var | `APP_NAME` |
| SPA stack | Vue 3, Vite, TypeScript, vue-router, no Vuetify until M2 |
| CI | GitHub Actions (tests and static checks only), Dependabot config |
| Repo | `hydroshare/archive-only-hydroshare-poc` |
| `tflint` | Deferred (not in Homebrew core). Add later via install script or Docker image |

## Approach

### Service (`service/`)

Python 3.12, managed by `uv` (root `pyproject.toml` and `uv.lock`). Package `service/hs_discover_api/`:

- `config.py`: `Settings` (pydantic-settings) with `APP_NAME` (default `Slim HydroShare`), `PORT`
  (default 8080), `LOG_LEVEL`, `STATIC_DIR`. A `public_config()` function returns only the public subset
  (`{"appName": ...}`), so secrets can never leak by accident later.
- `api.py`: `create_api_app(settings)` builds the FastAPI app with the endpoints only. It knows nothing about
  the SPA or the deployment shape. GET routes only.
  - `GET /api/hello` returns `{"message": "hello", "appName": ...}`.
  - `GET /health` returns 200 without touching anything. (Cloud Run reserves some paths ending in `z`, so
    the health paths do not end in `z`.)
  - `GET /config.json` returns the public config.
  - Other methods return 405 (FastAPI default).
- `spa.py`: the SPA static-file handling, kept apart from the endpoints. It serves real files from the build
  directory (assets, favicon) and returns `index.html` for any other GET path (history-mode routing, so deep
  links and reloads work). Paths under `/api` are not frontend routes: they return 404.
- `main.py`: two entry points, run with `uvicorn --factory`, so importing the module has no side effects.
  - `create_app()` is the deployed service (the container uses it): the API plus the SPA handler.
    `STATIC_DIR` is required, and startup fails if it is unset or its directory has no `index.html`.
  - `create_api_only_app()` is the API alone, used by `make local-service` while the Vite server serves
    the pages.

No endpoint code depends on whether the SPA is present.

This single service serving both the API and the SPA is the design's POC choice. The SPA handler is what a
bucket behind a load balancer would replace later (see the tech design's "Static files for production").

### Frontend (`frontend/`)

Vue 3 + Vite + TypeScript, built to `frontend/dist`.

- `src/config.ts`: `loadConfig()` fetches `/config.json` before the app mounts. A dev proxy in `vite.config.ts`
  sends `/api` and `/config.json` to the service on `localhost:8080`.
- `src/router.ts`: `/` (Home), `/search/` (Search), `/resource/:resourceId` (Resource), history mode.
- `src/views/{HomeView,SearchView,ResourceView}.vue`: placeholders. Each shows the app name in a simple
  header with links to Home and Search. Resource shows the `resourceId` param.
- Tooling: `eslint` (with `eslint-plugin-vue` and `typescript-eslint`), `prettier`, `vue-tsc`, `vitest`
  (with `@vue/test-utils` and `jsdom`). `.nvmrc` pins Node 24. `package-lock.json` committed.

### Container (`docker/`, `docker-compose.yml`)

`docker/Dockerfile`, multi-stage:

1. `node:24-slim`: `npm ci` and `npm run build`.
2. `python:3.12-slim`: install the service with `uv` (locked, no dev dependencies), copy `frontend/dist` to
   `/app/static`, run as a non-root user, `HEALTHCHECK` on `/health`, `CMD` runs `uvicorn` on `$PORT`.

`.dockerignore` excludes `.git`, `node_modules`, `.env`, `terraform/`, caches. Base images are pinned to
minor-version tags now. Pinning base images by digest (the design's practice) is deferred (see the proposed
diversions below). Our own image is still deployed by digest.

`docker-compose.yml`: one `service` container built from the Dockerfile, `env_file: .env`, port 8080. The
Atlas-compatible MongoDB container is added in M1.

### Build and push (`scripts/build-and-push.sh`)

Builds `linux/amd64` (Cloud Run needs it, and this Mac is arm64) with
`docker buildx`, tags with the tag you pass (`--tag`) or, by default, the git SHA, pushes to Artifact Registry,
and prints the image digest to pass to Terraform. Uncommitted changes are allowed, so code can be deployed
and tested before it is committed. `--build-only` builds locally without pushing. Takes the project and region from environment variables or arguments, with no hard-coded secrets.

### Terraform (`terraform/`)

Flat files by concern: `versions.tf` (pinned Terraform and google provider, `backend "gcs" {}`), `variables.tf`,
`apis.tf`, `artifact_registry.tf`, `service_accounts.tf`, `cloud_run.tf`, `iam.tf`, `outputs.tf`.

- Remote state: GCS bucket `repository-only-hydroshare-tfstate`, versioned, created once by hand (commands in
  `docs/deploy.md`). The backend block in `versions.tf` names the bucket and the prefix
  (`slim-hs-poc/beta`), so there is one Terraform directory per environment and no `-backend-config` flag.
- `terraform/terraform.tfvars` (committed, no secrets, loaded automatically): `project_id`, `region`, `app_name`,
  `invoker_members = ["user:cporter-borden@cuahsi.org"]`, `public_access = false`, `image` (digest), instance
  limits (min 0, max 2).
- APIs enabled: `run`, `artifactregistry`, `iam`, `cloudresourcemanager`.
- Artifact Registry Docker repo `slim-hs-poc`.
- Runtime service account for Cloud Run with no roles in M0.
- Cloud Run v2 service: env `APP_NAME` from the variable, port 8080, startup and liveness probe on `/health`,
  max instances limited, ingress all.
- IAM: `roles/run.invoker` for each of `invoker_members`, and `allUsers` only if `public_access = true`.
- First apply uses the placeholder image `us-docker.pkg.dev/cloudrun/container/hello` so the Artifact
  Registry repo exists before the first push. Later applies pass the digest of the pushed image.
  Operators use their own credentials (`gcloud auth application-default login`), no downloaded keys.

### Repo scaffolding

- `Makefile`: `setup` (uv sync, npm ci), `test` (pytest, vitest), `lint` (ruff, mypy, eslint, vue-tsc,
  prettier check), `fmt`, `tf-check` (fmt -check, `init -backend=false`, validate), `local-service`,
  `local-frontend`, `build`, `up` and `down` (compose).
- `.env.example` (`APP_NAME`, `PORT`, `LOG_LEVEL`), `.gitignore` (`.env`, `node_modules`, `dist`, `.venv`,
  `.terraform`, `*.tfstate*`, caches), `.nvmrc`, `.pre-commit-config.yaml` (ruff, `terraform fmt`,
  whitespace checks).
- `README.md`: quick start, index of guides, provenance section (empty for now, nothing copied yet).
- `docs/deploy.md`: one-time setup (state bucket, ADC login, find-region commands), the deploy sequence and
  post-deploy checks.
- `AGENTS.md`: update "Planned layout" and "Tooling" to match what exists.
- `.github/workflows/ci.yml`: three jobs.
  - Python: `uv sync --locked`, ruff, mypy, pytest.
  - Frontend: `npm ci`, eslint, vue-tsc, vitest, build.
  - Terraform: fmt -check, `init -backend=false`, validate.
  No GCP credentials.
- `.github/dependabot.yml`: uv (pip), npm, docker, terraform and github-actions.

### Not carried forward from the Discover SPA

The M0 SPA is written fresh with `<script setup>`, TypeScript and the Composition API. On `origin/develop` the
Discover SPA uses class-style components (`vue-facing-decorator`) and Vue 2-era libraries. The landing-page
branch (`origin/6016-dedicated-landing-page`) already moved its components to `<script setup>` (checked: no
decorators), so it is the reference for new code. Do not bring these into this repo, in M0 or later:

- `vue-facing-decorator` and any `@Component` classes.
- `vue-demi` (Vue 2/3 shim).
- `vuex`, `@vuex-orm/core` and `vuex-persistedstate`. The landing-page branch still lists them, so use Pinia
  or plain composables if shared state is needed.
- `vue-cookies`, `vue-browser-detect-plugin` (auth and cookie paths are out of scope), and `vue-timeago3`
  unless a need is shown.

Vuetify stays for M2. `@cznethub/cznet-vue-core` needs a look in M2 (it may be the source of Vue 2-era
patterns).

### New dependencies (for approval, per AGENTS.md)

- Python runtime: `fastapi`, `uvicorn`, `pydantic-settings`.
- Python dev: `pytest`, `httpx` (test client), `ruff`, `mypy`.
- Frontend runtime: `vue`, `vue-router`.
- Frontend dev: `vite`, `@vitejs/plugin-vue`, `typescript`, `vue-tsc`, `vitest`, `@vue/test-utils`, `jsdom`,
  `eslint`, `eslint-plugin-vue`, `typescript-eslint`, `prettier`.
- Tools to install locally: `uv`, `pre-commit`, Node 24 (via nvm).

## Tests

Service (`tests/service/`, pytest with FastAPI `TestClient`):

- Settings defaults, and `APP_NAME` override from the environment.
- `/config.json` returns exactly the public subset (`appName`).
- `/api/hello` shape, and `/health` returns 200 (tests use the API app only).
- Non-GET returns 405.
- SPA, against the composed app with a temporary static dir: `index.html` for `/`, `/search/` and
  `/resource/abc`, real files such as assets served as is, unknown `/api/*` returns 404 (not `index.html`),
  and `..` path traversal does not escape the static dir.
- Entry points: `create_app` requires `STATIC_DIR` and fails at startup without it or without `index.html`;
  `create_api_only_app` does not serve the SPA even if `STATIC_DIR` is set.

Frontend (`vitest`):

- `loadConfig()` returns the parsed config and fails clearly on a bad response.
- Router resolves the 3 paths to the right views.
- Each view renders the app name, and Resource renders the `resourceId`.

Manual checklist (in `docs/deploy.md`): `make up`, page loads at `localhost:8080` and shows `APP_NAME`.
After deploy: `/health`, `/config.json` and the SPA through the proxy, an anonymous request gets 403, and
changing `app_name` in tfvars and re-applying changes the page.

## Commits

Each commit includes its own tests and passes its checks. Commit messages are one line, and I ask before each.

1. Add repo scaffolding: `.gitignore`, `.env.example`, `.nvmrc`, `Makefile`, pre-commit, README,
   `.github` (Dependabot), AGENTS.md layout update, and the `.ai` design and plan docs.
2. Add FastAPI service skeleton with config endpoint (`uv` project, service, tests). Done.
2b. Separate SPA serving from the API endpoints (`api.py`, `spa.py`, composition in `main.py`, tests).
3. Add Vue SPA skeleton with three routes (frontend project, tests).
4. Add Dockerfile, compose file and build-and-push script.
5. Add CI workflow.
6. Add Terraform for Cloud Run, Artifact Registry and IAM, plus `docs/deploy.md`.

## Deploy (programmer, after implementation)

Detailed commands go in `docs/deploy.md`. In order:

1. `gcloud auth login` and `gcloud auth application-default login`. Set the project.
2. Create the versioned state bucket (once).
3. `terraform init`, then `terraform plan` and review
   it with me, then `terraform apply` with the placeholder image (creates APIs, Artifact Registry and the
   service).
4. `scripts/build-and-push.sh`, which prints the digest. Put it in `terraform.tfvars` (or pass `-var`), then plan and
   apply again.
5. `gcloud run services proxy slim-hs-poc --region us-central1`, then check `/health`, `/config.json` and the pages.
6. Change `app_name`, apply again, and confirm the page changes.

## Proposed entries for "Changes and diversions from the design"

To add to the tech design once approved:

- 2026-11-23, #6577: the POC deploys to a new dedicated GCP project (`repository-only-hydroshare`), region
  `us-central1`, not the beta project. The buckets (and Atlas) are reached across projects. Consequences:
  - M1: the Atlas network allowlist needs this project's egress path.
  - M3: the read-only service account lives here, and IAM bindings on the buckets in the other project must
    be applied by someone with permission there (Terraform with a granted role, or `platform-recipes`).
- 2026-11-23, #6577: `tflint` deferred (not in Homebrew core).
- 2026-11-23, #6577: base images pinned by tag, base image digest pinning deferred (tags only for now). Dependabot
  keeps the tags current. The design's "deploy our own image by digest" is unchanged.

## Resolved points

1. CODEOWNERS: dropped for now (a sole maintainer cannot review their own PRs). Add it when a reviewer is chosen.
2. Type checker: `mypy`.
3. Single environment, named `beta` (tfvars file and state prefix), matching the design and the data it reads.
4. Base image digest pinning deferred (see above).
5. Cloud Run service and Artifact Registry repo are both named `slim-hs-poc`.
