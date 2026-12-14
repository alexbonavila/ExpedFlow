# ExpedFlow CI and quality gates

## Active mutation policy

Phase Q sets `EXPEDFLOW_MUTATION_POLICY=enabled`. The backend job reports this policy on every event and uploads candidate-bound mutation impact for events that plan mutations. Core checks include native CIFS and remain required on every event. The existing protected-base verifier can reuse only eligible backend static evidence on pull requests.

| Event | Mutation mode | Maximum workers | k6 and passive ZAP |
|---|---|---:|---|
| Pull request | Incremental with verified history | 16 | Skipped |
| Protected `main` push | Skipped | 0 | Skipped |
| Monday–Saturday at 02:17 UTC | Incremental with verified history | 16 | Required |
| Sunday at 02:17 UTC | Full | 16 | Required |
| Published release | Full | 16 | Required |
| Manual dispatch | Full by default, incremental offered | 16 by default, 4 or 8 offered | Required |

The active workflow is `ExpedFlow CI` in `.github/workflows/phase-b.yml`. The Q.1 branch proposes the revised manual inputs; main retains its previous policy until integration. Verify the remote head and tree first, then dispatch once per candidate. Immediately verify the run binding, report the handoff and stop. The owner monitors Actions. On explicit continuation, check status once and return immediately if queued or running. See [selective recovery](#selective-mutation-recovery).

```sh
gh workflow run phase-b.yml --repo alexbonavila/ExpedFlow --ref chore/maintenance-q1 -f mutation_mode=full -f mutation_shards=16
```

[Ruleset 28167262](https://github.com/alexbonavila/ExpedFlow/rules/28167262) was active on 13 December with strict `quality-gate`, mandatory PR, no bypass actors and deletion and non-fast-forward protection. Effective branch rules confirmed these controls. The legacy protection endpoint returned 403.

The gate requires the exact job inventory, backend policy and suite outputs, successful required jobs and candidate/tree/run/attempt binding. It validates the event mode, the selected worker ceiling, full inventory reconciliation and the 80% global and fresh mutation thresholds. The 90% PHP line and 100% measurable type coverage thresholds stay active. M10's historical suspension and evidence remain documented below.

## Objective

The original B design and phase-specific instructions below are historical. Use the active policy above and [current configuration](#expedflow-ci-configuration) for execution.

Configure GitHub Actions after establishing Laravel and the repository in A and before any business migrations in C. Automate PHP, frontend, MySQL, security and E2E checks. Corporate installations are deployed separately. Demonstrate that valid code passes and deliberate errors are rejected.

## Proposed workflows

| Job / workflow | Checks | Trigger |
|---|---|---|
| backend-quality | Laravel Pint `--test`, PHPStan + Larastan, Composer validation and type checking | PR, push to main, nightly |
| backend-tests | Pest/PHPUnit unit, feature, integration, architecture, regression and coverage checks | PR, push to main, nightly |
| database-tests | Real MySQL, migrations, rollback, models, concurrency and constraints | PR, push to main, nightly |
| frontend-quality | ESLint, Prettier check, vue-tsc | PR, push to main, nightly |
| frontend-tests | Vitest, Vue Test Utils | PR, push to main, nightly |
| api-contract | Reproducible OpenAPI and validation of actual responses | PR, push to main, nightly |
| security | Composer audit, npm audit, Gitleaks and CodeQL as applicable | PR/push and scheduled according to the tool |
| build | `composer install` from the lockfile and a Vite build with npm ci | PR, push to main, nightly |
| e2e | Playwright, MySQL, temporary server and production build in Chromium, Firefox and WebKit | PR, push to main, nightly |
| accessibility | axe-core on actual harness or application pages | PR, push to main, nightly |
| storage-integration | Disposable Samba, a smoke test and real tests as they become available | PR, push to main, nightly |
| mutation | Pest Mutation with an 80% threshold | Pull request, schedule, release, manual dispatch |
| performance | k6, a performance budget and a synthetic dataset | Nightly and release |
| dynamic-security | OWASP ZAP against an authorized temporary instance | Nightly and release |
| quality-gate | Explicit aggregate of mandatory results | PR, push to main |

Configure Dependabot for Composer, npm and Actions. Its update checks are separate from tests. Choose a simple number of YAML files and jobs and give jobs stable names. Keep mandatory jobs visible so path filters cannot leave the gate pending or misleadingly green. Expensive checks may run outside PRs, but configure and test them and require them for B or release acceptance as applicable. Verify protection before reporting it as configured.

## Environment and reproducibility

- Pin compatible PHP, Laravel, Composer, Node, npm, MySQL, browser, dependency and Actions versions and track lockfiles. Use supported versions and check dependencies during A/B. Use Linux runners and a MySQL service with a health check and CI-only credentials. Isolate each worker's database where applicable.
- Install dependencies with `composer install` and `npm ci`. Use caches only to accelerate installation. Prepare an ephemeral APP_KEY, test configuration and a test database, and migrate from scratch. Keep company and production secrets and infrastructure out of CI.
- Use a real E2E server with HTTP readiness checks and compiled assets. Run tests in real browsers. Mock HTML tests alone are insufficient. Capture traces, screenshots and logs on failure. Validate the reference Apache configuration in Q/R.
- Use an ephemeral SMB service or compatible isolated runner with least privilege and synthetic data. If a hosted runner cannot mount the share, implement and verify a real CI alternative before accepting the control. Keep any fake Storage tests separate from this check.
- Provide local equivalents for CI commands. Proposed Composer scripts are `test`, `test:coverage`, `analyse` and `lint`. Proposed npm scripts are `lint`, `typecheck`, `test`, `build` and `test:e2e`. Document and test the final names. Document any required manual steps.
- Minimize GitHub permissions and keep privileged secrets out of `pull_request` runs from forks. Avoid executing untrusted code with write privileges through `pull_request_target`. Pin actions to trusted revisions, set timeouts and use concurrency controls to cancel obsolete runs. Limit artifact retention and keep secrets out of artifacts.

## Gate and protection

Protect `main` with a ruleset or branch protection that requires PRs and checks and blocks routine bypass and force pushes. Define the aggregate gate with `needs` and evaluate it even after failures. Fail if any mandatory dependency fails, is cancelled or is unexpectedly skipped. Keep `continue-on-error` out of blocking gates. Choose a human review policy that works for the number of contributors. Report independent approval only when it occurred.

The required thresholds are at least 90% PHP line coverage, 100% PHP type coverage, a mutation score of at least 80%, zero test failures, zero formatting, static analysis or build errors, zero secrets and zero unresolved High or Critical vulnerabilities. Document justified exclusions, scope and exact commands. Obtain authorization before lowering a requirement. Evaluate and resolve dependency alerts before the gate or release according to the documented policy and keep them visible. Cover critical scenarios through explicit cases. An empty report fails the criterion.

## Adversarial CI validation (mandatory in B)

Use unmerged temporary branches and controlled, reversible changes. Keep real secrets out of the tests. Verify that the workflow and gate fail for the expected reason and that a PR with the failure cannot merge through the normal process. Revert the changes and verify a final green run.

| Deliberate failure | Expected check |
|---|---|
| False unit assertion | backend-tests |
| PHP type error | backend-quality |
| PHP formatting violation | Pint |
| Invalid migration | database-tests |
| Architecture rule violation | Pest Architecture |
| JSON response that differs from the schema | api-contract |
| Vue type or compilation error | frontend-quality/build |
| False component assertion | frontend-tests |
| False browser E2E assertion | e2e |
| Detectable accessibility violation | accessibility |
| Synthetic value recognized by a test secret rule, using a dummy credential | Gitleaks |
| Coverage below the threshold | coverage gate |
| Mandatory job cancelled or skipped | quality-gate |
| Test Samba share unavailable | storage-integration detects the failure and prevents writes to a local fallback |

Save references to runs and outcomes. Keep deliberate faults, detectable synthetic credentials and unnecessary temporary branches out of main. Exercise nightly and release checks through `workflow_dispatch` or an equivalent so they can be tested ahead of the schedule. Verify that runs generate reports and make failures visible.

## Acceptance of B

Run all applicable checks on a specific commit. Use real PHP, MySQL, Vue, browser, contract and security harnesses. Document local commands, verify scheduling and branch protection, record adversarial test evidence and verify a clean, green main branch. Document categories that lack functional logic and the tests deferred with them. Start C only after resolving infrastructure blockers and demonstrating every mandatory control.

## ExpedFlow CI configuration

ExpedFlow CI runs on pull requests, pushes to `main`, a daily UTC schedule, release publication and manual dispatch. All events require the core jobs. Performance and passive ZAP are required for scheduled, release and manual events. Main pushes run core checks. The aggregate gate checks the exact job inventory and required outcomes, including the event-specific mutation mode and the expected mutation skips on protected main pushes.

The backend test job runs each Pest suite once and captures line coverage, type coverage and JUnit. The `database-tests` and `api-contract` jobs verify the nonempty Integration and Contract suite outcomes from that report. Each job that uses MySQL gets a separate service. It provisions a random password for the restricted testing account and passes values to later steps through the GitHub environment file with masking. Keep all credentials and reports scoped to synthetic data. Frontend and browser jobs install from the npm lock. The E2E and accessibility jobs each install all three browser engines. CodeQL analyzes JavaScript and TypeScript in a dedicated job. Laravel PHP gets Larastan, Pest and the dependency audit.

The branch ruleset must require PRs and the observed `quality-gate` status, prevent force pushes and routine bypass, and use a feasible review policy for the repository's contributor count. Verify that code scanning is enabled for the repository and review the alert results independently of workflow completion. Select the code scanning protection rule for unresolved findings at the required severity where the GitHub plan supports it. Scheduled and release results remain part of phase acceptance even when a PR gate passes. Manual dispatch requires the workflow file on the default branch. The owner controls ruleset changes and integration.

## Deliberate failures observed locally

The following runs used the isolated `validation/phase-b-controls` checkout branched from `2c934ab` and a separate test MySQL container. Each defect was restored after its check. For the Gitleaks run the synthetic fixture was committed and reverted inside that local checkout. The synthetic commits were never published. The feature branch was published, but GitHub's API rejected the PR request and run queries with HTTP 403.

| Deliberate fault | Local result |
| --- | --- |
| Incorrect assertion in the database guard unit test | Pest exited 1 |
| Invalid value passed to a PHP string function | Larastan exited 1 with the argument type error |
| Invalid PHP spacing | Pint exited 1 and identified the affected construct |
| Exception in a baseline migration | The guarded MySQL suite exited 2 |
| Debug dump in application code | Pest Architecture exited 1 |
| Response status value outside the OpenAPI enum | The response validator rejected it and Pest exited 2 |
| Number-typed Vue ref initialized with a string | vue-tsc exited 2 |
| Changed confirmation in the Vue component | Vitest exited 1 |
| Incorrect page title expectation | Playwright Chromium exited 1 |
| Button with no accessible name | The Chromium axe scan reported `button-name` and exited 1 |
| Synthetic Gitleaks sentinel | Gitleaks exited 1 and identified the sentinel rule |
| Unit-only coverage below the 90% gate | The assertions passed, and the coverage minimum caused exit 1 |
| Required result failed, cancelled or skipped | The local aggregate script returned 1 for each outcome |
| Missing extended jobs on a scheduled event | The local aggregate script returned 1 |
| Empty CIFS mount point | The shared copy guard refused the operation and left the underlying directory empty |

The local gate also accepted the expected all-green PR and scheduled result sets. These local inputs exercise the aggregate's logic. The contract-drift push on the temporary validation branch produced a real hosted failure. The backend suite exited 2, the contract check exited 1, and the aggregate exited 1 in [run 45819680432](https://github.com/alexbonavila/ExpedFlow/actions/runs/45819680432). The post-integration acceptance record below tracks PR merge blocking and workflow trigger evidence. Run the full CIFS check on an isolated Linux runner with kernel CIFS and permitted mount capabilities. `bash scripts/testing/storage.sh --check-unmounted` exercises only the shared missing-mount guard.

## Candidate verification and acceptance

The local runtime checks ran against the code at `a8d5ab6`. Composer validation, Pint, Larastan, ESLint, Prettier, vue-tsc, Vite and actionlint passed. Pest executed 28 tests with 97 assertions, including four MySQL integration tests and one contract test. Line coverage was 662 of 662 executable lines across 26 source files, and the declaration-coverage report found zero uncovered lines across its 24 scanned files. Vitest passed one component test. Chromium passed the interaction and axe tests, and the production harness request returned HTTP 404. The workflow's MySQL provisioning script authenticated correctly in a local reproduction of the Actions service.

Before integration, the repository's public branch inventory reported no legacy branch protection and an empty ruleset list. The post-integration record below supersedes that historical observation. Authenticated GitHub API operations returned HTTP 403 through the cloud proxy. The feature branch push is authorized through the Git proxy. Branch rule administration and draft PR creation require authenticated access. Before integration, open the PR, verify the observed required check name and enforce it through the `main` ruleset with required PRs, force-push blocking and a feasible review count. Run and record scheduled, manual and release checks when the workflow is present on the default branch. Use an authorized owner review for integration.

The first two feature-branch runs ([45818569120](https://github.com/alexbonavila/ExpedFlow/actions/runs/45818569120) and [45819062188](https://github.com/alexbonavila/ExpedFlow/actions/runs/45819062188)) passed the backend, frontend, dependency audits, CodeQL execution, three-engine E2E and accessibility jobs. The container-side CIFS check returned exit 2 in both runs and the required aggregate returned exit 1. The push policy skipped mutation, performance and ZAP as expected. The second run used Composer 2.11.2, resolving the first run's warning about the upstream Composer 2.8.8 binary.

The revised hosted workflow passed every core job, including the real CIFS mount and aggregate, in [run 45819539665](https://github.com/alexbonavila/ExpedFlow/actions/runs/45819539665) and in the subsequent [run 45820590297](https://github.com/alexbonavila/ExpedFlow/actions/runs/45820590297) at `e791611`. The separate extended [push verification run 45819755815](https://github.com/alexbonavila/ExpedFlow/actions/runs/45819755815) exercised the same performance and passive security steps used for the scheduled jobs. Performance passed. Mutation exited 1, the passive scan exited 2, and the aggregate exited 1. The matching local mutation run measured 75 of 647 detected (11.59%), below the 80% minimum. The temporary branches were restored after both validation runs. The post-integration record below tracks the actual events.

The restricted behavioral mutation scope and the focused security disposition are documented in [TESTING.md](TESTING.md) and [SECURITY.md](SECURITY.md). The 80% mutation minimum and Low ZAP warning threshold remain in effect. Feature-branch pushes verify the core workflow. The temporary extended validation branch exercises all extended jobs through a push. The post-integration record distinguishes actual events from the temporary push checks. Domain models, business APIs, permission scenarios and operational storage integration remain in their assigned later phases.

### Repository owner integration procedure

1. Open the comparison from `feat/testing-ci-infrastructure` into `main` and create the PR. Match the advertised head SHA to the candidate verification. Wait for the actual PR workflow.
2. In GitHub, open **Settings → Rules → Rulesets** and create an active branch ruleset targeting the default branch `main`. Require a pull request before merging, require status checks, require the branch to be up to date, and block force pushes and deletion. Keep the bypass list empty. Configure reviews in line with repository ownership.
3. Require the GitHub Actions check named `quality-gate` from ExpedFlow CI. Historical runs used the Phase B display name. The database, contract, browser, accessibility and storage checks are required by this aggregate. Keep CodeQL alert review enabled where available.
4. Confirm the rule applies to `main` and verify an actual failing PR check prevents integration. Record the PR workflow and rule evidence, then obtain explicit owner authorization before integrating.
5. After authorized integration, verify the protected `main` push. Run the manual extended workflow from the default branch, observe the actual scheduled workflow and record release-event verification when an authorized release occurs.
6. Review both `validation/` branches against their recorded implementation base. Preserve run URLs and any needed review history. The temporary trigger and deliberate fault can be reverted on their branches. Retire the remote branches only after owner authorization.

## Post-integration Phase B acceptance audit

The implementation was merged through [PR #1](https://github.com/alexbonavila/ExpedFlow/pull/1). The audited default-branch commit is [`f33b90fe196023ffd97568bfbf8f40921c3a83e3`](https://github.com/alexbonavila/ExpedFlow/commit/f33b90fe196023ffd97568bfbf8f40921c3a83e3). The former implementation branch has been deleted.

| Event | Evidence | Result |
| --- | --- | --- |
| Pull request #1 | [45830722868](https://github.com/alexbonavila/ExpedFlow/actions/runs/45830722868) | All core jobs and the aggregate passed. |
| Push to `main` at `f33b90f` | [45832019557](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832019557) | All core jobs and the aggregate passed. |
| Manual dispatch on `main` at `f33b90f` | [45832795169](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832795169) | All 16 jobs passed, including mutation, performance, dynamic security and the aggregate. |
| Push to `main` at `5436acb` | [45951197131](https://github.com/alexbonavila/ExpedFlow/actions/runs/45951197131) | GitHub reported success after English documentation integration. |
| Daily schedule | [Scheduled run 45986529932](https://github.com/alexbonavila/ExpedFlow/actions/runs/45986529932) | The actual `schedule` event passed all 16 jobs on `942e5cdc416947a586ac4167a9a3c5a76197e100`. |
| Published release | [Release-event history](https://github.com/alexbonavila/ExpedFlow/actions/workflows/phase-b.yml?query=event%3Arelease) | No release-triggered run was visible on November 27, 2026. The workflow is configured for `release.published`, and manual dispatch already exercised the extended jobs. Deferring event verification to the first owner-authorized release requires owner approval. An owner-approved disposable repository could verify the trigger mechanics for that repository. |

[Ruleset 28167262](https://github.com/alexbonavila/ExpedFlow/rules/28167262) is active and targets the default branch. Its public rules require a PR, the GitHub Actions check `quality-gate` and an up-to-date branch. They block deletion and force pushes. The public ruleset response independently confirms `bypass_actors: []` and `current_user_can_bypass: never`.

GitHub listed the Phase B workflow as active on November 27, 2026. The workflow is present on the default branch and specifies `17 2 * * *` in UTC. GitHub documents that scheduled events may be delayed or dropped. The history did not show why the slot had no visible run. The schedule was kept as configured. [GitHub schedule documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

The historical [contract-drift run 45819680432](https://github.com/alexbonavila/ExpedFlow/actions/runs/45819680432) proves that the aggregate rejects the defect. It predates this ruleset and ran on a push.

The temporary `validation/phase-b-protection-audit` branch was published from `5436acb`. Commit [`5936f80`](https://github.com/alexbonavila/ExpedFlow/commit/5936f8019aea41c2e4fba07b9334e8539ffb975e) changes only the welcome-page title assertion in `tests/Feature/ApplicationTest.php`. The targeted Pest run executed one test, failed on the altered title and exited 1. The initial cloud environment could not create the PR because its authenticated API returned HTTP 403. The authorized repository connection subsequently created [PR #6](https://github.com/alexbonavila/ExpedFlow/pull/6). The actual [PR run 45952193383](https://github.com/alexbonavila/ExpedFlow/actions/runs/45952193383) failed `backend-tests` on the deliberate title assertion (1 failed, 34 passed, 147 assertions) and failed `quality-gate`. At head `5936f8019aea41c2e4fba07b9334e8539ffb975e` and base `5436acb099c77bbdeea125a440b2f38532abe376`, GitHub returned `mergeable: true` and `mergeable_state: blocked`, confirming effective merge blocking without a content conflict. No merge was attempted.

The failure and blocked state are preserved in the PR conversation. The original test was restored byte-for-byte in [`d448383`](https://github.com/alexbonavila/ExpedFlow/commit/d44838386c1be196f5894b37198dc35c681f436a). The [recovery run 45952671625](https://github.com/alexbonavila/ExpedFlow/actions/runs/45952671625) passed and [PR #6](https://github.com/alexbonavila/ExpedFlow/pull/6) was closed without merging.

The temporary validation branches were absent from the remote at the start of Phase C. The extended branch at `d2a81b2` matched the merged implementation parent `3a66e5b`. The gate-runtime branch at `ea1952b` matched its original base `4b9c946` after the revert. Both base commits are ancestors of `main`. Preserve [extended validation run 45826375945](https://github.com/alexbonavila/ExpedFlow/actions/runs/45826375945) and [contract-drift run 45819680432](https://github.com/alexbonavila/ExpedFlow/actions/runs/45819680432) as the evidence.

### Closeout and operational follow-up

The owner requested repository cleanup and final Phase B closeout on November 27, 2026. [PR #7](https://github.com/alexbonavila/ExpedFlow/pull/7) passed [run 45952196316](https://github.com/alexbonavila/ExpedFlow/actions/runs/45952196316) and was merged at `5f06ab87461bfe719249c94353f8f1405a68c8d8`. The corresponding [main run 45952681738](https://github.com/alexbonavila/ExpedFlow/actions/runs/45952681738) passed. [PR #8](https://github.com/alexbonavila/ExpedFlow/pull/8) passed [run 45952822548](https://github.com/alexbonavila/ExpedFlow/actions/runs/45952822548). The [main run 45955325050](https://github.com/alexbonavila/ExpedFlow/actions/runs/45955325050) passed at the Phase C starting commit `430c9a4`.

The owner accepted Phase B for progression to Phase C from `430c9a4`. Published-release execution and independent review of the CodeQL alert inventory remain open operational follow-up. Retain the existing triggers and gates. The prior manual extended run verified the shared jobs. Record the first authorized published-release run and the GitHub Security inventory review when available. See [SECURITY.md](SECURITY.md) for the dependency updater issue.

## Integrated Phase C

The owner accepted Phase C after integration at `942e5cdc416947a586ac4167a9a3c5a76197e100` through [PR #10](https://github.com/alexbonavila/ExpedFlow/pull/10). The [core run 45959448962](https://github.com/alexbonavila/ExpedFlow/actions/runs/45959448962), [extended run 45959904640](https://github.com/alexbonavila/ExpedFlow/actions/runs/45959904640) and [main run 45960606761](https://github.com/alexbonavila/ExpedFlow/actions/runs/45960606761) each passed. The published release event and independent CodeQL alert inventory review remain operational follow-up.

## Phase D candidate delivery

Phase D used one regular pull request from `feat/authentication-users-d` to `main`. Core CI ran automatically and the historical Phase B workflow supplied extended checks by manual dispatch on the same candidate.

The initial candidate `4654bc4` failed `backend-quality` because the injected password broker interface does not declare the token deletion method. The follow-up uses Laravel's documented facade. Review only the run for the final head when deciding acceptance. [Initial Phase D core run](https://github.com/alexbonavila/ExpedFlow/actions/runs/45972628346)

The owner accepted Phase D and authorized Phase E from `6d8eef9c00f683f2e48e17ff80a18e6019702c11`. The [post-merge push 45997572529](https://github.com/alexbonavila/ExpedFlow/actions/runs/45997572529) passed on that exact commit.

## Phase E review evidence

Phase E uses `feat/authorization-roles-e` and [PR #12](https://github.com/alexbonavila/ExpedFlow/pull/12). The core run passed all 13 required jobs and the original extended run passed all 16 jobs on `dcff07bc1724576a0c294772960abe11bad4ff32`. [Core run 46002765726](https://github.com/alexbonavila/ExpedFlow/actions/runs/46002765726) · [Extended run 46002780640](https://github.com/alexbonavila/ExpedFlow/actions/runs/46002780640)

The real scheduled event is verified above. A published-release event and independent CodeQL alert inventory review remain operational follow-up. A passing CodeQL workflow is evidence of scanner execution.

## Phase E.1 distributed mutation testing

### Diagnosis and reference

Phase C took 23 seconds for mutation execution, Phase D took 1,012 seconds and Phase E took 2,464.69 seconds. Phase E generated 836 mutations in 51 files, with 743 detected, 80 surviving and 13 uncovered for 88.88%. The reference core run took 2 minutes 11 seconds and extended CI took 43 minutes 3 seconds. The hosted mutation job occupied 42 minutes 50 seconds including setup. [Reference core](https://github.com/alexbonavila/ExpedFlow/actions/runs/46002765726) · [Reference extended](https://github.com/alexbonavila/ExpedFlow/actions/runs/46002780640)

Pest 5.3.7 and mutation plugin 5.0.2 run an initial coverage suite, then spawn a PHP/Pest subprocess with the covering tests for each covered mutation. Child runs repeat framework startup, guarded schema refresh and data setup. In the existing local Phase E JUnit report the identity concurrency group used 22.45 seconds of test time and the MySQL group used 10.79 seconds. The concurrency group resets and seeds its schema repeatedly for independently committed transactions. The installed native `--parallel` option supplies worker tokens, while the database guard deliberately fixes one schema and account. Pest test sharding limits which tests run, and does not partition mutation IDs. The existing 128 MB local CLI limit exhausted memory during native generation. Mutation execution now has a 512 MB PHP allowance.

### Distribution and scoring

- The planner asks the installed plugin to generate the full inventory under `app`, `routes` and `bootstrap/app.php` with its default operators. It assigns each portable ID requiring fresh execution to exactly one worker. The ID hashes the repository-relative path, operator and complete rendered mutant. Each worker's artifact also records Pest's original checkout-specific ID.
- The planner starts up to eight hosted workers by default, or up to four by manual selection. Each started worker uses an independent MySQL service container. Each has its own credentials and schema guarded by the existing provisioning and safety checks. Each runs the full initial coverage suite and Pest's original subprocess runner serially. A version-pinned generation subscriber compares the entire native inventory with the plan and selects the assigned IDs.
- Assignments spread each file across runners with deterministic cost tie-breaking. Locally the four-runner plan assigned 209 IDs each with estimated weights of 604–607. The eight-runner plan assigned 103–106 IDs each with weights of 300–304. Those estimates measure distribution. The accepted hosted timings appear below.
- Every result is bound to the commit, mutation configuration, run ID, attempt and exact plan SHA-256. The aggregate checks planned IDs against generated IDs and final outcomes, rejects duplicates, missing reports and invalid values, and computes detected divided by generated over the complete inventory. Shards have no individual minimum. The global gate requires at least 80%.
- Pest's tested, untested, uncovered and timeout classifications are retained in diagnostic artifacts. The adapter checks fresh PHPUnit evidence and process exit status before admitting a result to the gate. It rejects infrastructure failures and unverified timeouts. Pest normally credits timeouts as detected, so timeout investigations require explicit evidence before considering an adapter change.
- The full summary JSON records all results, including survivors and uncovered IDs, wall seconds per worker, combined mutation command runner seconds, slowest worker and worker utilization. Worker utilization is the sum of shard times divided by runner count and longest shard time. For the final comparison, sum the Actions job durations to include setup and infrastructure, and compare the resulting critical path with the two reference runs. Compute end-to-end parallel efficiency as the sequential mutation job time divided by runner count and the elapsed planner-to-aggregate time. Validate totals and classifications against 836/743/80/13 and report any differences. The original run retained aggregate text and no complete per-mutation ID ledger. Equivalent generation can be checked against the unchanged Phase E sources with the pinned generator. Historical per-ID classifications cannot be reconstructed from totals alone.

### CI efficiency and filename transition

Composer caches only locked distribution archives. npm caches only registry downloads. Keys include the lockfile, platform, selected runtime and relevant setup configuration. Each job still installs from the lockfile. The successful Vite build uploads compiled assets once for the four same-run browser, performance and passive security consumers. Each browser job still installs Playwright and exercises Chromium, Firefox and WebKit against its own MySQL service. Test outcomes are stored only as reconciled mutation evidence in the versioned artifact described below.

The display name and concurrency prefix are now `ExpedFlow CI` and `expedflow-ci`. The required check retains the exact name `quality-gate`. Phase E.1 retains `.github/workflows/phase-b.yml` in PR #12 so GitHub can dispatch an existing default-branch workflow on the candidate ref. The obsolete Phase B feature-branch push trigger is removed.

For the Phase F candidate, dispatch `gh workflow run phase-b.yml --repo alexbonavila/ExpedFlow --ref feat/clients-expedients-f -f mutation_shards=8`. The default for manual, scheduled and release events is eight. Manual dispatch also accepts four. The PR triggers core CI. Record both run URLs and the exact SHA, then leave the runs to finish independently. When extended mutation validation fails or is cancelled, start a fresh workflow dispatch on the intended candidate. The planner and every worker must share the same run ID and attempt. GitHub's failed-job rerun can reuse an earlier attempt's planner artifact, which the worker rejects before executing mutations.

After owner-approved Phase F integration, complete the filename transition in an authorized follow-up by running `git mv .github/workflows/phase-b.yml .github/workflows/ci.yml` and updating the current dispatch instructions. Keep the workflow definition and job name `quality-gate` during that move. Check the renamed workflow's PR gate, then after its authorized integration dispatch `gh workflow run ci.yml --repo alexbonavila/ExpedFlow --ref main` and verify the new workflow's extended job results. Preserve historical workflow and run references.

The owner accepted E and E.1 after [PR #12](https://github.com/alexbonavila/ExpedFlow/pull/12) integrated at `b16f3329813e884c7b2c4ec1a222cfc9c05d8620`. The [E.1 core](https://github.com/alexbonavila/ExpedFlow/actions/runs/46011773824), [four-runner extended](https://github.com/alexbonavila/ExpedFlow/actions/runs/46011765743), [eight-runner extended](https://github.com/alexbonavila/ExpedFlow/actions/runs/46016882808) and [post-merge main](https://github.com/alexbonavila/ExpedFlow/actions/runs/46019951613) runs passed. Both extended runs reproduced all aggregate counts and 88.88%. Four-runner logs also matched all 93 non-detected native IDs and classifications. Extended elapsed times were 20m 47s with four runners and 12m 33s with eight. The eight-runner aggregate recorded 631.4 seconds for the longest shard and 3,554.2 mutation-command runner-seconds. This evidence supports the eight-runner default.

## Phase G validation and publication

Phase G uses protected Phase F integration `6dae36bf2b374f4c1b125b1fe1537eecfc428a9b` (PR #13). [Accepted post-merge run](https://github.com/alexbonavila/ExpedFlow/actions/runs/46041291123)

Push each verified Phase G checkpoint to `feat/tasks-g`. The final PR to main triggers core CI. For the exact published branch head, dispatch `gh workflow run phase-b.yml --repo alexbonavila/ExpedFlow --ref feat/tasks-g -f mutation_shards=8` once. Record the run IDs and candidates. The coordinated workflow filename maintenance remains pending. Preserve `phase-b.yml`, the eight-runner default and the existing gate thresholds during G/H/I integration. Hosted acceptance and owner review are required before integration.

### Phase G mutation evidence correction

The initial extended run produced 2,078 outcomes and rejected five claimed detections. Pest's `RemoveArrayItem` operator changed the five task-only assignments from `[$record] = $this->scope->read(AuthorizationInput::identifier($task));` to `[] = $this->scope->read(AuthorizationInput::identifier($task));`. PHP lint rejected each generated source with `Cannot use empty list`. The shard reports classified each as `tested`. Local Pest reproductions exited 1 with empty stdout and stderr and a zero-byte JUnit file. The hosted reports did not retain per-mutant subprocess streams or JUnit files. [Initial extended run](https://github.com/alexbonavila/ExpedFlow/actions/runs/46045351194)

| Worker | Original source | Mutation ID | Tests selected in the local reproduction |
| --- | --- | --- | --- |
| 2 | `TaskAssigneeController.php:25` | `6420f4db69f5a46f4621237f5bbf099aaad527667e0750f0e32516676a97844b` | Assignment replacement and reader permissions, combined lifecycle, bearer contract |
| 2 | `TaskController.php:48` | `2910c9061dd53dc56d19dc065f940fa272665ab6662410c25e1b30d77a415e79` | Task read permissions and scope, combined lifecycle, bearer contract |
| 6 | `TaskChecklistController.php:36` | `c71c426e5ea399f52c84990c4452f98e30ce6dc4275ff8da9a06dab25111ee47` | Checklist CRUD and ordering, checklist grants and rollback, combined lifecycle, bearer contract |
| 7 | `TaskChecklistController.php:43` | `e12f46f02e6c94ac577ce2a1ee65e377a80af836184741dd8874eb943380a6ee` | Checklist CRUD and ordering, combined lifecycle, bearer contract |
| 8 | `TaskCommentController.php:27` | `9283835f973099cc966ce24345791630bf6968815d86e69ffbf152c63ea65f51` | Peer editing and comment trash, comment grants and rollback, combined lifecycle, bearer contract |

The controllers now call `TaskScope::readTask`, which uses the existing authorized task-and-case lookup. The tooling unit suite generates and lints array-item removals in the four affected controllers. This regression failed for all five original sites and passes with the typed lookup. The adapter still requires a fresh PHPUnit report and rejects unexpected process outcomes. The planner regenerates the full inventory under the same operators and measured scope. Use a fresh eight-worker dispatch to gather consistent evidence for the corrected candidate.

The correction passed the guarded MySQL regression with 239 tests, 2,874 assertions and 98.7% line coverage, including all 79 integration and 10 contract tests. Composer strict validation, Pint, Larastan level 8, 100% measurable type coverage and all 15 mutation-tooling tests passed. The regenerated plan contained 2,075 unique mutations across 87 files. Three targeted mutations of the corrected lookup and assignment response each produced a fresh PHPUnit assertion failure accepted by the existing adapter.

## Phase H candidate validation

Phase H retains `.github/workflows/phase-b.yml`, its triggers, the protected `quality-gate` and existing mutation scope and thresholds. Feature-branch checkpoints precede the PR. The final PR triggers core CI. Dispatch the extended validation from the final branch head with `gh workflow run phase-b.yml --repo alexbonavila/ExpedFlow --ref feat/catalogs-h -f mutation_shards=8`. Candidate acceptance requires the exact-SHA core and extended results, including the eight-runner aggregate. Combined integration requires fresh regression and hosted evidence. The published-release trigger and independent CodeQL alert inventory remain operational follow-up.

### G09 combined candidate

Protected main at `fdc75e2e251f736e5054382f4eddb9b8cc6298ab` already includes Phase H. The corrected standalone G run on `7b55e64a4edfc23412deee95c8292132556bc009` passed with 1,728 detections of 2,075 mutations (83.28%), 306 survivors and 41 uncovered. [Main post-merge CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46058055338) · [Standalone G extended CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46077567565)

Use the new core PR run and a fresh eight-worker extended run on the exact combined candidate for G09 acceptance.


### G10 hosted mutation worker budget

Each `mutation-shards` job has a 180-minute execution budget, including setup, the initial test suite, assigned mutations and artifact upload. Pest retains its existing per-mutant subprocess timeout. Worker selection remains eight by default, with four available on manual dispatch. The global gate requires at least 80% over the complete reconciled inventory.

On the G09 extended run, five mutation workers completed and workers 1, 2 and 8 were cancelled about 50 minutes after starting, consistent with the previous 50-minute job budget. Their partial rerun reused the attempt 1 plan and failed the attempt check before running mutations. Dispatch a fresh run with `gh workflow run phase-b.yml --repo alexbonavila/ExpedFlow --ref feat/tasks-g -f mutation_shards=8` so the planner and every worker execute together. [Original attempt](https://github.com/alexbonavila/ExpedFlow/actions/runs/46084721566/attempts/1) · [Partial rerun](https://github.com/alexbonavila/ExpedFlow/actions/runs/46084721566/attempts/2)


## G11 incremental mutation validation

Pull requests use incremental validation automatically. A scheduled run, published release or manual `mutation_mode=full` runs the complete inventory. A manual dispatch can also request incremental mode. Both manual modes retain the performance and passive security jobs. The default worker limit is eight and the alternative is four. Start a new dispatch after a timeout or failure so the planner and workers share one run attempt.

```bash
gh workflow run phase-b.yml --repo alexbonavila/ExpedFlow --ref feat/tasks-g -f mutation_mode=full -f mutation_shards=8
gh workflow run phase-b.yml --repo alexbonavila/ExpedFlow --ref feat/tasks-g -f mutation_mode=incremental -f mutation_shards=4
```

### History and trust

The successful aggregate uploads `mutation-history-v2` with up to 90 days of retention. It records the complete inventory, per-file Git content fingerprints, operator and rendered-mutant SHA-256, coverage grouped by test source with test and line signatures, lexical dependency references, and the runtime fingerprint. Each outcome retains its original execution commit, PR lineage when applicable, run ID, attempt, execution date and duration. Legacy rows are explicitly labeled. Internally, the planner records the reason for fresh execution or reuse of every ID and retains the artifact ID it consulted.

Discovery checks GitHub's run, repository, branch, job conclusions and artifact metadata. It searches successfully validated ancestors of protected main, then eligible runs of the same in-repository branch. Only successful runs of this workflow with successful planner, aggregate and required quality gate qualify. For historical PRs, the recorded head and base must be ancestors of the candidate and reconstruct the recorded checkout tree. Same-branch native history also requires matching verification scripts and workflow apart from job budgets and artifact retention. Fork artifacts and other branches are outside this trust policy. The aggregator recalculates the eligibility of each row from the plan and checks exact candidate, configuration, run, attempt, plan digest, inventory and assignments for fresh reports.

The protected-main full run measured 1,608 / 1,972 (81.54%). G10 measured 2,229 / 2,730 (81.65%). Legacy outcomes can seed v2 only for known old workflow and engine revisions, equivalent PHP-affecting Git trees, identical portable inventories, and matching PHP and Xdebug versions observed in all successful hosted worker logs. The pinned MySQL image and setup contract must match. Legacy artifacts lack test fingerprints. The planner uses the current coverage snapshot only after establishing exact behavioral-tree compatibility and retains the earlier execution provenance. A historical full score can still be reported for a trusted ancestor whose outcomes are incompatible for reuse. [Protected-main full run](https://github.com/alexbonavila/ExpedFlow/actions/runs/46135841287) · [G10 full run](https://github.com/alexbonavila/ExpedFlow/actions/runs/46140423375)

### Impact and execution

The planner compares committed Git blobs across the verified baseline and the candidate. Removed files exit the denominator. Renames replace the old identity with a new path. Changes to controller, request and resource files invalidate their mutants, lexical callers and sources exercised by relevant tests. Changed, added and deleted test files invalidate their prior and current coverage, including changed line relationships and previously uncovered code. Shared test setup and fixtures, database changes, authorization, service binding, configuration, localization and unknown inputs broaden invalidation to the complete inventory. Literal require-only route additions with existing registrations intact and a new static prefix can stay isolated. The route census and source restrictions must both pass. Dynamic PHP dependencies beyond observed coverage and lexical references cannot be proven precisely. Keep shared behavior in the conservative scope and use the scheduled full result to check the incremental analysis.

The existing backend quality job exports PHPUnit's per-test coverage as plain JSON impact metadata. Pest's pinned mutation runner generates and consumes coverage internally. Workers keep their own initial suite, MySQL service, guard and `--no-cache` execution. The initial suite in G10 worker 1 took about 137 seconds from mutation-step start to the test summary. G10 recorded 22,823.81 worker-seconds and 3,381.40 seconds for the longest mutation command. G11 records preparation and execution separately for each started worker. It uses deterministic longest-processing-time-first allocation with prior actual durations and file estimates for new IDs.

A zero-work plan launches no workers. The aggregate must independently reconcile every outcome and prove the worker skip. Its fresh score is absent. Missing, expired or incompatible evidence requires fresh execution. Both the evaluated incremental scope and the complete reconciled inventory must reach 80%. Full mode measures and gates the actual global score. PR CI displays the fresh and reconciled scores separately from the latest verified full result. Scheduled, release and explicit full runs remain independent acceptance evidence.

## Phase I CIFS validation

The existing storage-integration job runs its original shell smoke and a dedicated production-adapter suite with guarded disposable MySQL and loopback CIFS. It records stage diagnostics in the existing storage-integration artifact. The mount-specific suite is outside normal coverage and mutation runner invocations, which continue to cover application storage logic with deterministic filesystem fixtures. Phase I publishes one PR for core CI and dispatches the same workflow on the branch head with mutation_shards=8. Record both run IDs and compare their head SHA to the published candidate. The required quality gate and the workflow filename are unchanged.

### Phase I mutation inventory correction

The original Phase I planner found one repeated portable identifier among 2,448 Pest entries. Pest 5.0.2 applied RemoveArrayItem independently to the two null values in SambaAdapter::state on line 152. The distinct AST nodes begin at byte offsets 6,108 and 6,114. Both changes render the same modified source and coverage line range. The package also issued the same native ID because its hash uses the checkout path, operator and rendered PHP.

The planner and workers now share a version-pinned adapter. For a native collision it replays the affected operator through Pest's own visitor, reconciles the original membership, multiplicity, rendered source and line ranges, then distinguishes the matching mutations by original AST byte offset. The offset is added to the portable identity and to the native worker identity for that group. Every generated mutation remains in the denominator. The worker runs the original mutated source, and the merger continues to check unique identities and fresh evidence for the same candidate and run attempt.

Local four- and eight-worker plans both contained 2,448 unique assignments across 85 files. Four workers each received 612 mutations. The eight-worker distribution was 305, 305, 307, 307, 307, 307, 305 and 305. The repeated eight-worker plan was byte-identical. A targeted native run detected both variants, with separate outcomes and no infrastructure failures. The tooling tests exercise the same-line and separate-line cases, independent checkout paths, matching worker generation, and rejection of missing, unexpected and duplicate results. Hosted acceptance requires the complete fresh eight-worker run, the existing 80% score gate and core validation with the real CIFS job.

GitHub reported PR #16 as merge-conflicted after main advanced during the correction. The branch stays on the accepted Phase F baseline for this correction. Automatic core PR CI requires a mergeable PR. The extended dispatch still runs against the branch candidate and provides independent hosted storage and mutation evidence.

### Phase I storage lock mutation correction

Extended run 46078763449 timed out on four mutations of the CaseStorageLock failure classification. IdenticalToNotIdentical changed the comparison to !== 1, DecrementInteger to === 0, IncrementInteger to === 2, and TernaryNegated negated the original predicate. Each mutation left the exclusive, nonblocking acquisition request intact.

A bounded replay of each exact generated source reached an exclusive lock in the fixture process and a blocking shared lock in the Pest subprocess. The pinned Pest mutation file wrapper replaces the operation passed to flock with LOCK_SH. The holder waited for input that the blocked test could only send after the retry returned. The four bounded local replays ended at 14 seconds with empty JUnit reports. Their hosted timeout evidence was correctly rejected.

The mutation subprocess bootstrap opens CaseStorageLock lease files through PHP's native file wrapper so flock receives the original flags and reports the actual contention result. The adapter restores Pest's wrapper immediately after opening the lease so mutant source loading continues. The ordinary application and the generated mutation inventory keep the same code. The contention test supervises holder readiness and cleanup, and the holder releases its lease independently if its four-second input deadline expires. It checks the busy response during contention, the holder's successful release and the retry result after the release. Related regressions cover acquisition, callback failure and transfer failure. The existing mutation evidence validator still requires fresh subprocess XML for detections and rejects timeouts.

The six initial test warnings in the hosted run were all reported against SambaMountTest before mutation generation. A targeted PHP event trace reproduced a transient readlink warning in the shared test fixture. Its procfs glob included the listing descriptor, which closed before the subsequent readlink. The fixture now keeps the descriptor directory open during enumeration. The six-test targeted run passed and the fixture no longer emitted that warning. The hosted logs identify the tests but omit the individual warning messages.

The four exact variants each produced a fresh HTTP assertion failure with exit 1 in 1.66–1.82 seconds after the correction. A replay with the original source confirmed native LOCK_EX and LOCK_NB behavior and passed after the holder released the lease. A deliberately blocking replay failed at the holder deadline and left no live holder. The focused Pest run used the samba-lock group and evaluated all 38 lock mutations with 30 detected, eight surviving and zero timeouts or invalid evidence.

The final guarded regression passed 267 tests and 2,620 assertions with 97.77% line coverage (3,117 of 3,188) and 100% measurable type coverage. Composer validation, Pint, Larastan level 8 and all 16 mutation-tooling tests passed. The four- and eight-worker plans match the prior inventory of 2,448 mutations across 85 files and assign every mutation exactly once.

### I13 integration and history compatibility

Phase I integrates protected main at c184fcf4f2e1f3dbac09bc4a97cbaf9c29f31d4c. The PR runs mandatory incremental mutation validation and the seven real CIFS stages. The worker budget remains 90 minutes. Scheduled and published-release workflows retain full mutation validation. Use the manual incremental mode for combined performance and passive dynamic security after the successful PR history is available for the same checkout tree. This avoids executing the same mutations again. [Protected main post-merge CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46155731943)

Discovery includes successful same-repository PR evidence at an exact merged head when that head is an ancestor of the protected main merge and the merge is an ancestor of both main and the candidate. The recorded PR base and head must reconstruct the artifact's tree, and that tree must match the protected merge. Existing workflow, job, attempt, runtime, mutation and dependency checks still apply. A replay used the authenticated metadata and downloaded artifact 15265069369 from G11. Its 2,730 outcomes reconciled and were all reusable on the equivalent accepted tree. A controlled controller-only change marked 2,495 outcomes fresh through source or test dependency changes and left 235 reusable. [Accepted G11 PR workflow](https://github.com/alexbonavila/ExpedFlow/actions/runs/46146320851)

The combined candidate changes the pinned mutation adapter inputs through the collision-aware generator, identity, inventory, bootstrap and native lease adapter. The existing execution fingerprint therefore invalidates G11 outcomes globally even at the recorded hosted PHP, Xdebug and MySQL versions. The added storage configuration, migration, routes and shared fixtures independently require conservative invalidation. The prior artifact remains discoverable and retains its original provenance. The version 2 schema and original portable IDs remain compatible for unchanged sites outside collision groups. The AST offset distinguishes members of a collision group, while the unchanged rendered-source digest and strict inventory reconciliation continue to verify assignments and worker evidence.

## Phase J mutation history

Phase J preserves the pinned workflow, execution fingerprint inputs, adapter, provenance verification, 4/8 worker maxima and quality gates. The accepted I13 history is `mutation-history-v2` artifact `15269529171` from run `46157175176`, whose PR head is represented by the accepted main merge tree. Audit crosses shared support services, authorization policy, migrations and the console schedule. Under the existing planner these shared inputs conservatively require fresh execution even if the I13 history is eligible at the hosted runtime. The planner and reconciled result for the exact PR run provide the observed reuse counts.

The automatically triggered PR runs real CIFS and incremental mutation. The I13 performance and passive dynamic-security jobs were skipped on automatic PR CI. Combined manual incremental validation can run after successful history is available for the exact Phase J candidate. Record that run separately.

## Phase K API contract acceptance

The existing `api-contract` job runs the canonical OpenAPI and real HTTP checks through the contract suite. The automatic PR workflow continues to use incremental mutation planning, separate native CIFS and the required `quality-gate`. Candidate-specific combined performance and passive ZAP remain closeout evidence. Use a combined manual incremental run after compatible successful PR history exists, if the exact candidate still needs those checks.

The protected K merge `45ec87c79db76df0c09729f77591a9d3c019d8d5` passed manual extended incremental validation on attempt 1 in 9m 32s, including k6, passive ZAP, real CIFS and `quality-gate`. The planner reported 4,830 mutations across 137 files, with zero fresh and 4,830 reused from the successful K pull-request run. The aggregate reconciled the complete inventory and the worker job skipped as designed. [K extended CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46272605066) · [K pull-request history](https://github.com/alexbonavila/ExpedFlow/actions/runs/46197953594)

## Phase L validation and publication

The Phase L pull request automatically runs the existing core jobs and incremental mutation gate against its exact candidate. The browser jobs use the existing Chromium, Firefox and WebKit matrix to run the Phase B harness and Phase L identity and accessibility specs. The isolated native CIFS stage, API contract checks and security gates stay required. The L workflow's reconciled mutation result and elapsed time are reviewed on the PR, with 15 minutes as the operational target. Preserve the open published-release verification, CodeQL alert inventory, Samba warning investigation, optional workflow filename transition and incident retention decision.

### L09 hosted regressions

The first automatic run on `478d0f52815669d7334faa42b94ac8d0d7314a2c` found two regressions. The build-free `backend-tests` job returned HTTP 500 from the `/` CSP test because the SPA Vite manifest was absent. The `accessibility` job reported insufficient contrast on the expanded mobile menu button in Chromium, Firefox and WebKit. The backend failure skipped the mutation plan and shards. Mutation aggregation and `quality-gate` rejected the candidate. All 24 E2E checks passed across the three browser engines. [Initial Phase L workflow](https://github.com/alexbonavila/ExpedFlow/actions/runs/46303704873)

The L09 push to PR #19 starts a fresh automatic incremental workflow. The CSP test now provides its own manifest, so the backend and mutation workers can exercise the real renderer without a frontend build. The mobile menu button uses stable high-contrast colors and the browser suite covers its visual states. [PR #19](https://github.com/alexbonavila/ExpedFlow/pull/19)

## Phase L.1 input audit

The owner merged PR #19 at `10b66449170dd7db1300ab5788221252b33d5028`, tree `0b3bd4a7d40969206829e4f51e29d2ea4c480c90`. Its parents are the protected K baseline and the verified L09 head. All 12 core jobs and `quality-gate` passed on the protected-main push. [Accepted PR](https://github.com/alexbonavila/ExpedFlow/pull/19) · [Main core CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46317713721)

L09 took 89m 10s. Its planner assigned 4,837 fresh mutations across 137 files and reused zero. Eight workers produced 4,233 detections and an 87.51% aggregate. The successful L09 run published `mutation-history-v2` artifact `15332415301`. The accepted K incremental dispatch took 9m 32s with 4,830 reused and zero fresh. L changed routes, Blade, PHP tests and browser fixtures alongside browser source and tooling. The planner conservatively invalidated the mixed change. A standalone browser change was also treated as unattributed by the existing path policy. [L09 CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46308221309) · [K incremental CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46272605066)

| Checks | Effective inputs and evidence |
| --- | --- |
| Backend quality | PHP and Composer from the pinned action, lockfile, Pint and Larastan configuration, PHP paths and Python tooling tests. Job success covers Composer validation, lint, analysis and tooling tests. |
| Backend tests and declaration coverage | Restricted MySQL, pinned image, PHP/Xdebug, lockfile, PHPUnit configuration, routes, views, PHP tests, migrations, locale files and fixtures. Produces JUnit, Clover, type metrics and, for mutation events, a per-test coverage and route snapshot. |
| Database and API contract | Gate on nonempty passing integration and contract suites in that same JUnit report. Contract tests read canonical OpenAPI and historical JSON fixtures. |
| Frontend quality, Vitest and build | Pinned Node and lockfile, Vue, test sources, build and lint configuration. The build publishes compiled assets for same-run consumers. |
| Browser E2E and accessibility | Compiled assets, Chromium/Firefox/WebKit, PHP and MySQL, routes, views, guarded browser fixtures, Playwright and axe. Always current. |
| Security and CodeQL | Composer/npm advisory streams, Gitleaks history and CodeQL runtime. Always current. |
| Real CIFS | Host kernel mount behavior, pinned MySQL, synthetic Samba, adapter and fixtures. Fresh evidence required. |
| Mutation | Exact candidate inventory for `app,routes,bootstrap/app.php`, Pest engine, source fingerprints, PHP/Xdebug/PDO/MySQL, coverage and route evidence, accepted tree ancestry and attempt-specific reports. |
| k6 and ZAP | Compiled assets and live test server on scheduled, release and manual runs. |
| Quality gate | Exact required job set and event-defined skip/mutation semantics. |

PHPUnit discovers PHP tests under the explicit suites in `phpunit.xml`. The architecture suites inspect PHP types. The SPA nonce test renders from a private synthetic Vite manifest, and the PHP test jobs do not build or read browser modules. Vue, TypeScript and CSS in the audited SPA and test paths are candidates for independent treatment. Browser fixture PHP, Vite and package configuration, Blade, routes, OpenAPI, and verification recipes can affect backend evidence and require explicit scrutiny.

### L.1 hosted benchmark

Use the automatic workflow for the L.1 implementation PR as the cold comparison. Its workflow and verifier inputs changed, so the static quality wrapper must execute fresh and the mutation planner must evaluate compatibility from the complete candidate tree. Record the actual planner result and any fallback reason after that run. L09's 89m 10s came from a mixed application integration. K's 9m 32s came from a verified equivalent-tree incremental dispatch with extended jobs. Neither is a matched browser-only PR.

After owner-approved integration, require a green protected-main push to seed the new static evidence and retain the accepted L.1 mutation history. Use the first legitimate change that is confined to an audited browser module or spec. Compare its full integration tree against both the recorded PR base and the eligible evidence tree. Record the candidate and reference trees, execution event, workflow run and attempt, and static and mutation artifact provenance. An expired artifact or a changed hosted image is an ordinary cold fallback.

The warm target is under 15 minutes from workflow start to the required gate. Record separately any queue delay, elapsed workflow time, static checks reused, fresh core checks, total mutation inventory, evaluated and reused outcomes, reconciled score, and worker count. Verify all browser, build, security and real CIFS results. The expected warm configuration is one reused static check, eleven fresh core checks, zero fresh mutations and no workers, with the planner and aggregate still running. A coverage or runtime difference may legitimately require fresh work. Verify counts and timing from the actual run.

The local tooling fixtures exercise the warm unchanged inventory, a multi-commit frontend branch with a moved backend base, incompatible static evidence, and a mixed or cold fallback. These fixtures establish classifier and gate behavior. Warm hosted validation is pending the protected-main evidence seed and an eligible frontend-only PR. An auxiliary benchmark branch or PR requires separate owner authorization.

### L.1 check policy and evidence before M10

The classifier compares complete tracked Git trees, including blob IDs and modes. It separately reports path class and proof eligibility. Regular Vue, TypeScript and CSS SPA modules and the audited frontend test and browser spec paths can qualify for independent PHP inputs. Declarations, generators, configuration, unknown paths, unsafe modes, cross-scope renames, PHP fixtures, Blade, routes and canonical OpenAPI force fresh work or conservative mutation invalidation. The prose allowlist names individually reviewed documents. Workflow job budgets and pinned upload retention are the only normalized orchestration fields in the mutation recipe.

Only `backend-quality` can reuse a core result. The PR wrapper uses the verifier from a detached checkout of its protected base. The verifier checks same-repository PR identity, the exact integration parents, protected-main ancestry, and full relevant inputs against a successful protected-main push. It also checks the producing job and attempt, fresh validation step, required gate, archive identity and contents, current runner image and effective tooling fingerprint, and passing static check report. The bounded JSON archive is read in memory. Its name includes the producing attempt, and it expires after 30 days. The wrapper runs Composer validation, Pint, Larastan and tooling tests whenever proof is unavailable.

Backend tests stay fresh, including Pest, its real MySQL and build-free SPA fixture, line and type coverage, and the per-test coverage and route snapshot required by mutation planning. Historical static evidence cannot establish equivalence for the live, time-sensitive PHPUnit or MySQL run. The integration and contract outcomes follow the current JUnit suites. Real CIFS stays fresh because a past run cannot establish the current kernel mount behavior. Frontend quality, Vitest, build, all three browser projects, dependency audits, Gitleaks and CodeQL stay fresh.

| Event | Static PHP | PHP suites, frontend, browser, security, CIFS | Mutation | k6 and ZAP |
| --- | --- | --- | --- | --- |
| Same-repository PR to protected main | Fresh or verified protected-main evidence for browser-only inputs | Fresh | Incremental | Expected skip |
| Other PR | Fresh | Fresh | Incremental with fresh execution for forks | Expected skip |
| Protected-main push | Fresh, eligible to seed static evidence | Fresh | Expected skip | Expected skip |
| Schedule, release or full dispatch | Fresh | Fresh | Full | Fresh |
| Incremental dispatch | Fresh | Fresh | Incremental | Fresh |

The planner still generates the candidate mutation inventory. Compatible historical outcomes retain their original run and attempt and must match current source, mutation identity and impact fingerprints. The aggregate reconciles all current IDs and binds the result to the current commit, tree, run and attempt. Only a complete compatible inventory can produce zero workers. The gate independently checks totals, fresh and reconciled thresholds, exact job membership, event policy and candidate binding. Preserve 90% lines, 100% measurable types and 80% mutation thresholds. Historical mutation artifacts retain the existing 90-day policy. Coverage impact and suite evidence retain their existing retention.

For an unexpected fresh run, inspect the PHP static quality and mutation summaries. Compare the full referenced trees, runner versions, scope, recipe, fresh reasons and per-test coverage. Treat missing evidence, expired artifacts, unexpected modes, changes to the verifier and canonical API differences as expected causes for fresh work. Preserve the separate CodeQL alert inventory, five Samba warning cases, release-event verification, incident retention decision and optional workflow filename maintenance.

### L1.09 action pin regression

The new static PHP evidence upload step used a 39-character `actions/upload-artifact` commit reference. The `backend-quality` job failed during setup on attempts 1 and 2 of run `46319574934`. L1.09 restores the same full commit pin used by the other upload steps. The Python tooling suite now checks 40-character hexadecimal pins in workflows and composite action manifests and permits repository-local action references. The new check identified the truncated reference before the correction. [Failed L.1 workflow](https://github.com/alexbonavila/ExpedFlow/actions/runs/46319574934)

Attempt 1 evaluated 4,837 mutations and detected 4,233 for an aggregate score of 87.51%. Attempt 2 retained attempt 1's mutation evidence. Historical reuse requires a successful workflow and gate, and same-run reconciliation requires the current attempt. Both attempts failed the required gate. The successful Phase L and K histories also predate the current workflow recipe. The corrected candidate is expected to execute fresh mutations.

### Phase M starting evidence

Protected main at `140a807d67c6aefdea8bdc976e4f77155094776c` (tree `3996f7ae3576e0c6664263f965e53360e8d1c6ef`) passed the core workflow and required quality gate in run `46376302454`, attempt 1. Its fresh backend-quality job published unexpired `php-static-evidence-v1-attempt-1` artifact `15355654862`. The accepted L.1 PR run `46365702630`, attempt 1, passed with 4,837 fresh mutations and 4,233 detected (87.51%). Its unexpired mutation history is artifact `15356512955`. [Protected main workflow](https://github.com/alexbonavila/ExpedFlow/actions/runs/46376302454) · [L.1 PR workflow](https://github.com/alexbonavila/ExpedFlow/actions/runs/46365702630)

M01 anticipated a mixed classification because explicit Laravel views were required for direct SPA navigation and guarded PHP fixture changes were needed for privileged browser tests.

The M09 candidate was classified `mixed-or-unknown`. The five deep-link view registrations in `routes/web.php` and their regression test are PHP inputs. The guarded PHP browser fixture and its TypeScript driver are shared integration inputs. The driver falls outside the audited browser-spec patterns. Those inputs required fresh static and mutation execution under the policy that applied to M09. The browser projects, CIFS check and static evidence rules remain in effect under M10.

### M10 regression coverage

The historical M10 gate tests exercised the suspended policy across all five events. They reject missing mutation jobs, unexpected mutation execution, missing or inconsistent policy reporting, legacy manual mutation overrides and failed, cancelled or unexpectedly skipped required jobs. The enabled-policy tests retain the candidate-bound mutation and historical evidence checks for Phase Q.

## Phase Q exact-candidate handoff

The implementation branch starts at the accepted Phase P merge on protected `main`. Its checkpoint history is the publication ledger. The required `quality-gate` still demands a current successful result and the exact job inventory. The first full run failed on a Critical development dependency advisory. Q11 resolved the advisory locally, and the required npm audit gate remains at High.

The original Q dispatch used branch defaults while main still had the older interface. Impact, plan and worker diagnostics have seven-day retention. Reconciled mutation history has 90-day retention.

Q subsequently passed both full and incremental validation. Release publication testing remains assigned to R.

### Phase Q worker budget correction

The full candidate run planned 4,876 fresh mutations across 137 files across eight workers, with zero reuse. Seven workers evaluated 4,266 mutations, with 3,730 detected, 423 surviving and 113 uncovered. The resulting 87.44% is partial. GitHub recorded worker 7 as cancelled after 90 minutes and 17 seconds. The aggregate and quality gate rejected the incomplete inventory, and the security job failed on the Critical npm advisory. Functional, database, frontend, browser, accessibility, real CIFS, k6, CodeQL and ZAP jobs passed. [Previous full run, attempt 1](https://github.com/alexbonavila/ExpedFlow/actions/runs/46595499318)

The owner published the 180-minute job budget in `a85abab`. Q11 retains the per-mutant timeout, worker count, source scope, evidence validation and thresholds. The clean npm install, production and full audits, ESLint, formatting, strict TypeScript, 137 Vitest cases, build, 54 tooling regressions, and Actionlint with ShellCheck passed for the corrected dependencies. The corrected dispatch had to evaluate the complete generated inventory with zero reuse and meet the 80% mutation gate on the exact candidate. The earlier attempt supplies historical diagnostics only. [Q11 dependency review](SECURITY.md#phase-q-security-review)

## Phase Q results and December incident

On 1 December 2026 the full and PR runs used `08cb8691e8f01dad02fa249f7ec384908f7bcf11`. PR #25 merged as `d87f89a99cf8b7511fdcbf28af4f1f84eddab59d` with identical tree `4caa927f09ae3f4708546b4de83c1e587160f40a`.

| Event | Observed outcome |
|---|---|
| [Full 46613684378](https://github.com/alexbonavila/ExpedFlow/actions/runs/46613684378) | All 25 jobs passed including eight workers, native CIFS, k6, ZAP, CodeQL and gate. 4,876 fresh, zero reused, 4,265 detected, 481 survived, 130 uncovered (87.47%). |
| [PR 46644386667](https://github.com/alexbonavila/ExpedFlow/actions/runs/46644386667) | Passed with 4,876 verified reused outcomes and zero executions. Workers skipped. |
| [Main 46646515851](https://github.com/alexbonavila/ExpedFlow/actions/runs/46646515851) | Core and gate passed on the merge. |
| [4 December 47258142263](https://github.com/alexbonavila/ExpedFlow/actions/runs/47258142263) | Last successful schedule before nine consecutive failures through 13 December on unchanged main. |
| [5 December 47511485479](https://github.com/alexbonavila/ExpedFlow/actions/runs/47511485479) | npm audit failed. Composer passed. |
| [13 December 49132135726](https://github.com/alexbonavila/ExpedFlow/actions/runs/49132135726) | Both [audits](https://github.com/alexbonavila/ExpedFlow/actions/runs/49132135726/job/151137462388) and the gate failed. Gitleaks and the other 23 jobs passed, including 4,876 fresh mutations at 87.47%. |

Q.1 is pending hosted validation. See [remediation](SECURITY.md#q1-dependency-review) and the [candidate ledger](DEVELOPMENT_PLAN.md#phase-q1-maintenance-ledger). Historical outcomes do not validate changed locks.

## Q.1 mutation efficiency correction (14 December 2026)

[Run 49155064926](https://github.com/alexbonavila/ExpedFlow/actions/runs/49155064926) on `6b4c6d71f0ee6be63e5027fb6082dbcaf853f998` was cancelled after worker 4 reached its 180-minute job budget. The other seven workers completed. Worker 4 spent 1,250.92 seconds on its initial 406-test coverage run and approximately 845 seconds generating mutations; worker 2 took 194.46 and approximately 134 seconds respectively. Worker 4 was still reporting outcomes near cancellation. The exact host-level cause is not established. The incomplete inventory cannot pass the gate.

The correction raises the default ceiling to sixteen isolated workers (four and eight remain selectable), retains daily audits and extended checks with incremental mutations Monday–Saturday, and runs full mutations on Sundays, releases and explicit full dispatch. A worker now has a 240-minute job budget and a 225-minute mutation step budget, plus a 25-minute initial preparation guard that fails slow preparation without accepting partial evidence. Historical durations from verified matching mutation identities guide scheduling even when dependency changes require fresh outcomes. Recent hints take priority over older durations. Missing measurements use deterministic file estimates. The planner assigns the longest estimated tasks first and can reduce the worker count for small workloads. The earlier cancelled run supplies no evidence for a new candidate.

### Selective mutation recovery

For runs using the corrected workflow, the owner can retry one failed job, the failed jobs together or the entire workflow. GitHub reruns dependent jobs and may keep successful prerequisites. An E2E retry can retain a successful build, static checks and complete mutation result. A matrix retry can retain the plan and all successful sibling workers. If the plan itself must be regenerated, retry the planner and its dependents. Use **Re-run all jobs** when the original prerequisites are unavailable or invalid. A separate dispatch starts a new run and cannot recover these workers.

1. The planner recomputes the complete inventory and assignments. A canonical SHA-256 binds run, commit, configuration, head, base, tree, runtime, coverage, dependencies, execution mode, history, timing inputs and exact partition. Only the attempt number, elapsed planning time, displayed latest full score and recovery records are excluded. The plan file itself has an independent SHA-256 checked by workers and aggregation.
2. The planner looks for each worker's latest execution in prior attempts of this run. It requires unique successful planner and worker jobs on the expected head, matching job log receipts for the plan and report, and one unexpired, same-repository artifact. It verifies the archive size, SHA-256, report layout, original attempt, plan checksum, complete generated assignment and Pest outcomes. It reads JSON directly from the archive. Forks have no access to this recovery path.
3. Only missing or invalid shards enter the matrix. Missing logs, expired seven-day artifacts, failed or cancelled jobs, changed plans, conflicting IDs and unverifiable evidence require fresh execution. If all workers are recovered by the planner, the matrix can be skipped with explicit recovery counts. When the planner is retained, the aggregator separately verifies the original planner receipt and loads successful earlier workers against that exact file checksum. It reconciles those with reports from newly executed workers. Incremental zero-work plans remain a separate case.
4. Aggregation rechecks every recovered report against its original context and every new report against the current plan. History retains the original execution attempt, job and artifact identifiers and checksums for recovered workers. Each inventory ID must occur exactly once. Infrastructure failures, nonzero exits, timeouts and incomplete evidence fail reconciliation. Only Pest's tested outcomes count as detections.

The gate checks that worker counts agree with the planner and matrix status. Full mode requires the whole inventory measured within this run and zero historical reuse. Both the fresh and global scores must reach 80% whenever their denominators are nonzero. Core checks, daily security audits, extended checks and the 90% line and 100% measurable type thresholds remain mandatory under the active event policy. Hosted acceptance remains pending.

### Q.1 retry incident and corrected gate

[Run 49233911960](https://github.com/alexbonavila/ExpedFlow/actions/runs/49233911960) used commit `0bf33118b31e77dac069053f8e62453c08d2d5d6`, tree `59cc237b02cd00c7e54b09118ac136f27b1e736e`. E2E failed on attempt 1 and passed on attempt 2. GitHub retained the attempt-1 backend and mutation records. The owner reported 16 successful workers and 4,265 detections out of 4,876 mutations (87.47%). [Gate job 151494854291](https://github.com/alexbonavila/ExpedFlow/actions/runs/49233911960/job/151494854291) failed on attempt 3. The old gate required both records to have attempt 3. This run failed overall and cannot seed accepted mutation history.

GitHub creates job entries with new IDs and attempt numbers for retained executions. In this incident their creation times followed their completion times. The source lookup follows the same runner, start and completion times back to the original successful job in the same repository, run and head. A subsequent failed or ambiguous execution blocks fallback. Job lists are cached only for the current verifier process.

The shell entry point validates event policy. The Python gate checks the complete prerequisite list, actual job outcomes, static evidence, dispatch limits and mutation scores. On retries it independently resolves the producer of each backend-quality, planner and aggregate record. It compares retained records against SHA-256 receipts from the original job logs. Static receipts cover the runtime fingerprint and record. Mutation receipts bind the raw plan checksum, execution identity, complete inventory count and history digest. The gate verifies the retained history ZIP, recomputes the record and checks the checkout, runtime and inventory fingerprints and outcomes. Verification uses read-only Actions access. Diagnostics identify the rejected condition without dumping records, logs or credentials.

The planner and workers use the producing attempt for coverage and plan downloads. Retried jobs retain the original input identities and record their own execution attempts. Newly planned recovery and retained matrix results are counted separately. Missing, expired or unverifiable evidence blocks acceptance. Cross-run static and mutation history discovery still requires an eligible successful run and its established compatibility checks. The corrected candidate changes the workflow and verifier inputs, so its acceptance requires a fresh full dispatch with 16 workers.
