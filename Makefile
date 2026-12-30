.PHONY: help setup test test-service test-frontend lint lint-service lint-frontend fmt tf-check \
        local-dev local-service local-frontend local-atlas local-atlas-index local-atlas-seed \
        local-storage compare \
        build up down proxy-app

# The local Atlas container and the local store (docker-compose.yml). local-dev points the service
# at them whatever .env says. The store's key is a throwaway local credential.
LOCAL_ATLAS_URL = mongodb://user:pass@localhost:27018/?directConnection=true
LOCAL_STORAGE_ENV = STORAGE_ENDPOINT_URL=http://localhost:8333 STORAGE_BUCKET_RESOURCE=local-resource \
        STORAGE_BUCKET_PUBLISHED=local-published STORAGE_ACCESS_KEY_ID=local-access-key \
        STORAGE_SECRET_ACCESS_KEY=local-secret-key
help: ## List targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-16s %s\n", $$1, $$2}'

setup: ## Install Python and frontend dependencies
	uv sync
	cd frontend && npm ci

test: test-service test-frontend ## Run all unit tests

test-service: ## Run service tests
	uv run pytest

test-frontend: ## Run frontend tests
	cd frontend && npm run test

lint: lint-service lint-frontend ## Run all static checks (not Terraform, see tf-check)

lint-service: ## ruff and mypy
	uv run ruff check .
	uv run ruff format --check .
	uv run mypy service

lint-frontend: ## eslint, prettier and vue-tsc
	cd frontend && npm run lint
	cd frontend && npm run format:check
	cd frontend && npm run typecheck

fmt: ## Format Python and frontend code
	uv run ruff check --fix .
	uv run ruff format .
	cd frontend && npm run format

tf-check: ## terraform fmt -check and validate (no backend, no credentials)
	terraform -chdir=terraform fmt -check -recursive
	terraform -chdir=terraform init -backend=false -input=false
	terraform -chdir=terraform validate

local-dev: ## Start the local Atlas and store (sample data), then the API (:8080) and frontend (Vite) together
	$(MAKE) local-atlas
	$(MAKE) local-storage
	ATLAS_CONNECTION_URL='$(LOCAL_ATLAS_URL)' ATLAS_DB_NAME=hydrosharebeta ATLAS_COLLECTION=discovery \
		$(LOCAL_STORAGE_ENV) $(MAKE) -j2 local-service local-frontend

local-service: ## Run the service locally with reload on :8080
	uv run uvicorn hs_discover_api.main:create_api_only_app --factory --app-dir service --reload --port 8080

local-frontend: ## Run the Vite server locally (proxies /api and /config.json to :8080)
	cd frontend && npm run dev

local-atlas: ## Start the local Atlas container, create the search index and load the seed data
	docker compose up -d --wait mongodb
	$(MAKE) local-atlas-index
	$(MAKE) local-atlas-seed

local-atlas-index: ## Create the fuzzy_search index in the local Atlas container
	docker compose exec -T mongodb mongosh "mongodb://user:pass@localhost:27017/?directConnection=true" --quiet /atlas-local/createIndex.js

local-atlas-seed: ## Load docker/seed/resources into the local Atlas container
	uv run python scripts/seed-local-atlas.py

local-storage: ## Start the local store and load docker/seed/resources into its buckets
	docker compose up -d storage
	uv run python scripts/seed-local-storage.py

build: ## Build the container image locally
	docker build -f docker/Dockerfile -t slim-hs-poc:local .

up: ## Start the local stack in the background (logs: docker compose logs -f)
	docker compose up --build -d

down: ## Stop the local stack
	docker compose down

proxy-app: ## Proxy the deployed (private) Cloud Run service to http://localhost:8081
	gcloud run services proxy slim-hs-poc --project repository-only-hydroshare --region us-central1 --port 8081

compare: ## Compare the service (via make proxy-app) with the Django endpoint, e.g. make compare ARGS="--only sort"
	uv run python scripts/compare-with-django.py $(ARGS)
