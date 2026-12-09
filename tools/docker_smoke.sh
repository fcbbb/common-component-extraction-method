#!/usr/bin/env bash
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd -P)"
COMPOSE=(docker compose -f "$REPO/docker/docker-compose.yml")
PORT="${CM_PORT:-3080}"

export CM_REPO_PATH="$REPO"
export CM_RELEASE_ROOT="${CM_RELEASE_ROOT:-$(dirname "$REPO")}"
export CM_UID="${CM_UID:-$(id -u)}"
export CM_GID="${CM_GID:-$(id -g)}"
export CM_PORT="$PORT"
export DSH_WEB_PORT="${DSH_WEB_PORT:-3080}"
export DSH_PUBLIC_URL="${DSH_PUBLIC_URL:-http://localhost:${CM_PORT}}"
export DOCKER_SOCKET="${DOCKER_SOCKET:-/var/run/docker.sock}"
export DOCKER_GID="${DOCKER_GID:-$(stat -c '%g' "$DOCKER_SOCKET")}"
export CM_IMAGE_TAG="${CM_IMAGE_TAG:-local}"

"$REPO/tools/docker_up.sh" -d

status=""
for _ in $(seq 1 90); do
  status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}unknown{{end}}' \
    component-method-console 2>/dev/null || true)"
  case "$status" in
    healthy) break ;;
    unhealthy)
      echo "container unhealthy" >&2
      "${COMPOSE[@]}" logs --tail=100 console
      exit 1
      ;;
  esac
  sleep 2
done
[ "$status" = "healthy" ] || {
  echo "timeout waiting for health (last status: ${status:-missing})" >&2
  "${COMPOSE[@]}" logs --tail=100 console || true
  exit 1
}

TOKEN_URL=""
for _ in $(seq 1 30); do
  TOKEN_URL="$(docker logs component-method-console 2>&1 \
    | sed -n 's/^.*dsh web: \(http[^ ]*\)$/\1/p' | tail -1)"
  [ -n "$TOKEN_URL" ] && break
  sleep 2
done
[ -n "$TOKEN_URL" ] || {
  echo "token URL not found in logs" >&2
  "${COMPOSE[@]}" logs --tail=100 console
  exit 1
}

COOKIE="$(mktemp)"
trap 'rm -f "$COOKIE"' EXIT
curl -fsS -c "$COOKIE" -L "$TOKEN_URL" >/dev/null
curl -fsS -b "$COOKIE" "http://localhost:${PORT}/component-method/api/health"
echo

"${COMPOSE[@]}" exec -T console python tools/verify_docker_mount.py
"${COMPOSE[@]}" exec -T console python tools/verify_dsh_console.py

echo "PASS docker smoke"
