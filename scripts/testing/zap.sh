#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

mkdir -p test-results/zap
chmod a+w test-results/zap
rm -f test-results/zap/{zap.json,zap.html,authenticated.json}
export SESSION_DRIVER=database
bash scripts/testing/with-server.sh bash -s -- "${EXPEDFLOW_TEST_PORT:-8001}" <<'RUN'
set -euo pipefail
port=$1
image=ghcr.io/zaproxy/zaproxy@sha256:30b1344efc23bcb7568c56e61a12b907c6e8072b43a49f86318c3f9b9e56f2a2
umask 077
private=$(mktemp -d /tmp/expedflow-zap.XXXXXXXX)
scope="qread-$(openssl rand -hex 12)"
seeded=no
cleanup() {
  local status=$?
  trap - EXIT
  if [[ "$seeded" == yes ]] && ! APP_ENV=testing php tests/Support/read-workload-fixture.php clean "$scope"; then
    status=1
  fi
  rm -rf -- "$private"
  exit "$status"
}
trap cleanup EXIT

run_zap() {
  docker run --rm --network host \
    --mount "type=bind,source=$1,target=/zap/expedflow-plan.yaml,readonly" \
    --mount "type=bind,source=$2,target=/zap/wrk" \
    "$image" zap.sh -cmd -autorun /zap/expedflow-plan.yaml
}

# ZAP can group alerts with different confidence by rule. Check each alert.
gate_report() {
  if ! jq -e '
    (.site | type == "array" and length > 0) and all(.site[];
      (.alerts | type == "array") and all(.alerts[];
        (.riskcode | tonumber) == 0 or (.confidence | tonumber) == 0))
  ' "$1" >/dev/null; then
    printf '%s\n' 'The ZAP report is missing, invalid, or contains a Low or higher finding.' >&2
    return 2
  fi
}

sed "s/8001/$port/g" security/zap-baseline.yaml > "$private/public.yaml"
# Only the container receives the bind mount from the private working directory.
chmod a+r "$private/public.yaml"
run_zap "$private/public.yaml" "$PWD/test-results/zap"
gate_report test-results/zap/zap.json

APP_ENV=testing php tests/Support/check-database.php
APP_ENV=testing php tests/Support/read-workload-fixture.php seed "$scope" > "$private/fixture.json"
seeded=yes
python3 -B scripts/testing/zap-authenticated.py "$port" < "$private/fixture.json" > "$private/authenticated.yaml"
mkdir -m 777 "$private/reports"
chmod a+r "$private/authenticated.yaml"
result=0
run_zap "$private/authenticated.yaml" "$private/reports" > "$private/run.log" 2>&1 || result=$?
raw="$private/reports/authenticated.json"
# Export a field allowlist. Raw evidence, request/response messages and cookies stay private.
if [[ -s "$raw" ]]; then
  jq -e '{
    site: [.site[] | {
      name: .["@name"],
      alerts: [.alerts[] | {
        pluginid, name, riskcode, confidence, count,
        instances: [.instances[] | {path: (.uri | split("?")[0]), method}]
      }]
    }]
  }' "$raw" > test-results/zap/authenticated.json
fi
if ! gate_report "$raw" || (( result != 0 )); then
  printf 'Authenticated passive ZAP failed (scanner exit %s). See the sanitized report when available.\n' "$result" >&2
  exit 2
fi
printf '%s\n' 'Authenticated passive ZAP passed for 14 fixed ordinary and administrator API reads.'
RUN
