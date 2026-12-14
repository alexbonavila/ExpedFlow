#!/usr/bin/env bash
set -euo pipefail

event="${1:?GitHub event name is required}"
candidate="${2:?Candidate commit is required}"
tree="${3:?Candidate tree is required}"
max_workers=16
if [[ "$event" != workflow_dispatch && ( -n "${DISPATCH_MUTATION_MODE:-}" || -n "${DISPATCH_MUTATION_SHARDS:-}" ) ]]; then
  printf 'Mutation dispatch controls require a manual run.\n' >&2
  exit 1
fi

case "$event" in
  schedule)
    extended=success
    case "${SCHEDULE_CRON:-}" in
      '17 2 * * 1-6') mutation=incremental ;;
      '17 2 * * 0') mutation=full ;;
      *) printf 'Unrecognized scheduled mutation policy.\n' >&2; exit 1 ;;
    esac
    ;;
  release) extended=success; mutation=full ;;
  workflow_dispatch)
    extended=success
    mutation="${DISPATCH_MUTATION_MODE:-full}"
    max_workers="${DISPATCH_MUTATION_SHARDS:-16}"
    case "$mutation" in full|incremental) ;; *) echo "Invalid mutation mode." >&2; exit 1 ;; esac
    case "$max_workers" in 4|8|16) ;; *) echo "Invalid mutation worker count." >&2; exit 1 ;; esac
    ;;
  pull_request) extended=skipped; mutation=incremental ;;
  push) extended=skipped; mutation=skipped ;;
  *) printf 'Unexpected event: %s\n' "$event" >&2; exit 1 ;;
esac

case "${EXPEDFLOW_MUTATION_POLICY:?Mutation policy is required}" in
  enabled) ;;
  suspended-until-q)
    if [[ -n "${DISPATCH_MUTATION_MODE:-}" || -n "${DISPATCH_MUTATION_SHARDS:-}" ]]; then
      printf 'Mutation dispatch controls are unavailable until Phase Q.\n' >&2
      exit 1
    fi
    mutation=skipped
    ;;
  *) printf 'Unexpected mutation policy.\n' >&2; exit 1 ;;
esac

exec python3 -B "$(dirname "$0")/quality_gate.py" "$event" "$candidate" "$tree" "$extended" "$mutation" "$max_workers"
