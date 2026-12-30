# AGENTS.md

Guidance for coding agents working in this repository.

## Project

Slim HydroShare is a proof of concept (POC) of a lightweight HydroShare. The POC is read-only and
repository-only, and its scope may expand later. It is a standalone repo
that reads data already produced by the existing HydroShare Django application (beta MongoDB Atlas index and
beta GCS buckets). It does not modify or import from the Django application.

This repo is a POC of a streamlined version of the HydroShare data repository application. The original
production codebase is at `/Users/callie/src/hydroshare`. Consult it when needed (for example for existing
behavior, the Discover SPA, search query logic and data formats). Treat it as read-only reference.

The infrastructure code for the existing deployment is at
`/Users/callie/src/platform-recipes/hydroshare/infrastructure/cloud-native` (for example the buckets, CORS,
IAM and Cloud Run setup). You may read both locations, including with read-only terminal commands such as
`grep`, `git log` and `git show`, without asking first. Never modify them.

POC definition: configurable branding, search, a resource landing page, an app home page, no downloads, no
edits, no authentication, under $300 per month excluding storage.

Documents (read these before researching or planning):

- Tech design: [.ai/docs/planning/project_tech_design.md](.ai/docs/planning/project_tech_design.md)
- Discovery (options considered): [.ai/docs/planning/project_discovery.md](.ai/docs/planning/project_discovery.md)
- Plans for individual issues: `.ai/docs/planning/<issue-number>-<short-title>.md`
- Issues found in the original code: [.ai/docs/original-code-issues.md](.ai/docs/original-code-issues.md)

