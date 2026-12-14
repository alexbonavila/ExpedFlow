# Development and acceptance plan

## Order and dependencies

Phase 0 establishes requirements and documentation. A → B → C must run in that order. Accept the D–K backend before L. Build the L–P functional frontend on validated contracts. Q, Q.1 and R consolidate, maintain and distribute the application. Define S later. Start later phases only when authorized and keep changes within the requested scope. Parallel work requires agreement and must preserve dependencies and contracts.

| Phase | Scope and deliverables | Exit criteria |
|---|---|---|
| 0 | Documentation, requirements, architecture, standards, tests and plan | Consistent documents, technical proposals distinguished from requirements, no functional code |
| A | Laravel foundation, GitHub, MySQL, configuration and environments | Local startup and database connection, repository and documentation, secret-free `.env.example`, lockfiles and base commit |
| B | Complete testing, CI and quality controls | Verified harnesses and gates, adversarial tests, main branch protection and actual evidence, with no early business functionality |
| C | Complete database | Final dictionary, migrations, models, factories, seeders, foreign keys, indexes, constraints and MySQL tests, with migration and rollback verified |
| D | Authentication and users | Sanctum, sessions and tokens, login, logout and reset, administrator bootstrap, closed registration, user management, locale and tests |
| E | Roles and permissions | Spatie, initial and configurable roles, Policies, authorization matrix and escalation, soft deletion and hard deletion tests |
| F | Clients, cases and numbering | CRUD, unique clients, two client relationships, concurrent annual codes, limit of 999, initial statuses, case soft deletion and restoration, and cascade coordination with G |
| G | Tasks, assignments, comments and checklists | CRUD, multiple assignees, one optional date, shared order, editing other users' comments, and correct cascade and restoration |
| H | Statuses, templates, tags and preferences | Shared catalog, referential integrity, independent template copies, colors and unique names, and multi-user Kanban behavior |
| I | Samba and incidents | Template copies, API uploads, failure or missing-mount recovery and incident table, with real SMB tests and no listing or deletion |
| J | Auditing | Business changes and actors, relationship changes, annual retention, scheduler and tests, with auditing of earlier flows verified |
| K | API consolidation | Complete endpoints and policies, OpenAPI, contracts and JSON errors, unpaginated filters, backend integration, security and regression tests |
| L | Frontend infrastructure | Compatible Vue and AdminLTE, router, localization, API client, layouts, login, build and tests |
| M | Administration | Users, roles, permissions, statuses, templates and catalog as authorized, with E2E tests |
| N | Clients and cases | Creation and editing, types, tags, tables, trash, incidents and basic export |
| O | Kanban | General board with personal order and visibility, shared task board, drag and drop with an accessible alternative, and two-user E2E tests |
| P | Calendar, tables and CSV | All-day and timed assigned tasks, local filtering, sorting and pagination, CSV and tests |
| Q | Comprehensive validation | Full E2E, browser, accessibility, performance, security, Samba failure and recovery, quality and regression tests. Restore mutation testing and pass a complete fresh inventory at 80% or higher before acceptance. Restore incremental reuse for subsequent development. |
| Q.1 | Dependency security, compatible maintenance and documentation reconciliation | Clean production audits, passing full audit gates, reviewed development risk and independent alerts, local evidence, fresh full validation of the final tree and protected incremental PR gate |
| R | Installation and stable release | Apache/PHP/MySQL, SMTP, Samba, cron and traditional setup instructions, with installation and upgrades verified |
| S | Future Android app | Define its own requirements, use the API contract and Sanctum, and wait for scope approval before development |

Phases F–J may need models or catalogs created in C even if their administrative endpoints come later. A cross-cutting rule is complete only after verification in the phase that incorporates all of its dependencies. Consolidate auditing in J while retaining coverage of earlier changes.

## Phase A instructions

1. Check the environment and select supported, compatible Laravel/PHP/MySQL/Node versions. Record the actual versions. Create a clean Laravel project at the repository root without a functional frontend or unnecessary domain packages.
2. Add the twelve Phase 0 files. Update startup documentation with actual commands. Keep standard Laravel files and conventions.
3. Set up the MySQL development connection and a separate test database. Put necessary non-secret variables in `.env.example`. Check `.gitignore` and lockfiles. Prepare language and time zone settings and defer functional models.
4. Verify startup, baseline framework migrations against a disposable database and the existing baseline tests. Record commands, versions, results and commit. Defer installation of the ExpedFlow schema.
5. Confirm the GitHub repository and a clean working tree. Report pushes or CI only after verifying them. Close A before starting B.

