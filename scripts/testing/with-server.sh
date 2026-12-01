#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

port=${EXPEDFLOW_TEST_PORT:-8001}
if [[ ! "$port" =~ ^[1-9][0-9]{3,4}$ ]] || (( port > 65535 )); then
  printf '%s\n' 'EXPEDFLOW_TEST_PORT must be a valid nonprivileged port.' >&2
  exit 1
fi
log_dir=test-results/services
mkdir -p "$log_dir"
if curl --noproxy '*' --silent --max-time 1 --output /dev/null "http://127.0.0.1:$port/up"; then
  printf 'Port %s is already serving HTTP.\n' "$port" >&2
  exit 1
fi

bash scripts/testing/serve.sh >"$log_dir/laravel.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true' EXIT
for ((attempt=0; attempt<30; attempt++)); do
  if ! kill -0 "$server" 2>/dev/null; then
    break
  fi
  if curl --noproxy '*' --silent --fail --max-time 1 --output /dev/null "http://127.0.0.1:$port/up"; then
    "$@"
    exit
  fi
  sleep 1
done

cat "$log_dir/laravel.log" >&2
exit 1
