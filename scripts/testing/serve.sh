#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

if [[ ! -s public/build/manifest.json || -e public/hot ]]; then
  printf '%s\n' 'Build Vite assets and stop the Vite development server before running the harness.' >&2
  exit 1
fi

port=${EXPEDFLOW_TEST_PORT:-8001}
if [[ ! "$port" =~ ^[1-9][0-9]{3,4}$ ]] || (( port > 65535 )); then
  printf '%s\n' 'EXPEDFLOW_TEST_PORT must be a valid nonprivileged port.' >&2
  exit 1
fi

export APP_ENV=testing APP_DEBUG=false SESSION_SECURE_COOKIE=false APP_URL="http://127.0.0.1:$port"
export APP_KEY="${APP_KEY:-base64:$(openssl rand -base64 32)}"
php tests/Support/check-database.php
php artisan migrate --force --no-interaction
storage_root=${EXPEDFLOW_BROWSER_STORAGE_ROOT:-}
if [[ -z "$storage_root" ]]; then
  exec php -d expose_php=Off -S "127.0.0.1:$port" -t public scripts/testing/router.php
fi
if [[ ! "$storage_root" =~ ^/tmp/expedflow-browser-[a-f0-9]{24}$ ]]; then
  printf '%s\n' 'Refusing a browser storage root outside the synthetic fixture namespace.' >&2
  exit 1
fi
mkdir -m 700 "$storage_root"
trap 'rm -rf -- "$storage_root"' EXIT
mkdir -m 700 "$storage_root/PLANTILLAS" "$storage_root/EXPEDIENTES"
php -d expose_php=Off -S "127.0.0.1:$port" -t public scripts/testing/router.php &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' INT TERM
wait "$server_pid"