Work is tracked as GitHub issues in `hydroshare/hydroshare` (for example
https://github.com/hydroshare/hydroshare/issues/6577). Issues map to the milestones (M0 to M5) in the tech
design. Fetch the issue from its URL when the programmer names one.

## Principles

- POC shortcuts are acceptable, but each is recorded in the tech design's Follow-ups so it can be replaced.
- Behavior and branding come from environment variables, not code changes. Public values reach the SPA through
  `/config.json`. Secrets never go in `/config.json`, the repo, the image or tfvars.
- Single-tenant. No tenant logic.
- Read-only: do not add write, edit, download or auth paths. Only GET routes in the service.
- Keep it lightweight. Do not add services, dependencies or abstractions beyond what the issue needs.

## Planned layout

Only `.ai/docs/` and the root scaffolding files exist today. Update this section as directories are created.

```text
.ai/docs/            design and plan documents
AGENTS.md            this file
README.md            quick start, index of guides, provenance of copied code
Makefile             thin wrappers for setup, test, lint, tf-check, build
pyproject.toml       Python project and tool config (uv, ruff, mypy, pytest)
docs/                guides, for example deploy.md
.env.example         every configuration variable, no secrets
docker-compose.yml   local stack
docker/              Dockerfile(s), the local Atlas index definition (docker/atlas-local), the local store's
                     identity file (docker/storage-local) and the seed resources (docker/seed)
service/             FastAPI service (search, typeahead, /config.json, static files)
frontend/            Vue SPA (extracted from the Django repo with history)
terraform/           Cloud Run, IAM, secrets, Artifact Registry
scripts/             build-and-push image helper
tests/               service unit tests, manual test checklist
.github/             CI, Dependabot
```

## Tooling (planned, confirm against the repo once M0 creates it)

- Commands are exposed through a root `Makefile` (thin wrappers, for example `make test`, `make lint`,
  `make tf-check`). Prefer `make` targets over raw commands once they exist.
- Python: `uv` with `pyproject.toml` and a lockfile, `ruff` (lint and format), `pytest`, `mypy` or `pyright`.
- Frontend: pinned Node LTS, committed lockfile, `eslint`, `prettier`, `vue-tsc`, `vitest`. The shell's
  default Node may be older than `.nvmrc`, so run `source ~/.nvm/nvm.sh && nvm use` first.
- Terraform: `terraform fmt -check`, `validate`, `tflint`. Remote state in GCS. Committed non-secret
  `<env>.tfvars`.
- Containers: multi-stage, slim pinned base, non-root.

## Work process

Work happens one issue at a time, in these phases. Do not skip ahead. Wait for the programmer at each gate.

1. **Issue.** The programmer names the issue. Fetch it and read it.
2. **Research.** Use the tech design and the existing code. Summarize findings in chat (no document). Ask any
   follow-up or open questions needed to finish the research.
3. **Plan.** Write `.ai/docs/planning/<issue-number>-<short-title>.md`. Include the approach, files affected,
   tests, and how the work is split into commits. Do not start implementing.
4. **Plan review.** The programmer reviews, asks questions and requests changes. Update the plan until the
   programmer agrees. If the plan needs to change later, stop, update the plan and get approval again.
5. **Implement.** Work on a branch named `<issue-number>-<short-title>`. Implement as the planned commits.
   Each group of changes includes unit tests that you write. Run the relevant checks before proposing a commit.
   Summarize the changes when a group is complete.
6. **Commit.** The programmer reviews each change. Always ask before committing. Commit messages are short,
   one-line and describe the change (no issue number needed). Add a `Co-authored-by` trailer after a blank
   line, so the agent is credited as a co-author:

   ```text
   Add repo scaffolding and Makefile

   Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
   ```

   Never push.
7. **Next step.** Confirm the next unit of work with the programmer before starting it.
8. **Deploy.** The programmer deploys, with your advice and instructions. Provide the commands and checks. The
   programmer pushes the PR when the issue is complete.

Plan docs stay in the repo after the issue is done.

### Checks before proposing a commit

- Python: `ruff` and `pytest` (and the type checker once configured).
- Frontend: `eslint`, `vue-tsc` and `vitest`.
- Terraform: `terraform fmt -check`, `terraform validate`, and `terraform plan` once the changes are ready.
  Show the plan to the programmer.

## Deviations from the design

If research or implementation contradicts the tech design, or adds a new POC shortcut, point it out to the
programmer and get approval. Then record it in the "Changes and diversions from the design" section at the end
of the tech design. Do not otherwise edit the design documents without being asked.

## Boundaries

Ask first, or never do:

- Never run `terraform apply`, deploy, or push images. The programmer does these.
- Never push to a remote, force-push, or open PRs.
- Never commit without asking.
- Never commit secrets, keys or `.env` files. Do not copy the plaintext-secrets pattern from other repos.
- Do not modify the Django HydroShare repository or `platform-recipes`. Changes needed there (for example CORS)
  are described to the programmer, who makes them.
- Do not delete files, branches or cloud resources without asking.
- Do not add a new dependency, service or tool without asking.

## Conventions

- Plain, concise writing in docs. Sizes are relative (S, M, L), not time estimates.
- Record provenance (source repo and commit) for code copied from the Django repository, in a header comment
  and in the README.
- Keep SPA storage access in one module so it can later move to presigned URLs.
- Prefer small, focused changes that match the existing code style.
- **Record problems in the original code.** When porting from the Django repository you will find bugs,
  oversights and surprising behavior. Add each to
  [.ai/docs/original-code-issues.md](.ai/docs/original-code-issues.md) (what, where with file and commit,
  what the POC does, and how it was checked), so the fixes can be brought back to HydroShare. Do this even
  when the POC does not fix it. Changing behavior relative to the original is a decision for the programmer:
  describe it and get approval first, as with any change outside the plan.
- **Check a claim before using it as a reason.** Do not justify a change with an assumption about the data or
  the original code (for example that a field might be missing). Look at the code, the seed data or the
  service output first, and say when something was not verified.
- **Frontend dependency notes.** `@cznethub/cznet-vue-core` is pinned and `package.json` has an `overrides`
  entry so it uses the app's Vuetify (the published package also depends on Vuetify 4). Keep both. The library
  resolves Vuetify components by name, so Vuetify registers all components globally.