## Phase B instructions

### B01 — Inventory and tools
Read TESTING.md/CI.md. Select compatible versions of Pest/PHPUnit and its plugins, Pint, Larastan, frontend tools, Playwright and supporting tools. Install only necessary dependencies and record lockfiles. Prepare the test environment, scripts and documentation. Choose measurable thresholds and justify them.

### B02 — Backend and database
Configure discovery for unit, feature, integration, architecture, contract and regression suites, along with line and type coverage and mutation testing. Use isolated real MySQL. Provide runnable tests for baseline migrations, rollback, existing factories and seed data, transactions and concurrency. Configure Laravel fakes and storage, mail and console tests. Defer business models.

### B03 — Frontend and browsers
Provide a minimal Vue harness, ESLint, Prettier, TypeScript, Vitest and Vue Test Utils. Build with Vite and use a real temporary server. Run Playwright in Chromium, Firefox and WebKit, use axe-core and test data, and capture screenshots and traces on failure. Keep the harness limited to testing. Integrate JSON contracts and minimal verifiable localization.

### B04 — Security, performance and storage
Configure Composer/npm audits, Gitleaks, CodeQL, Dependabot, ZAP, k6 and a test Samba share. Run a reproducible smoke test. Keep real company systems out of testing. Resolve SMB runner compatibility and permissions or document the blocker and keep the phase open.

### B05 — Workflows
Automate jobs for PRs, main pushes, nightly runs and releases with least privilege and artifacts. Share local and CI scripts, readiness checks and timeouts. Configure the aggregate gate and branch protection. Test manual dispatch for the scheduled checks. Production CD is out of scope.

### B06 — Control tests
Run the deliberate failure matrix from CI.md on temporary branches. Verify detection, the gate and actual integration blocking, then revert each change. Verify a final clean and green main branch. Record actual run URLs and IDs, results, versions and effective protection settings.

### B07 — Acceptance
Deliver the tool inventory, commands, suites and workflows, actual local and CI results, metrics, gate tests, maintenance documentation, and functional categories deferred to C–Q. Authorize C only after B passes every mandatory control. Record permission, runner and service blockers accurately.

## Closeout format for every phase

- Phase, commit and branch, with the requested and delivered scope.
- Met requirements and acceptance criteria with evidence.
- Changed files, technical decisions and reasons.
- Tests and commands run, with separate local and CI results.
- Failures, limitations and legitimately deferred work. Report execution only with evidence.
- Working tree and integration status, plus a recommendation for the next phase. Do not start it automatically.

## Current integration status

