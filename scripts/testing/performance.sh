#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

mkdir -p test-results/performance
export SESSION_DRIVER=database EXPEDFLOW_PROFILE_READS=1
bash scripts/testing/with-server.sh bash -s -- "${EXPEDFLOW_TEST_PORT:-8001}" "$@" <<'RUN'
set -euo pipefail
port=$1
shift
image=grafana/k6@sha256:2072ea9eafa596532d9aee0cc0e0a50cfb0e7fb703981a46179af5f4f22c5ea4
run_k6() {
  docker run --rm --network host --user "$(id -u):$(id -g)" \
    --env "TEST_BASE_URL=http://127.0.0.1:$port" \
    --mount "type=bind,source=$PWD/performance,target=/suite,readonly" \
    --mount "type=bind,source=$PWD/test-results/performance,target=/reports" \
    "$@"
}
run_k6 "$image" run --summary-export=/reports/k6-summary.json '--summary-trend-stats=avg,med,p(95),p(99),max' "$@" /suite/smoke.js

umask 077
fixture=$(mktemp /tmp/expedflow-read-fixture.XXXXXXXX)
scope="qread-$(openssl rand -hex 12)"
seeded=no
cleanup() {
  local status=$?
  trap - EXIT
  if [[ "$seeded" == yes ]] && ! APP_ENV=testing php tests/Support/read-workload-fixture.php clean "$scope"; then
    status=1
  fi
  rm -f -- "$fixture"
  exit "$status"
}
trap cleanup EXIT
APP_ENV=testing php tests/Support/check-database.php
APP_ENV=testing php tests/Support/read-workload-fixture.php seed "$scope" > "$fixture"
seeded=yes
result=0
run_k6 --mount "type=bind,source=$fixture,target=/run/expedflow-fixture.json,readonly" \
  "$image" run --summary-export=/reports/k6-authenticated.json /suite/authenticated.js || result=$?
if [[ "${EXPEDFLOW_MEASURE_BROWSER:-0}" == 1 ]]; then
  node performance/browser-observations.mjs "$fixture" "$port" > test-results/performance/browser-observations.json
fi
exit "$result"
RUN
