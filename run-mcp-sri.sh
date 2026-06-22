#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.bun/bin:$PATH"

if [ -f "$HOME/.hermes/.env" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$HOME/.hermes/.env"
  set +a
fi

: "${SRI_USER:?SRI_USER is required in ~/.hermes/.env}"
: "${SRI_PASSWORD:?SRI_PASSWORD is required in ~/.hermes/.env}"

exec bun run /home/smooth-coder/mcps/sri-mcp/src/index.ts
