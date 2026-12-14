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
    case "$mutation" in full|incremental) ;; *) exit 1 ;; esac
    case "$max_workers" in 4|8|16) ;; *) exit 1 ;; esac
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

jq -e --arg policy "$EXPEDFLOW_MUTATION_POLICY" --arg event "$event" --arg extended "$extended" --arg mutation "$mutation" \
  --argjson max_workers "$max_workers" --arg commit "$candidate" --arg tree "$tree" --arg run "${GITHUB_RUN_ID:?}" --arg attempt "${GITHUB_RUN_ATTEMPT:?}" '
  def core: [
    "backend-quality", "backend-tests", "database-tests", "frontend-quality",
    "frontend-tests", "api-contract", "security", "codeql", "build", "e2e",
    "accessibility", "storage-integration"
  ];
  def mutation_jobs: ["mutation-plan", "mutation-shards", "mutation"];
  def nightly: ["performance", "dynamic-security"];
  def number: type == "string" and test("^[1-9][0-9]*$");
  def sha: type == "string" and test("^[a-f0-9]{40}$");
  def binding:
    .candidate == {commit: $commit, tree: $tree}
    and .run == $run and .attempt == $attempt;
  def static:
    binding and .check == "backend-quality" and
    (if .mode == "fresh" then
       keys == ["attempt", "candidate", "check", "mode", "run"]
     elif .mode == "reused" then
       $event == "pull_request"
       and (.provenance.run | number) and .provenance.run != $run
       and (.provenance.attempt | number) and (.provenance.artifact | number)
       and (.provenance.reference.commit | sha) and (.provenance.reference.tree | sha)
       and .decision.schema == 1 and .decision.candidate == .candidate
       and .decision.reference == .provenance.reference
       and .decision.classification == "frontend-only"
       and .decision.checks["backend-quality"] == "proof-required"
     else false end);
  def integer: type == "number" and . >= 0 and floor == .;
  def reconciled($plan):
    binding and .mode == $mutation
    and ([.total, .fresh, .reused, .detected, .fresh_detected, .workers, .recovered_workers] | all(integer))
    and .total > 0 and .fresh + .reused == .total
    and .detected <= .total and .detected * 100 >= .total * 80
    and .fresh_detected <= .fresh and .fresh_detected <= .detected
    and .detected - .fresh_detected <= .reused
    and (.fresh == 0 or .fresh_detected * 100 >= .fresh * 80)
    and (if $mutation == "full" then .reused == 0 else true end)
    and (.recovered_workers | tostring) == $plan.recovered
    and (.recovered_workers == 0 or ($attempt | tonumber) > 1)
    and .workers <= $max_workers and .workers <= .fresh
    and (if $plan.work == "yes" then .workers > .recovered_workers
         elif $plan.work == "recovered" then .workers > 0 and .workers == .recovered_workers
         else .workers == 0 and .fresh == 0 and .recovered_workers == 0 end);
  ($commit | sha) and ($tree | sha) and ($run | number) and ($attempt | number)
  and (keys == ((core + mutation_jobs + nightly) | sort))
  and ([. as $needs | core[] | $needs[.].result] | all(. == "success"))
  and (."backend-quality".outputs.record | fromjson | static)
  and ."backend-tests".outputs.mutation_policy == $policy
  and ."backend-tests".outputs.database == "passed"
  and ."backend-tests".outputs.contract == "passed"
  and ([. as $needs | nightly[] | $needs[.].result] | all(. == $extended))
  and (
    if $mutation != "skipped" then
      .["mutation-plan"].result == "success" and .mutation.result == "success"
      and .["mutation-plan"].outputs.mode == $mutation
      and (.["mutation-plan"].outputs as $plan |
        (
          ($plan.work == "yes" and .["mutation-shards"].result == "success")
          or ($plan.work == "recovered" and .["mutation-shards"].result == "skipped")
          or ($mutation == "incremental" and $plan.work == "no" and .["mutation-shards"].result == "skipped")
        )
        and (.mutation.outputs.record | fromjson | reconciled($plan)))
    else
      ([. as $needs | mutation_jobs[] | $needs[.].result] | all(. == "skipped"))
    end
  )
' <<< "${NEEDS_RESULTS:?GitHub job outcomes are required}"