A–Q are integrated. The phase notes below preserve original scope, candidate history and the checks required at each checkpoint. Merge records establish integration only. See the [Q.1 ledger](#phase-q1-maintenance-ledger) for current work. R and S remain pending.

| Integrated work | Protected main merges in order |
|---|---|
| Foundation and backend through E.1 | A foundation, B #1 and closeout #8, C #10, D #11, E and E.1 #12 |
| Domain and API | F #13 `6dae36b`, H #15 `fdc75e2`, G #14 `c184fcf`, I #16 `265da15`, J #17 `8226928`, K #18 `45ec87c` |
| Web application | L #19 `10b6644`, L.1 #20 `140a807`, M #21 `cfa26a4`, N #22 `9abbf9e`, O #23 `1b524ef`, P #24 `81522fe` |
| Comprehensive validation | [Q #25](https://github.com/alexbonavila/ExpedFlow/pull/25) on 1 December. Validated `08cb8691e8f01dad02fa249f7ec384908f7bcf11` and merged Q.1 base share the tree below. [Full, PR and post-merge evidence](CI.md#phase-q-results-and-december-incident). Independent alert review remains outstanding. |

## Status of this document

The Phase 0 package documents the plan and records A–S as pending at that baseline. The package did not create a repository, Laravel project, dependencies or CI. Finalize technical implementation decisions in their assigned phases and preserve confirmed requirements.

## Phase A and B status

Phase A is closed on the owner's supplied baseline evidence for commit `22528be`. The cloud reran the two inherited tests and Pint and confirmed the base Laravel page. The original cloud Vite configuration depended on a font CDN that the proxy blocked. The Phase B build now bundles the same font from the npm lockfile and ran locally.

Phase B was integrated through PR #1 at `f33b90f`. The default-branch push and actual manual extended workflow passed. The English documentation and acceptance audit were integrated through PR #5 at `5436acb`. Actual protected-PR merge blocking was verified in PR #6; its deliberate fault was reverted. The Node declaration update policy was integrated through PR #7. The [CI closeout record](CI.md) identifies final run verification and outstanding operational event checks; [SECURITY.md](SECURITY.md) records dependency and alert-review follow-up. The owner accepted Phase B and authorized Phase C from protected main commit `430c9a4`. The scheduled workflow passed. Published-release event verification and independent CodeQL alert inventory review remain operational follow-up.

## Phase C status

The candidate on `feat/database-schema-c` delivers the functional schema, Eloquent relations, localization persistence, initial status seed and synthetic MySQL verification. See [DATABASE.md](DATABASE.md) for the dictionary and invariants and [TESTING.md](TESTING.md) for local results. The owner accepted Phase C after integration through PR #10 at `942e5cd` and authorized Phase D. The [CI record](CI.md) lists the verified core, extended and post-merge runs.

## Phase D status

Phase D was accepted and integrated through [PR #11](https://github.com/alexbonavila/ExpedFlow/pull/11) at `6d8eef9c00f683f2e48e17ff80a18e6019702c11`. The [post-merge workflow](https://github.com/alexbonavila/ExpedFlow/actions/runs/45997572529) passed. The owner accepted Phase D and authorized Phase E from that protected baseline.

## Phase E authorization

The implementation branch was `feat/authorization-roles-e`. Phase E delivers the fixed permission catalog, protected system roles, authorized role and membership management, and reusable domain policies. The [authorization matrix](SECURITY.md#phase-e-authorization-matrix) records the scope. The owner accepted E and E.1 after protected integration through PR #12 at `b16f3329813e884c7b2c4ec1a222cfc9c05d8620`.

## Phase E.1 CI scalability

Phase E.1 continued on `feat/authorization-roles-e` and PR #12. It introduces isolated distributed mutation testing, global evidence reconciliation, locked dependency-download caches and same-run asset reuse. ExpedFlow CI retains its required `quality-gate` check. See CI.md for the baseline, workflow filename transition and verification procedure. The accepted four- and eight-runner checks reproduced the sequential results. Post-merge CI passed, and the owner authorized Phase F. Eight workers are the Phase F default.

## Phase F clients and cases

Phase F implements client and case routes, read-only lookups, annual numbering, transactional parent lifecycle and a shared status-order foundation on `feat/clients-expedients-f`. The API and architecture documents specify the contracts for later parallel G/H/I development. PR #13 integrated F. The workflow retains its original filename.

## Phase G tasks, assignments, comments and checklists

Phase G starts from accepted Phase F integration `6dae36bf2b374f4c1b125b1fe1537eecfc428a9b` via PR #13. G01–G08 land on `feat/tasks-g` with task CRUD, shared status order, task assignments, comment trash, checklists, independent task lifecycle and the actor's task calendar. The Phase G API fixture supports the isolated review. Phase H owns shared catalog and template copy, Phase I owns storage and incidents, Phase J owns auditing and K consolidates the API. PR #14 integrated G after H. Run combined parent-lock, status, template, lifecycle and storage regressions with the required gates before integration.

## Phase H catalogs and personal Kanban

The owner accepted Phase F through PR #13 at `6dae36bf2b374f4c1b125b1fe1537eecfc428a9b`. H is developed on `feat/catalogs-h` from that commit. The candidate implements H01–H08 and requires hosted validation and owner acceptance before protected integration.

G09 integrates H from protected main at `fdc75e2e251f736e5054382f4eddb9b8cc6298ab` into `feat/tasks-g` for PR #14. It combines the G and H route includes and uses H's explicit translation-group contract for task and catalog errors. H extends `ExpedientRequest` and `ExpedientWriter` for opt-in copying, updates F's status POST test and case creation fixture, and reuses the F contention helper from `CaseHttp`. I can retain the HTTP creation boundary for post-commit provisioning.

G09 verifies G task writes against status deletion, case lifecycle, copied task positions and checklists. When integrating I, verify storage failures and retries preserve the same case, number and already committed database copy. J defines audit and retention rules for actual catalog, template, tag, association, copy and global move changes. K consolidates API contracts and case tag filtering. O consumes the full private board order.


### G11 incremental mutation acceptance

PR #14 introduced incremental mutation validation with verified historical evidence. The scheduled and release workflows continue to measure the complete inventory in full mode. Hosted acceptance includes observing the automatic incremental run on the published candidate and measuring representative PR latency against the 15-minute operational target.

## Phase I integration handoff

The Phase I route include and case controller hook are the shared application integration points. After the sibling work is integrated, the authenticated API group must include each phase's routes once. In the case create action, run H's validated database template copy inside the existing writer called by BusinessWrite, reserve the private I storage target before that transaction commits, then provision Samba after BusinessWrite returns. Storage retry addresses the same case and does not call the writer. Phase G task mutations continue to use the active-parent and authorization locks from F.

PR #16 integrated storage and the combined copy, failure and retry regression. J implemented auditing and K consolidated the API. Incident retention remains undecided.

## Phase J audit and traceability

Phase J starts from protected main `265da153ef545ae0407c6cc8cdb484e3ba692fa2` on `feat/audit-j`. Its eight checkpoints cover the recorder, identity, case lifecycle, task lifecycle, catalogs, storage, retention and read-only API. PR #17 integrated J. See Phase Q for combined performance and passive security evidence.

## Phase K API consolidation

Phase K uses `feat/api-k` from protected main `8226928aef720d17be869f7f51712a3a80e25ae0`. The API integrated in PR #18 covers 107 explicit operations and preserves the existing access, database and storage model. The backend contract, local evidence and hosted acceptance are recorded with the Phase K candidate. L began from that merge. [API consumer guide](API.md) · [Contract coverage](API_V1_COVERAGE.md)

## Phase L frontend foundation

Phase L uses `feat/frontend-l` from protected main `45ec87c79db76df0c09729f77591a9d3c019d8d5`. The candidate covers L01–L08 with an accessible AdminLTE SPA shell, typed identity transport, real session authentication, password recovery, locale preferences, shared UI controls and browser verification. PR #19 integrated L. [Frontend architecture](ARCHITECTURE.md#phase-l-frontend-foundation) · [Testing](TESTING.md#phase-l-browser-verification)

## Phase L.1 CI impact

Phase L.1 starts from the owner-accepted Phase L merge `10b66449170dd7db1300ab5788221252b33d5028` on `feat/ci-impact-l1`. It classifies actual tree changes, allows compatible mutation history across audited browser-only edits, and verifies static PHP evidence from protected main. Existing dynamic, security and browser checks remain fresh. Hosted warm validation follows the protected-main evidence seed and an eligible frontend-only candidate. [CI policy and benchmark](CI.md#phase-l1-input-audit)

## Phase M administration frontend

Phase M uses `feat/administration-m` from the protected L.1 merge `140a807d67c6aefdea8bdc976e4f77155094776c`. M01 establishes the baseline and contract map. M02 extends the shared client and routes. M03–M07 deliver users, role and permission management, role assignments, shared statuses, type-scoped templates and checklist blueprints, and read-only audit. M08 exercises these surfaces with guarded browser accounts and accessibility checks. M09 consolidates local verification and publishes the candidate. PR #21 integrated M with the M10 decisions below. [Administration boundary](ARCHITECTURE.md#phase-m-administration-boundary) · [Starting evidence](CI.md#phase-m-starting-evidence) · [Browser verification](TESTING.md#phase-m-administration-verification)

### M10 owner decisions

DRY Vue components, composables and centralized reusable styling are required in the remaining frontend phases. Phase N adopts the shared M10 conventions during integration and retains the M02 service interfaces. M10 suspended mutation until Q restored it. Core CI and the existing event policy for performance and dynamic security stay active. [Frontend architecture](ARCHITECTURE.md#m10-shared-frontend-architecture) · [Active CI policy](CI.md#active-mutation-policy)

## Phase N clients and cases frontend

Phase N continues on `feat/clients-expedients-n` from accepted protected `main` at `cfa26a461fa2c4d997da7641cb98911d3ab1eafb`. N01 and N02 establish the capability map and typed API integration. N03–N07 deliver catalogs, active lists and details, creation and editing, separate tag membership, trash, storage operations, incidents and basic CSV export. N08 (`4889b5e`) integrates the screens with the accepted Phase M application and shared controls. N09 (`d458a54`) adds real browser scenarios and the guarded synthetic storage fixture. N10 consolidates verification and publishes one candidate for owner review. PR #22 integrated N.

Personal case Kanban preferences, shared task boards and task-instance editing shipped in Phase O. Phase P covers the assigned calendar and comprehensive table and export refinements. Phase Q restores mutation execution and verifies the combined system. [Case architecture](ARCHITECTURE.md#phase-n-integration) · [Phase N verification](TESTING.md#phase-n-case-verification)

## Phase O personal and shared boards

The Phase O branch is `feat/kanban-tasks-o`. O01 records the permissions and ordering model. O02 adds the exact SortableJS pins and shared board infrastructure. O03 adds the personal case board. O04 adds the shared task board and task forms. O05 adds assignment and task trash. O06 adds comments and independent comment trash. O07 adds ordered task checklists. O08 exercises two authenticated sessions and accessibility in real browsers. O09 consolidates verification, and O10 publishes the candidate for review.

PR #23 integrated O. Phase P uses the `task-detail` named route for assigned calendar events. [Board and task architecture](ARCHITECTURE.md#phase-o-board-and-task-boundaries) · [Phase O verification](TESTING.md#phase-o-verification)

## Phase P calendar, tables and CSV

P01–P07 established and verified the independent calendar, table, and export implementation on `feat/calendar-tables-p`. P08 merged the accepted Phase O tree and registered the protected calendar and task-detail navigation. P09 verified the production calendar with two authenticated accounts and all three supported browser engines. P10 records the combined verification and publishes the candidate for owner review. PR #24 integrated P.

Phase Q takes the accepted combined application through its performance and security verification. Q restored fresh full mutation measurement before incremental reuse. [Calendar and table architecture](ARCHITECTURE.md#phase-p-calendar-and-table-design) · [Combined verification](TESTING.md#phase-p-production-and-combined-verification)

## Phase Q combined validation and hardening

Q begins on `feat/comprehensive-validation-q` from the exact accepted Phase P tree. Q01 inventories the evidence against R01–R12. Q02–Q05 audit architecture, backend contracts, browser behavior and storage recovery. Q06–Q07 cover representative performance and security. Q08 restores the distributed mutation policy, Q09 consolidates local verification, and Q10 publishes the candidate for a fresh full extended run before the incremental pull request. Each checkpoint has a separate reviewed commit. [Phase Q validation inventory](TESTING.md#phase-q-validation-inventory)

Q10 reviews the branch against the accepted baseline and records the exact-candidate extended handoff. Q11 fixes the Critical development advisory within the existing ESLint range and incorporates the owner’s 180-minute worker budget. Owner acceptance requires successful fresh hosted validation and independent CodeQL inventory review. Native CIFS, full mutation evidence and the automatic incremental PR are hosted acceptance steps. The branch and required status remain under the existing protection.

After Q.1 acceptance, Phase R covers Apache/PHP/MySQL/Samba installation and upgrades, SMTP, TLS, backups and restoration, cron and published-release workflow verification. Incident retention remains an owner decision. Phase S requires a separately approved Android scope. [Evidence ledger](TESTING.md#phase-q-validation-inventory) · [Hosted acceptance](CI.md#phase-q-exact-candidate-handoff) · [Security review](SECURITY.md#phase-q-security-review)

## Phase Q.1 maintenance ledger

13 December 2026 · `chore/maintenance-q1` · candidate pending hosted acceptance.

- Q1.01. Clean base `d87f89a99cf8b7511fdcbf28af4f1f84eddab59d` (PR #25), tree `4caa927f09ae3f4708546b4de83c1e587160f40a`. Git history, ruleset 28167262, Actions job records and nine open updates checked. Both audits and the aggregate gate failed on 13 December. No release. Preserve the 107 operations (OpenAPI SHA-256 `623238d4816da4837210c504d58ca663f7b5f6830d666479cd7ca913b5000b1e`), permissions, migrations, SPA and private CIFS boundaries.
- Q1.02. Frozen installs and locked audits reproduced 14 Composer advisories (full and production exit 1), one High and five Moderate npm entries (High gate and JSON exit 1, production exit 0). See [advisory review](SECURITY.md#q1-dependency-review).
- Q1.03. Targeted composer.lock resolution, strict validation, frozen installation, platform check and both audits passed with zero advisories. Guarded contract, identity, authorization, calendar, retention, concurrent numbering and storage subset passed 80 tests with 6,244 assertions.
- Q1.04. Targeted package-lock.json resolution and npm ci passed. Production clean, High gate passed, five Moderate entries pending owner review. Lint, formatting, typecheck, Vitest and build passed. The manifest matched the baseline before optional maintenance.
- Q1.05. Reviewed all open Dependabot diffs, release notes and checks below. Only selected versions were resolved locally. On 14 December the owner reported PRs #26–34 closed without merging and all bot branches deleted. Commit `7efe79e` centralizes maintenance and sets every routine PR limit to zero on this branch.

- Q1.06. Reviewed the exact job list, attempt binding, history trust, pinned actions and strict gate. No CI or application changes. [Independent review pending](SECURITY.md#q1-dependency-review).
- Q1.07. Reconciled setup, stack, contracts, implementation history and workflow policy. The API, schema, permission and localization files remain unchanged.
- Q1.08. [Local validation](TESTING.md#q1-local-validation) passed with documented browser and k6 reruns. At this checkpoint the OpenAPI, application, database, route, language, frontend source and CI trees matched the base. Native CIFS requires hosted evidence.
- Q1.09. Require a successful sixteen-worker full dispatch on the published candidate. Run 49155064926 was cancelled after worker 4 reached its budget. Run 49233911960 completed mutation testing but failed its [attempt-3 gate](CI.md#q1-retry-incident-and-corrected-gate) after E2E passed on retry. The corrected verifier requires a new exact-candidate full run with zero historical outcome reuse. Return control to the owner immediately after dispatch. Record the successful evidence, then fully validate the final documentation-bearing tree separately.
- Q1.10. Only after full success, open one PR to main. Verify incremental evidence and `quality-gate`, report the final runs in the PR and obtain owner approval before merging.

### Dependabot review on 13 December

| PR and proposal | Bot gate | Q.1 decision |
|---|---|---|
| #26 Activitylog 5.1.5 → 5.1.6 | [Passed](https://github.com/alexbonavila/ExpedFlow/actions/runs/47140534958) | Deferred. Documentation only, with unrelated framework and Symfony lock churn in the PR. Revisit alongside the next runtime patch. |
| #27 Permission 8.5.1 → 8.5.2 | [Passed](https://github.com/alexbonavila/ExpedFlow/actions/runs/47140573469) | Incorporated. Removes duplicate wildcard recursion without changing grants or requirements. Kept only the package patch from this proposal. |
| #28 Vite 8.3.8 → 8.4.0 | [Passed](https://github.com/alexbonavila/ExpedFlow/actions/runs/47140595256) | Deferred. Changes manifest generation, CSS handling and Rolldown 1.2 → 1.3 platform packages. Review separately with bundle comparisons. No audit dependency on this move. |
| #29 Vue Router 4.6.5 → 5.6.0 | [E2E failed](https://github.com/alexbonavila/ExpedFlow/actions/runs/47140621679) | Blocked pending owner approval of a major migration. Review loader and route matching changes before considering it. |
| #30 ESLint 10.15.0 → 10.16.0 | [Passed](https://github.com/alexbonavila/ExpedFlow/actions/runs/47140656226) | Incorporated. Includes TypeScript shadowing fixes and requires config-array 0.23.7 (was 0.23.6). Keeps the patched spawn range. |
| #31 eslint-plugin-vue 10.12.1 → 10.13.0 | [E2E failed](https://github.com/alexbonavila/ExpedFlow/actions/runs/47140683654) | Deferred. Optional rule additions. Investigate browser failure independently before adoption. Causation unconfirmed. |
| #32 AdminLTE 4.10.2 → 4.10.4 | [Passed](https://github.com/alexbonavila/ExpedFlow/actions/runs/47140708920) | Incorporated. Validation and focus fixes, compatible Bootstrap 5.3.9 peer. Keep compiled CSS only and verify keyboard behavior. |
| #33 Pest 5.3.7 → 5.4.0 | [Security failed](https://github.com/alexbonavila/ExpedFlow/actions/runs/48582143341) | Deferred. Changes test selection and empty shard handling alongside PHPUnit and parser changes. Evaluate separately against mutation evidence and discovery. |
| #34 Pest type coverage 5.1.1 → 5.1.2 | [Security failed](https://github.com/alexbonavila/ExpedFlow/actions/runs/48582226116) | Incorporated. Prevents rounding up to 100% and narrows trait exclusions. Targeted resolution kept existing PHPStan and entropy. Recheck security on combined locks. |

The table records the original review before closure. After integration verify merged versions and track deferred updates centrally.
