#!/usr/bin/env bash
# Build the image for Cloud Run (linux/amd64), tag it, push it to Artifact Registry and print the digest to
# pass to Terraform. The tag is the one you give, or the git SHA of HEAD if you give none.
#
# Usage: scripts/build-and-push.sh [--tag TAG] [--build-only]
#   --tag TAG     image tag (default: git SHA of HEAD)
#   --build-only  build and load the image locally, do not push (no GCP login needed)
#
# Before pushing, the script checks that you are logged in to GCP, that Docker is configured for the
# registry, and that you can reach the Artifact Registry repository.
#
# Settings (environment variables, with defaults):
#   PROJECT_ID  GCP project           (repository-only-hydroshare)
#   REGION      Artifact Registry region (us-central1)
#   REPO        Artifact Registry repository (slim-hs-poc)
#   IMAGE       image name            (slim-hs-poc)
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-repository-only-hydroshare}"
REGION="${REGION:-us-central1}"
REPO="${REPO:-slim-hs-poc}"
IMAGE="${IMAGE:-slim-hs-poc}"

build_only=false
tag=""
while [ $# -gt 0 ]; do
  case "$1" in
    --build-only) build_only=true ;;
    --tag)
      if [ $# -lt 2 ] || [ -z "$2" ]; then
        echo "--tag needs a value" >&2
        exit 2
      fi
      tag="$2"
      shift
      ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done

cd "$(git rev-parse --show-toplevel)"

tag="${tag:-$(git rev-parse --short=12 HEAD)}"
registry="${REGION}-docker.pkg.dev"
ref="${registry}/${PROJECT_ID}/${REPO}/${IMAGE}:${tag}"

# Fail before the build if the push could not succeed.
if [ "$build_only" = false ]; then
  if ! command -v gcloud >/dev/null; then
    echo "gcloud is not installed." >&2
    exit 1
  fi
  if ! gcloud auth print-access-token >/dev/null 2>&1; then
    echo "Not authenticated with GCP. Run: gcloud auth login" >&2
    exit 1
  fi
  if ! grep -qs "$registry" "${DOCKER_CONFIG:-$HOME/.docker}/config.json"; then
    echo "Docker is not set up for $registry. Run: gcloud auth configure-docker $registry" >&2
    exit 1
  fi
  if ! gcloud artifacts repositories describe "$REPO" --project "$PROJECT_ID" \
    --location "$REGION" >/dev/null 2>&1; then
    echo "Cannot access Artifact Registry repository '$REPO' in project '$PROJECT_ID' ($REGION)." >&2
    echo "Check your access, and that Terraform has created the repository." >&2
    exit 1
  fi
fi

if [ "$build_only" = true ]; then
  docker buildx build --platform linux/amd64 -f docker/Dockerfile -t "$ref" --load .
  echo "Built $ref (not pushed)"
  exit 0
fi

metadata="$(mktemp)"
trap 'rm -f "$metadata"' EXIT
docker buildx build --platform linux/amd64 -f docker/Dockerfile -t "$ref" \
  --push --metadata-file "$metadata" .

digest="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["containerimage.digest"])' "$metadata")"
echo
echo "Pushed ${ref}"
echo "Digest: ${digest}"
echo "Image for Terraform: ${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${IMAGE}@${digest}"
