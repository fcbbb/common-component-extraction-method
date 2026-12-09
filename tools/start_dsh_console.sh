#!/usr/bin/env bash
# Start the DSH Web console for the Component Method pipeline.
#
#   ./tools/start_dsh_console.sh
#   ./tools/start_dsh_console.sh --port 8080 --open
#   ./tools/start_dsh_console.sh --run-root /path/to/work
#
# It prepares a disposable DSH_HOME profile from the official `web` template,
# links this repository's DSH plugins, and boots `dsh web` with the
# `component-method-web` profile.  Open the printed token URL in a browser.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd -P)"
cd "$REPO"

PORT="${DSH_WEB_PORT:-3080}"
HOST="${DSH_WEB_HOST:-127.0.0.1}"
OPEN=0
DSH_HOME="${DSH_HOME:-$REPO/work/dsh_web_home}"
RUN_ROOT="${COMPONENT_METHOD_RUN_ROOT:-$REPO/work}"

while [ $# -gt 0 ]; do
  case "$1" in
    --port) PORT="$2"; shift 2 ;;
    --host) HOST="$2"; shift 2 ;;
    --open) OPEN=1; shift ;;
    --dsh-home) DSH_HOME="$2"; shift 2 ;;
    --run-root) RUN_ROOT="$2"; shift 2 ;;
    -h|--help)
      sed -n '2,9p' "$0"
      exit 0
      ;;
    *)
      echo "unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

# Node 24.9.0: explicit binary, the active PATH, or the usual nvm location.
if [ -n "${COMPONENT_DSH_NODE_BIN:-}" ]; then
  NODE="$COMPONENT_DSH_NODE_BIN"
elif command -v node >/dev/null 2>&1 && [ "$(node --version)" = "v24.9.0" ]; then
  NODE="$(command -v node)"
elif [ -x "$HOME/.nvm/versions/node/v24.9.0/bin/node" ]; then
  NODE="$HOME/.nvm/versions/node/v24.9.0/bin/node"
else
  echo "ERROR: Node.js 24.9.0 not found; install it or set COMPONENT_DSH_NODE_BIN" >&2
  exit 2
fi
export COMPONENT_DSH_NODE_BIN="$NODE"
export PATH="$(dirname "$NODE"):$PATH"

if [ ! -x "$REPO/dsh/node_modules/.bin/dsh" ]; then
  echo "ERROR: dsh is not installed; run: cd dsh && npm ci && npm run build" >&2
  exit 2
fi

# Model environment (optional for read-only UI).
if [ -f "$REPO/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$REPO/.env"
  set +a
fi
export OPENAI_BASE_URL="${OPENAI_BASE_URL:-${OPENAI_API_BASE:-http://127.0.0.1:1/v1}}"
export COMPONENT_DSH_MODEL="${COMPONENT_DSH_MODEL:-${MODEL_NAME:-dummy}}"

export PYTHONPATH="$REPO/src${PYTHONPATH:+:$PYTHONPATH}"
export DSH_HOME
export DSH_TELEMETRY_MODE=DISABLED
export COMPONENT_METHOD_RUN_ROOT="$RUN_ROOT"
export COMPONENT_DSH_METHOD_ROOT="$REPO"
export COMPONENT_DSH_PYTHON_BIN="${COMPONENT_DSH_PYTHON_BIN:-$REPO/.venv/bin/python}"
if [ ! -x "$COMPONENT_DSH_PYTHON_BIN" ]; then
  COMPONENT_DSH_PYTHON_BIN="$(command -v python3)"
fi

# The release root is optional for the UI; it only appears in the runtime panel
# and is needed by the full pipeline.  Use the sibling layout when present.
if [ -d "$(dirname "$REPO")/offline_artifacts" ]; then
  export COMPONENT_METHOD_RELEASE_ROOT="${COMPONENT_METHOD_RELEASE_ROOT:-$(dirname "$REPO")}"
fi

"$COMPONENT_DSH_PYTHON_BIN" -m component_method.web_profile \
  --profile component-method-web \
  --dsh-home "$DSH_HOME"

args=(
  "$REPO/dsh/node_modules/.bin/dsh"
  --profile component-method-web
  --patch "$REPO/dsh/profiles/component-method-web/cordis.patch.yml"
  --host "$HOST"
  --port "$PORT"
)
if [ -n "${DSH_PUBLIC_URL:-}" ]; then
  args+=(--public-url "$DSH_PUBLIC_URL")
fi
if [ -n "${DSH_TRUSTED_HOST:-}" ]; then
  args+=(--trusted-host "$DSH_TRUSTED_HOST")
fi
if [ "$OPEN" = "0" ]; then
  args+=(--no-open)
fi

exec "${args[@]}"