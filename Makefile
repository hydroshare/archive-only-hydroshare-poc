.PHONY: help setup test test-service test-frontend lint lint-service lint-frontend fmt tf-check \
	local-service local-frontend build up down proxy-app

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

local-service: ## Run the service locally with reload on :8080
	uv run uvicorn hs_discover_api.main:create_api_only_app --factory --app-dir service --reload --port 8080

local-frontend: ## Run the Vite server locally (proxies /api and /config.json to :8080)
	cd frontend && npm run dev

build: ## Build the container image locally
	docker build -f docker/Dockerfile -t slim-hs-poc:local .

up: ## Start the local stack in the background (logs: docker compose logs -f)
	docker compose up --build -d

down: ## Stop the local stack
	docker compose down

proxy-app: ## Proxy the deployed (private) Cloud Run service to http://localhost:8081
	gcloud run services proxy slim-hs-poc --project repository-only-hydroshare --region us-central1 --port 8081
