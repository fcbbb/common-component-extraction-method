#!/usr/bin/env bash
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd -P)"
COMPOSE=(docker compose -f "$REPO/docker/docker-compose.yml")

export CM_REPO_PATH="$REPO"
export CM_RELEASE_ROOT="${CM_RELEASE_ROOT:-$(dirname "$REPO")}"
export CM_UID="${CM_UID:-$(id -u)}"
export CM_GID="${CM_GID:-$(id -g)}"
export CM_PORT="${CM_PORT:-3080}"
export DSH_WEB_PORT="${DSH_WEB_PORT:-3080}"
export CM_BIND_ADDR="${CM_BIND_ADDR:-127.0.0.1}"
export DSH_PUBLIC_URL="${DSH_PUBLIC_URL:-http://localhost:${CM_PORT}}"

SOCKET="${DOCKER_SOCKET:-/var/run/docker.sock}"
if [ -n "${DOCKER_HOST:-}" ] && [ "${DOCKER_HOST#unix://}" != "$DOCKER_HOST" ]; then
  SOCKET="${DOCKER_HOST#unix://}"
fi
export DOCKER_SOCKET="$SOCKET"
export DOCKER_GID="${DOCKER_GID:-$(stat -c '%g' "$SOCKET")}"
export CM_IMAGE_TAG="${CM_IMAGE_TAG:-local}"
export CM_BASE_IMAGE="${CM_BASE_IMAGE:-python:3.12-slim}"
export CM_INSTALL_EMBEDDINGS="${CM_INSTALL_EMBEDDINGS:-0}"
export CM_PIP_INDEX_URL="${CM_PIP_INDEX_URL:-https://pypi.org/simple}"

if [ ! -d "$CM_RELEASE_ROOT/repository" ] || [ ! -d "$CM_RELEASE_ROOT/offline_artifacts" ]; then
  echo "WARN: CM_RELEASE_ROOT=$CM_RELEASE_ROOT lacks repository/ or offline_artifacts/." >&2
  echo "WARN: UI-only mode is fine; full pipeline needs the release root." >&2
fi

if [ ! -x "$REPO/dsh/node_modules/.bin/dsh" ] || [ "${CM_FORCE_BOOTSTRAP:-0}" = "1" ]; then
  echo "DSH dependencies missing or forced; bootstrapping..."
  "$REPO/tools/docker_bootstrap.sh"
fi

BUILD_ARGS=()
if [ "${CM_FORCE_BUILD:-0}" = "1" ] || ! docker image inspect "component-method/console:${CM_IMAGE_TAG}" >/dev/null 2>&1; then
  BUILD_ARGS=(--build)
fi

exec "${COMPOSE[@]}" up "${BUILD_ARGS[@]}" "$@"
