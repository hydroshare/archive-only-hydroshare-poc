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
make up                  # local stack at http://localhost:8080
pre-commit install       # optional: run checks before each commit
```

Run `make help` to list every target.

## Guides

- [Deploying to Cloud Run](docs/deploy.md)
- [Technical design](.ai/docs/planning/project_tech_design.md)
- [Discovery (options considered)](.ai/docs/planning/project_discovery.md)
- [Plan for issue 6577 (bootstrap)](.ai/docs/planning/6577-bootstrap-skeleton.md)
- [Agent guidance](AGENTS.md)

## Provenance of copied code

No code has been copied from the HydroShare Django repository yet. Each copy is recorded here with the source
repository and commit, and in a header comment in the copied file.
