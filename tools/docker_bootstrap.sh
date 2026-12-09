#!/usr/bin/env bash
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd -P)"
COMPOSE=(docker compose -f "$REPO/docker/docker-compose.yml")

export CM_REPO_PATH="$REPO"
export CM_RELEASE_ROOT="${CM_RELEASE_ROOT:-$(dirname "$REPO")}"
export CM_UID="${CM_UID:-$(id -u)}"
export CM_GID="${CM_GID:-$(id -g)}"
export CM_IMAGE_TAG="${CM_IMAGE_TAG:-local}"
export CM_BASE_IMAGE="${CM_BASE_IMAGE:-python:3.12-slim}"

# Build the runtime image first; dsh-deps reuses it for Node/npm.
"${COMPOSE[@]}" build console
"${COMPOSE[@]}" --profile bootstrap run --rm dsh-deps