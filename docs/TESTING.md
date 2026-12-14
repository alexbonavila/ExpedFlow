# Testing strategy

For current checks see [Q.1 local validation](#q1-local-validation). Earlier sections record the expansion of the Phase B harness and historical results.

## Objective of B

Set up the tools, configuration, environments, reproducible commands and CI execution for applicable test categories before implementing any business functionality. Write minimal real tests for the base project and test harnesses. Add domain tests alongside their implementation. Avoid empty cases, permanent skips and artificial coverage. There is no requirement to use duplicate tools or test unimplemented functionality.

## Test matrix

| Category | Preferred tool | Initial evidence in B / later expansion |
|---|---|---|
| Unit | Pest/PHPUnit | Assert actual application or baseline behavior. Domain rules follow in C–K |
| Feature / HTTP | Laravel HTTP Testing | Base route, response and error. API flows follow in D–K |
| Integration | Pest + Laravel | Start the container and real services |
| MySQL / migrations | Laravel DB Testing | migrate/rollback/migrate, constraints and a real MySQL connection |
| Models / relationships / factories / seeders | Laravel + Pest | Verify existing base elements. Verify the full schema in C |
| Transactions / concurrency | Pest + independent MySQL processes or connections | Demonstrate isolated commit, rollback and contention. Numbering and Kanban follow in F/H |
| API / contracts | HTTP assertions + OpenAPI validator | JSON from a minimal endpoint and a verifiable schema. v1 contracts follow in K |
| Authentication / authorization | Laravel, Sanctum, Policies | Test harness and baseline guard. Sessions, tokens, CSRF and roles follow in D/E |
| Validation / middleware | Laravel HTTP Tests | Real validation error from the harness. Add each resource's rules when implemented |
| Artisan / scheduler | Laravel Console Tests | Real baseline command. Initialization and cleanup follow in D/J |
| Events / listeners / jobs / queues | Laravel fakes + integration where used | Verify harness capabilities. Test events and jobs when they are actually used |
| Mail / recovery | Mail/Notification fake | Verify simulated delivery without production SMTP. Recovery flow follows in D |
| Filesystem | Storage::fake + integration | Write to and read from a test disk. Real Samba follows in I |
| Real Samba | Disposable SMB share on a compatible runner | Prepare the service and fixtures and smoke test an isolated mount and copy without real data |
| Localization | Laravel/Pest | Verify that es/ca/en exist, keys match and fallback works. Test each phase's messages |
| Architecture | Pest Architecture | Apply a real rule, such as forbidding debug calls in first-party code or controlling dependencies |
| Regression | Pest/Vitest/Playwright | Add cases with each fix |
| Snapshots | Pest or a frontend tool | Cover only justified deterministic outputs and review changes explicitly |
| Coverage / types | Pest + coverage driver and type coverage | Reproducible reports and a threshold calibrated against first-party code |
| Mutation | Pest Mutation | Run against testable first-party logic. Framework mutations are outside the requirement |
| Frontend unit / component / integration | Vitest + Vue Test Utils | Minimal harness component, interaction and a real failure case |
| E2E | Playwright Test | Test real navigation and observable outcomes in a browser against the server and built assets. Expand by phase |
| Browser compatibility | Playwright Chromium, Firefox, WebKit | Smoke tests on all three engines and a feature matrix |
| Accessibility | axe-core + Playwright | Scan a real harness page and exercise keyboard, manual and automated UI flows |
| Performance | k6 | Smoke test with a measurable budget and without saturating infrastructure. Realistic data load follows in Q |
| Dynamic security | OWASP ZAP baseline / negative HTTP tests | Scan an authorized temporary environment. Authentication, CSRF and IDOR follow in functional phases |

Numbering and concurrency tests require real MySQL. Verify SMB storage in a real isolated environment. Fakes are useful at boundaries, but these integration checks require the named services. SQLite is optional for engine-independent cases. Include MySQL in integration coverage. Use simulated mail and synthetic files.

## Proposed organization

```text
tests/
  Unit/
  Feature/              # Authentication, Authorization, Api, Console, Validation, Localization
  Integration/          # Database, Migrations, Models, Factories, Seeders, Concurrency, Storage
  Architecture/
  Contract/
  Regression/
  Fixtures/
  Support/
  Pest.php
  TestCase.php
frontend-tests/        # Unit, Components, Integration
e2e/                   # specs, fixtures, support
performance/
security/
```

Create directories and suites when they serve a real purpose. Configure discovery for every suite, including non-default ones, and confirm CI includes them all. Share the Composer and npm scripts between local development and CI. Configure `.env.testing` with a disposable database, guards against production and no real secrets. Isolate the database or schema per parallel worker. Explicit concurrency tests use independent connections to the same test database. Avoid enclosing those tests in a transaction whose changes the other connections cannot see.

## Mandatory cases by domain

- C covers migrations from scratch and rollback, indexes, constraints, relationships, idempotent seeding, factories, language, uniqueness, date-only values and rejection of time without a date. Test model soft deletion and restoration where in scope.
- D/E covers web login, mobile token, logout and revocation, recovery, blocked public registration, rate limits, CSRF, 401/403, privilege escalation and idempotent administrator initialization. Ordinary users can restore records and must be denied hard deletion even through direct API requests. Verify that roles, permissions and policies agree.
- F covers unique clients and references, optional represented clients, nine-digit codes with leading zeroes, 001/999/1000, year rollover and time zone, unique immutable type codes, simultaneous creation without duplicates and preservation of assigned numbers after deletion.
- G covers multiple assignees without duplicates, nullable date with optional time, editing other users' comments with the actor audited, date-free checklists, and case restoration that keeps separately deleted tasks deleted.
- H covers the shared catalog, explicit status selection, prevention of deleting in-use statuses including references from soft-deleted records, independent template copies with checklists and descriptions, unique tags and color, private hiding with the full list still available, new cases at the bottom, moved cases at the bottom for other users, personal ordering, shared task ordering and concurrency.
- I covers correct recursive copies, missing mounts, missing source folders, collisions, partial failures, permissions, idempotent retries without duplication, valid uploads, and rejection of traversal, oversize files and symlinks. Verify that Samba files cannot be deleted or listed, incidents persist and responses reflect the real outcome. Verify that the local directory under an unmounted share stays free of accidental writes.
- J covers actor, date, differences, relationship and comment changes, secret redaction, one-year audit deletion and retention at time boundaries, and the scheduler. Verify useful incidents separately from auditing.
- K covers endpoints and permissions, JSON including errors, unpaginated responses, synchronized OpenAPI, allowed filters and sorting, and exclusion of sensitive fields.
- L–P covers E2E login, simulated recovery, administrator and user flows, clients, cases, templates, two-user Kanban, trash and restoration, multiple tasks, comments and checklists, all-day and timed calendar events, CSV, languages and incidents. Keep Samba browsing out of the UI.
- Q/R covers clean installation and upgrades, browsers, keyboard use, accessibility, load, security, an Apache smoke test and reference production configuration with reproducible documentation.

## Coverage and gates

Propose initial targets for validation in B of at least 90% first-party PHP line coverage, 100% measurable PHP type coverage, at least 80% mutation score, execution of 100% of defined critical scenarios, zero failures or analysis errors and zero unresolved High or Critical vulnerabilities. Track critical scenario execution separately from line coverage. Define denominators, included paths, the driver, reports and cases without measurable code. Keep complex first-party code in scope so metrics reflect the codebase. Pair mutation and type coverage metrics with meaningful assertions. The numerical thresholds are proposals. Record the final values and reasons in B and require working, nonempty gates before C.

## Evidence

Keep JUnit, coverage and analysis reports, E2E traces and screenshots with synthetic data only, k6 and ZAP results, and redacted logs. Record commands, versions, commit and outcomes. Report only tests that were actually run.

## Phase B inventory and traceability

The cloud checkout matched `origin/main` at `22528be` before branching. The inventory ran on Debian 13 with PHP 8.4.28 (PDO MySQL, mbstring, DOM/XML and cURL), Composer 2.8.8, Laravel 13.44.1, Node 24.22.3, npm 11.19.1, MySQL 8.4.13, Pest 5.3.7 and Pint 1.32.3. Node 24 LTS is selected for local and CI use. The checked registry metadata supports Node 24 for Vite 8, Vitest 5, the Vue Vite plugin, ESLint 10 and Playwright. macOS developers can use Herd's PHP CLI with the same extensions and the pinned Node version. Linux CI also needs browser system libraries and a privileged isolated runner for the disposable CIFS mount.

Laravel Boost 2.10.4 discovered all four checked-in skills and answered MCP initialization and tool discovery over standard input. The Codex CLI reported no registered MCP servers in this session. Boost documentation search returned a proxy 403, so version-sensitive implementation uses the installed framework and package sources. The cloud test schema `expedflow_test` runs in its own MySQL container. Its `expedtest` account can connect to that schema and has no privileges on the development schema.

The inherited Phase A suite ran two tests and Pint passed. GitHub and Laravel remained reachable through native Git and the local runtime respectively. Vite's baseline build failed because the cloud proxy denied Bunny Fonts. Baseline Xdebug 3.4.5 line coverage reported 2 of 6 executable lines (33.3%) across the three files in the inherited `app/` scope. That result includes the scaffold suite. B02 measures the candidate on its declared first-party scope. The proposed minima are 90% lines, 100% types and 80% mutation score. Any shortfall remains visible until the underlying code is covered or the owner approves a revised criterion.

| Category | Selected tool and planned entry point | Job and frequency | Evidence and criterion |
| --- | --- | --- | --- |
| PHP formatting and static analysis | Pint `composer lint`, Larastan `composer analyse` | backend-quality, PR/main/nightly | Check-only exit status, no errors |
| PHP behavior, architecture and coverage | Pest, PHPUnit and Xdebug, `composer test`, `composer test:coverage`, `composer test:types` | backend-tests, PR/main/nightly | JUnit, Clover and type output, selected thresholds and all suites run |
| Database | Pest and MySQL 8.4, `composer test:database` | database-tests, PR/main/nightly | Authenticated test-only database and passing integration suite |
| API contract | OpenAPI schema validation and actual HTTP response validation, `composer test:contract` | api-contract, PR/main/nightly | Valid document and conforming responses |
| Mutation | Pest's included Mutation plugin, `composer test:mutation` | mutation, nightly/release/manual | Mutant counts and at least 80% killed |
| Frontend quality | ESLint, Prettier and vue-tsc, `npm run lint`, `npm run format:check`, `npm run typecheck` | frontend-quality, PR/main/nightly | No formatting, lint or type errors |
| Frontend behavior and build | Vitest, Vue Test Utils and Vite, `npm test`, `npm run build` | frontend-tests and build, PR/main/nightly | Passing component tests and built assets |
| Browser and accessibility | Playwright and axe, `npm run test:e2e`, `npm run test:a11y` | e2e and accessibility, PR/main/nightly | Chromium, Firefox and WebKit outcomes, axe findings and keyboard interaction |
| Supply chain | Composer/npm audits, Gitleaks, CodeQL and Dependabot | security, PR/main/nightly | No unresolved high or critical issues, synthetic secret detection |
| Storage | Isolated Samba server and Linux CIFS mount | storage-integration, PR/main/nightly | Fixture I/O and safe failure without local writes |
| Performance and dynamic security | k6 smoke and OWASP ZAP baseline | performance and dynamic-security, nightly/release/manual | Measured budgets and triaged findings |
| Merge gate | GitHub Actions aggregate | quality-gate, PR/main/nightly/release/manual | Required jobs succeed and deliberate failures block integration |

Pest already brings architecture and mutation support. Add the matching type-coverage plugin and Larastan for independent compile-time checks. Use Xdebug as the sole coverage driver. Snapshots are deferred until a stable output needs them. Prefer one frontend runner and one browser runner. GitHub Actions execution, rulesets and the deliberate failure matrix require separate evidence in B05–B07.

### Local PHP and MySQL workflow

Use a dedicated, disposable MySQL 8.4 instance. Create the `expedflow_test` schema and an `expedtest` account with schema-only privileges. With MySQL's default `partial_revokes=OFF`, escape the underscore in the schema privilege grant (`expedflow\_test`); an unescaped underscore is a wildcard. Keep the account password in the ignored `.env.testing`, copied from `.env.testing.example`. Generate a testing application key with `APP_ENV=testing php artisan key:generate --no-interaction`. Use the instance's TCP port and the loopback host. Do not use Laravel's parallel test flag with this single schema.

From the checkout, run `APP_ENV=testing php tests/Support/check-database.php` to verify the effective Laravel connection and authenticated MySQL grants. The integration suite repeats that check before each migration reset. The guard rejects a connection URL, read/write overrides and sockets. Shell variables have precedence, so unset conflicting values when using the testing file. On a failed guard, check the selected environment, account, grant scope and port before retrying.

Run `composer test` for all suites, `composer test:database` for the MySQL suite and `composer test:contract` for the OpenAPI fixture and its actual Laravel response. `composer lint` checks formatting and `composer analyse` runs Larastan at level 8. With Xdebug loaded, use `XDEBUG_MODE=coverage composer test:coverage` and `XDEBUG_MODE=coverage composer test:mutation`. Use `composer test:types` for declaration coverage. Reports go to ignored `coverage/` and `test-results/`. Type coverage reports the directory entries in PHPUnit's source configuration. Larastan and line coverage also check the two explicitly listed bootstrap files.

The B02 cloud run passed all 27 tests with 94 assertions, including a real InnoDB lock timeout and a JSON contract check. The first measured line result was 657 of 657 executable lines across 26 files. Pest type coverage reported 100% across 24 scanned files, and Pint and Larastan passed. These measurements cover the scaffold and harness. Business authorization, resource contracts and domain concurrency remain scheduled for their implementation phases.

### Mutation scope and acceptance

M10 temporarily suspended mutation. Q restored full measurement and incremental reuse. [Active CI policy](CI.md#active-mutation-policy)

`composer test:mutation` applies the 80% gate to all of `app/`, all of `routes/` and executable application bootstrap in `bootstrap/app.php`. New application classes and routes enter this scope automatically. The command uses the default mutators and reports uncovered mutations. The user model and console route remain in scope alongside custom application behavior.

The excluded paths are declarative `config/` settings, `lang/` dictionaries, the scaffold migrations, factories and seeder under `database/`, and the provider registration list in `bootstrap/providers.php`. The project-specific public storage URL computation now lives under `app/` and is mutated. Keep new executable application behavior under the measured paths or extend the scope when adding a new application entry point. The test runner and fixtures under `scripts/testing/` and `tests/` serve as verification tooling. The existing full-suite, line, type, MySQL integration, concurrency and OpenAPI checks retain their original scope and thresholds.

| Run | Total | Detected | Survived | Uncovered | Score | Gate |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Original whole-source baseline | 647 | 75 | 567 | 5 | 11.59% | Failed |
| Behavioral scope with regression tests | 35 | 30 | 0 | 5 | 85.71% | Passed |

The five uncovered mutants alter PHP attribute declarations on the scaffold user model. They remain in the denominator. The browser harness tests now reject a request outside testing even if the route was previously registered. The model tests exercise the verification timestamp and withheld authentication fields. Storage URL tests cover custom, missing and non-string values.

### Frontend and browser workflow

Use the Node version in `.node-version`, install with `npm ci`, then run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build`. Vue 3 and its Vite plugin compile the fixture. TypeScript and vue-tsc verify types, ESLint and Prettier verify source quality, and Vitest with Vue Test Utils and jsdom exercises observable form behavior. Instrument Sans comes from the locked Fontsource package, so the build can bundle the same font without an external build-time download.

Install Playwright's Chromium, Firefox and WebKit with `npx playwright install chromium firefox webkit`. On Linux CI add `--with-deps` for browser libraries. Start with compiled assets and the test MySQL configuration above. `npm run test:e2e` and `npm run test:a11y` start their own guarded Laravel process on port 8001 and exercise all three browser projects unless a project is explicitly selected. Axe runs against a visible validation error, and the interaction spec exercises keyboard navigation and submission. Keep port 8001 free. Test failures retain screenshots and traces in `test-results/playwright/`. Playwright also writes an HTML report.

The cloud ran the component test, Vite build, lint, formatting and type checks. Chromium 156 from the system installation passed the browser and axe specifications using `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium`. Requests to the browser harness under `APP_ENV=production` returned HTTP 404. A temporary incorrect confirmation string produced a Vitest assertion failure and was restored. The cloud proxy denied Playwright's browser downloads. Playwright-managed Firefox and WebKit still require an execution environment with access to the browser distribution.

### Performance and SMB smoke checks

With built assets and the testing database available, run `bash scripts/testing/performance.sh`. This Linux Docker check sends three virtual users to the ephemeral Laravel welcome page for five seconds. The baseline observed 56 requests, no errors and a p95 of 266.48 ms. The gate uses a p95 below 500 ms, fewer than 1% HTTP errors and at least 99% successful status and content assertions. A concurrent workload run exceeded p95 at 1.33 s and correctly failed. The subsequent run observed 60 requests, no errors, 120 passing assertions and a p95 of 299.11 ms. Run it on a dedicated runner without simultaneous mutation or image builds. Reports go to `test-results/performance/`.

Use `bash scripts/testing/storage.sh` on an isolated Linux runner with Docker, passwordless sudo, `cifs-utils` and kernel CIFS support. The GitHub-hosted job installs the helper and loads the kernel module. Samba runs in a disposable container with an SMB3 listener bound to loopback. The runner mounts the test share using generated writer and reader accounts, verifies I/O and permissions, stops Samba, then checks that an unavailable share leaves the underlying directory empty. For the guard alone, run `bash scripts/testing/storage.sh --check-unmounted`. macOS developers need an isolated Linux VM or a hosted runner for a real CIFS mount.

The first two hosted attempts used a container-side mount. The managed cloud rejected the container mount capability, and the hosted CIFS smoke returned exit 2. The revised implementation performs the mount on the isolated Linux runner and preserves stage diagnostics. Its loopback Samba server and missing-mount guard were exercised locally. The revised full mount check passed in [GitHub Actions run 45819539665](https://github.com/alexbonavila/ExpedFlow/actions/runs/45819539665).

### Merged baseline verification

The test, coverage and declaration gates passed on `main` at `f33b90f` in [run 45832019557](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832019557). The actual manual workflow at the same commit passed mutation, k6 and ZAP alongside the core tests. The authored local mutation baseline above measured 85.71% against the configured 80% minimum. [Manual extended run 45832795169](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832795169)

## Phase C database verification

Run the existing guarded `composer test:database` suite on a dedicated MySQL 8.4 instance with named time zone data. The suite exercises the entire InnoDB schema from empty, rollback and rerun, and a Phase B upgrade and rollback with existing synthetic users and sessions. Schema-only tests use the same database guard before Laravel refreshes the schema or begins a test transaction. The migration lifecycle and row-lock tests use independent transactions or connections where needed.

- Direct database tests cover mandatory and optional references, restrictive catalogs, dependent deletion, unique names and pivots, code format and range, civil dates and times, task order, boolean values and preference consistency.
- Eloquent tests cover relationships, casts, guarded writes, translations, status seeding after catalog edits or deletions, synthetic factories and retained audit and incident references. The tests exercise persistence and leave business authorization, workflow coordination and audit recording to their assigned phases.
- Two connections verify that an existing annual row can be locked for update. A competing write and a competing first insert each return MySQL lock-wait error 1205. The observer sees only committed data and a duplicate insert after the commit cannot reset the counter. Production allocation and retry behavior remain in Phase F.

| Local Phase C check | Result |
|---|---|
| Full Pest suite on MySQL 8.4.13 | 68 tests and 457 assertions passed, including 37 database tests. |
| Line and type coverage | 99.0% lines and 100% measurable types passed the existing gates. |
| Mutation | 42 of 51 detected, 82.35%. Nine declarative mutations were uncovered. The existing 80% gate and scope were used. |
| Composer validation, platform requirements, Pint and Larastan | Passed. |
| Frontend lint, formatting, type checking, Vitest and Vite build | Passed. |
| Playwright Chromium E2E and axe | One test passed in each run. The Firefox distribution returned HTTP 403 locally. Firefox and WebKit are pending hosted coverage. |
| Existing k6 and passive ZAP checks | k6 p95 was 295.92 ms with 54 requests, 108 passing checks and zero HTTP failures. ZAP passed its report and risk gates. |
| Dependency and secret checks | npm audit passed the High threshold and reported five moderate findings. Gitleaks detected no leaks. The Packagist advisory endpoint returned HTTP 403 for the Composer audit and the result requires hosted verification. |
| Samba harness | The missing-mount guard passed. The full smoke needs the isolated Linux runner with sudo and CIFS helpers. |

The Phase C candidate used automatic pull-request checks and the historical Phase B extended dispatch. See CI.md for the run IDs and current ExpedFlow CI commands.

## Phase D identity verification

Activate the Codex toolchain in each Bash shell before running PHP or project tests. The existing MySQL guard runs before schema resets in the new integration and HTTP suites. HTTP fixtures carry genuine encrypted cookies and CSRF tokens. They use the database session driver and simulate a production application environment for native CSRF enforcement on HTTPS. The contention tests use an independent Laravel process and signal when it reaches a locking query. The parent holds the real MySQL transaction until that signal and releases it without a timed sleep. Do not run the database suites in parallel against one test schema.

| Requirement | Verification |
|---|---|
| Upgrade, rollback and safe defaults | `PhaseDUpgradeTest` upgrades the accepted Phase C schema, preserves the original user row and task assignment, rolls back and migrates again. |
| Explicit administrator | `AdministratorBootstrapTest` covers input policy, ordinary-account collision, reserved role conflicts, a repeatable initializer and rollback on persistence failure. `ConcurrentIdentityTest` exercises a competing initializer. |
| SPA and CSRF | `SessionIdentityTest` exercises the native XSRF cookie, rejection of missing and wrong tokens, real database sessions, cookie attributes, session rotation, logout, old password compatibility, HTTPS and named rate limits. |
| Mobile bearer | `PersonalTokenTest` verifies expiring hash-only storage, real bearer requests, isolated current-token logout, malformed tokens and separation from SPA authentication. |
| Recovery | `PasswordRecoveryTest` covers generic responses, async dispatch, authorized SMTP and URL configuration, fake mail, fragments, broker expiry, single use, invalid input and invalidation of sessions/tokens. `ConcurrentIdentityTest` exercises a competing reset. |
| Account management | `UserManagementTest` verifies unauthenticated and ordinary-user denial on each action, reserved-role precedence, safe resources, field limits, normalized duplicate emails, explicit actions, self-deactivation and stale sessions after re-enable. `ConcurrentIdentityTest` races two administrator disables and a token issue against disablement. |
| Localization and contract | `IdentityLocalizationTest` covers locale storage, the authenticated message language, translation key parity and the recipient's email language. `IdentityContractTest` validates actual v1 responses against the Phase D OpenAPI document and checks debug-safe errors. |

Run `composer test`, `composer test:database`, `composer test:contract`, `XDEBUG_MODE=coverage composer test:coverage`, `composer test:types` and `XDEBUG_MODE=coverage composer test:mutation` from the activated checkout. Use the existing CI workflow for the complete gates. HTTP fixtures use synthetic credentials and fake mail. SMTP delivery and the functional recovery screen belong to later phases.

The first Phase D candidate passed 116 Pest tests, including 42 integration and five contract tests. It measured 99.3% line coverage and 100% measurable type coverage. Its full mutation score was 75.33%. The follow-up consolidates shared validation and adds regression assertions for the surviving security boundaries. The PR records the final candidate measurements. [Phase D PR](https://github.com/alexbonavila/ExpedFlow/pull/11)

## Phase E requirement-to-test matrix

| Block | Verified behavior and suite |
|---|---|
| E01 authorization contract | `PermissionKeyTest` checks the protected key set. `AuthorizationContractTest` validates the API's full catalog and stable order against OpenAPI. |
| E02 installation and upgrades | `AuthorizationCatalogTest` and `AdministratorBootstrapTest` cover both setup orders, existing active and disabled accounts, custom roles and direct grants, preserved credentials and relations, one-time membership backfill, role name collisions, repeat seeding and rollback on refusal. `UserManagementTest` verifies the ordinary role on account creation. |
| E03 role and permission administration | `RoleManagementTest` exercises the real HTTP CRUD and grant endpoints, all three metadata locales, name collisions and protected names, disabled assignments, no credentials or pivots in the response and invalid, duplicate, wildcard, cross-guard or restricted grants. |
| E04 role assignment and effective permissions | `UserAuthorizationTest` covers atomic replacement, real CSRF, existing sessions and bearer tokens, retained model freshness, grant union and dormancy, disabled accounts, prevention of self-demotion and non-admin escalation. |
| E05 Laravel authorization boundaries | `UserManagementTest`, `DomainAuthorizationTest` and `AuthorizationContractTest` exercise 401 for guest, disabled and malformed credentials, 403 for ordinary, restricted custom and ungranted admin, 404, 409, 419 and 422, localized safe error bodies and scoped domain decisions. Phase D credential limit tests retain 429 coverage. |
| E06 transactional consistency | `ConcurrentIdentityTest` uses independent MySQL connections in separate PHP processes for competing demotions, disable/demotion, membership/deletion, grant replacements, password replacement after loss of authority or credential generation, initializer/seed contention and permission cache commit/rollback. |
| E07 deletion and restoration | `DeletionAuthorizationTest` exercises real persisted cases, tasks, comments and catalog references. It verifies authorized soft deletion, scoped trash, cascade eligibility and admin-plus-permission force-deletion decisions. The Phase D account surface still rejects user deletion. |
| E08 API contract and regression | `AuthorizationContractTest` validates actual `/api/v1` authorization request and response contracts, including protected JSON success and errors. The identity OpenAPI contract and full Phase B quality gates continue to run without exceptions. |

Use `APP_ENV=testing php tests/Support/check-database.php` before database test suites. The contention tests coordinate through a MySQL query barrier using synthetic users, data and credentials. No test calls production storage or SMTP. Domain tests exercise Gates and Policies directly. Service writes, cascade effects, list scoping and future endpoint contracts are prerequisites for their respective later phases.

## Phase E.1 local verification

Activate the existing Codex runtime in each Bash shell. Use focused local checks and hand full mutation verification to the isolated hosted matrix. A targeted diagnosis can run the following commands from the activated checkout.

```bash
source /workspace/.expedflow-runtime/activate.sh
APP_ENV=testing php tests/Support/check-database.php
XDEBUG_MODE=coverage php -d memory_limit=512M vendor/bin/pest --mutate --path=app/Support/EffectivePermissions.php --no-cache
```

Use `python3 -B -m unittest discover -s scripts/testing -p test_mutation.py` to verify the planner, global score and gate failures. The tests cover invalid and incomplete inventories, missing shards, duplicates, stale configuration, failed processes, infrastructure failures, timeouts and below-threshold scores. Hosted jobs use the unchanged 90% line, 100% measurable type and 80% mutation minima and the complete existing test suites. The sequential Composer command remains available for an explicitly needed reference investigation.

Initiate the candidate's hosted checks and record exact URLs and SHA. Let long-running jobs finish independently and use specific failure evidence or owner follow-up to resume investigation. See CI.md for artifact interpretation and the workflow filename transition.

## Phase F requirement-to-test matrix

| Requirements | Evidence |
|---|---|
| R02 and F04 authorization | `ExpedientApiTest` exercises global scope, separate permissions, disabled and revoked credentials, JSON denial before ID disclosure and genuine SPA CSRF. `ExpedientContentionTest` checks an admitted writer after concurrent grant, token and database-session revocation. |
| R03 and F02 clients | `ClientCatalogTest` covers Unicode boundaries, length, duplicates, self-update, both reference roles and deleted case references. `ExpedientContentionTest` covers concurrent duplicate inserts and the MySQL reference backstop. |
| R04 and F03 annual numbering | `ExpedientApiTest` covers leading zeros, two types, Madrid midnight rollover, immutable fields, reclassification, invalid references and rollback. `ExpedientContentionTest` blocks a second connection on the same first-year and final-slot annual row. `ExpedientLifecycleTest` verifies non-reuse after physical deletion. |
| R06, R07 and F05 order | `ClientCatalogTest` covers localized status fallback and type ordering. `ExpedientApiTest` verifies destination append, no-op edits, version changes and preserved hidden flags and task state. `ExpedientContentionTest` verifies concurrent moves allocate distinct positions. H owns personal placement and reorder interactions. |
| R09 and F06 lifecycle | `ExpedientLifecycleTest` covers active/trash scope, repeated cycles, independent deletions, restored positions and collisions, rollback, retained relations, and admin-only FK cascades with preserved history. `ExpedientContentionTest` covers an independent child writer blocked on the parent. G must apply that contract to real task routes. |
| R10 and R11 boundaries | `ExpedientLifecycleTest` verifies retained storage contents, incident snapshots and audit rows in the case lifecycle. I owns real provisioning and failure recovery. J owns audit event recording and cleanup. |
| R12 and F08 contracts and CI | `PhaseFContractTest` validates live responses against the new OpenAPI fixture and retains earlier suites. `ExpedientApiTest` checks complete lists and bounded relation queries. Existing mutation planner and aggregate tests verify both worker options and the required gate. |

Use the guarded MySQL connection before destructive tests. Full mutation verification runs in the hosted matrix. Phase F tests use synthetic data and independent database processes with query barriers for contention.

## Phase G requirement-to-test matrix

| Requirement | Evidence |
| --- | --- |
| R02 identity and permissions | `TaskApiTest`, `TaskAssigneeTest`, `TaskCommentTest`, `TaskChecklistTest`, `TaskLifecycleTest` and `PhaseGContractTest` cover policy scope, custom grants, disabled and roleless users, bearer authentication, real session CSRF and localized errors. `TaskContentionTest` covers grant and credential revocation after request admission. |
| R05, R06 and R07 tasks and shared order | `TaskApiTest` covers allowlisted writes, explicit status, strict civil values, date/time combination, shared ordering, rank overflow and rollback. `TaskContentionTest` covers competing moves and appends. |
| R05 assignments, comments and checklist | The corresponding feature suites cover assignment replacement, disabled users and rollback, peer comment edits with original author, comment trash, and checklist ordering and completion. `TaskContentionTest` checks replacement, disable and stale checklist membership in separate MySQL processes. |
| R08 scope and calendar | `TaskCalendarTest` covers private calendar scope, shared assignments, date filters, missing dates, null time versus midnight, personal board preferences, and deleted cases or tasks. |
| R09 lifecycle | `TaskLifecycleTest` covers repeated case cycles with actual task API writes, position reuse, preserved descendants, independent trash and FK cascades. `TaskContentionTest` covers active parent checks for all task-writing paths and a task creation that commits before deletion. |
| R11 audit handoff and R12 API | `TaskCommentTest` verifies actor and author behavior. `PhaseGContractTest` validates live request and response shapes against the OpenAPI fixture. Centralized event recording and retention stay with J. |

Guard the dedicated MySQL schema before Pest. The full local coverage run executes Feature, Integration, Contract, Architecture and Unit in one pass. The browser, accessibility, Samba, mutation, security and load gates run in hosted CI.

The Phase G local regression passed 239 tests and 2,874 assertions with 98.7% line coverage and 100% measurable type coverage. The guarded run used `APP_ENV=testing php tests/Support/check-database.php`, then `XDEBUG_MODE=coverage php -d memory_limit=512M vendor/bin/pest --coverage --min=90 --coverage-clover=coverage/clover.xml --log-junit=test-results/phpunit.xml`. Composer strict validation, Pint, Larastan level 8, `composer test:types` and all 14 mutation-tooling unit tests passed. The full run included the database and contract suites.

## Phase H requirement-to-test matrix

| Requirements | Evidence |
|---|---|
| R02 authorization and R12 HTTP | `PhaseHContractTest` validates authenticated JSON against `tests/Fixtures/phase-h-openapi.json` and checks bearer/session parity, CSRF, localized errors, roleless and disabled access. `CatalogContentionTest` checks current grants and credentials after waiting on authorization. |
| R04 type and atomic copy | `ExpedientTypeCatalogTest`, `TaskTemplateCatalogTest` and `TemplateCopyTest` check immutable types, exact nested scopes, independent ordered copies, explicit status, grant checks and rollback of the annual counter. |
| R06 statuses | `StatusCatalogTest` covers initial localization, rename/reseed, complete ordering, active and trashed references, rollback, and reserved-admin enforcement. |
| R07 and R09 private board and lifecycle | `PersonalKanbanTest` covers private ranks and visibility, same and cross-column movement, bounds, generic F transitions, and cleanup after physical deletion. |
| R08 tags | `TagCatalogTest` covers collation uniqueness, exact RGB input, private response fields, replacement rollback and link lifecycle. |
| R04, R06–R09 MySQL contention | `CatalogContentionTest` uses independent processes, query barriers and guarded MySQL to exercise type uniqueness and references, status references and removal, template snapshots, tag replacement and same/cross-column ordering. |

Run the dedicated database guard before destructive tests. Phase H uses the existing isolated test schema and the accepted lifecycle and task schema. G09 adds joint G/H regression for actual task endpoints. Post-commit storage recovery remains a Phase I integration check.

The final isolated MySQL pass ran `APP_ENV=testing php tests/Support/check-database.php` followed by `XDEBUG_MODE=coverage php -d memory_limit=512M vendor/bin/pest --coverage --min=90 --coverage-clover=coverage/clover.xml --log-junit=test-results/phpunit.xml --compact`. All 237 tests passed with 2,720 assertions and 99.0% line coverage. `composer test:types` passed at 100% measurable declaration coverage. `composer validate --strict --no-check-publish`, `vendor/bin/pint --dirty --format agent`, `composer analyse --no-ansi` at Larastan level 8, and the 14 tests from `python3 -B -m unittest discover -s scripts/testing -p test_mutation.py` also passed.

## G09 combined G/H regression

`TaskCatalogIntegrationTest` creates cases from H templates and uses G endpoints to mutate and expose their independent copies. It covers rollback after an earlier copy was written, shared status order and deletion restrictions, calendar visibility, case deletion and restoration, and physical cleanup while retaining blueprints. It exercises the task, catalog and default error groups through the HTTP API in Spanish, Catalan and English. `CatalogContentionTest` verifies both commit orders for a G task move and H status deletion, plus a concurrent G task move and H global case move through independent guarded MySQL processes. The standalone F, G and H contract suites remain in the full regression.


## G11 mutation regression and performance fixture

Run the regression suite with `python3 -B -m unittest discover -s scripts/testing -p test_mutation.py`. It covers historical trust and fingerprints, source and test changes, changed dependencies and shared inputs, deterministic scheduling, mixed outcomes, evidence reconciliation and the required CI gate. The bounded native fixture runs with `python3 -B scripts/testing/benchmark_mutation.py`. It uses Pest and the existing mutation adapter in a disposable project and compares every reconciled outcome with an independent full run of the small fixture.

The local fixture measured the following results. Preparation includes coverage and inventory plus the initial suite for any mutation worker. Runner seconds include fixture preparation and workers. These results measure the policy on a small fixture and provide no hosted PR latency claim.

| Scenario | Inventory | Fresh | Reused | Hit rate | Workers | Prep (s) | Execution (s) | Wall (s) | Runner (s) | Fixture full wall (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| No relevant changes | 12 | 0 | 12 | 100% | 0 | 0.242 | 0 | 0.250 | 0.242 | 2.203 |
| Documentation only | 12 | 0 | 12 | 100% | 0 | 0.254 | 0 | 0.261 | 0.254 | 2.355 |
| Small application edit | 12 | 4 | 8 | 66.7% | 1 | 0.446 | 0.523 | 0.978 | 0.970 | 2.274 |
| Changed test | 12 | 4 | 8 | 66.7% | 1 | 0.456 | 0.512 | 0.976 | 0.968 | 2.297 |
| Isolated new module | 16 | 4 | 12 | 75% | 1 | 0.468 | 0.536 | 1.012 | 1.004 | 3.106 |
| Shared fixture dependency | 12 | 4 | 8 | 66.7% | 1 | 0.463 | 0.580 | 1.055 | 1.043 | 2.539 |

On the dependency edit, a previously detected mutant in the unchanged caller survived. Both paths reported the same classifications and the incremental gate failed on the fresh slice, as intended.

## Phase I storage verification

Normal Pest runs exercise the adapter with a test-only mount verifier and a disposable local filesystem, plus the guarded MySQL API. The dedicated storage-integration job runs the same adapter and the Linux verifier against the isolated CIFS fixture. The fixture tests recursive copy, empty directories, Unicode upload integrity, filename conflicts, the reader ACL, a client read-only mount, wrong-source rejection and mount loss during a transfer. It remounts the same share to check that the previous upload survived and that a partial file cannot be replaced. The underlying directory is owned by root and unwritable by the invoking account. The local subset is bash scripts/testing/storage.sh --check-unmounted.

### Phase I standalone CIFS authorization correction

The original standalone writer fixture enabled production-mode HTTP security before migrating and seeding. Its forced migration succeeded. Laravel then declined the noninteractive authorization seed command because it detected the production environment. Laravel's testing seed helper did not assert the command's exit status. The ordinary web role was absent from MySQL when Spatie queried it.

The CIFS fixture now checks the dedicated test connection and verifies migration and authorization seeding while the application is in its testing environment. It then enables production HTTP security. The guarded standalone regression checks the persisted web role, effective case creation and upload grants, and access after booting a new application against the same database. The real mount suite keeps the ordinary actor and also checks the annual sequence and retained files across retry, soft deletion and restoration.

The guarded authorization reproduction runs without a mount. Local missing-mount smoke passed. The full writer, wrong-source, reader, read-only mount, missing-mount, live loss and reconnect stages require the hosted Linux job because the local environment lacks sudo and cifs-utils.

The I11 guarded regression passed 265 tests and 2,607 assertions with 97.74% line coverage (3,116 of 3,188) and 100% measurable type coverage. Strict Composer validation, Pint, Larastan level 8, all 16 mutation tooling tests, actionlint, ShellCheck and the missing-mount smoke passed.

### I13 combined regression

The combined storage regression uses the actual task and checklist template copier against guarded MySQL. It verifies that the case, allocation, copy and storage intent are committed before the adapter probes storage. A failed storage attempt leaves tasks and personal board preferences usable. A retry provisions the original type and folder after rename and reclassification, with the original case, sequence, tasks and checklist intact. The test exercises upload grants and an occupied case lock, preserves files across deletion and restoration, and verifies the incident code after permanent case deletion. A separate failure before intent persistence rolls back the case, task copy and allocation together.

## Phase J audit coverage and operations

Paths in the matrix are relative to `/api/v1`. The write boundary rechecks permissions and retains the current actor through the transaction. The IDs in audit history remain available after the referenced records are removed.

| Mutation route or command and write boundary | Events and data | Actor and transaction |
| --- | --- | --- |
| `POST /users`, `PATCH /users/{user}`, `POST /users/{user}/enable`, `POST /users/{user}/disable`, `PATCH /users/{user}/password` through `UserManagementController`, `AccountLifecycle` and `RevokeCredentials` | `user.created`, `user.updated`, `user.enabled`, `user.disabled`, `user.password_changed`. Name, managed locale, active state, default role, redacted email and password changes, credential revocation marker. | Fresh authorized administrative actor and locked target. Account, credential and audit changes share the transaction. |
| `PUT /users/{user}/roles` via `RoleAssignments`; `POST /roles`, `PATCH /roles/{role}`, `PUT /roles/{role}/permissions`, `DELETE /roles/{role}` via `RoleManagement` | `user.roles_changed`, `role.created`, `role.updated`, `role.permissions_changed`, `role.deleted`. Sorted role IDs and permission keys, membership changes and role names. | Fresh administrator, authorization and domain row locks, transactional audit and post-commit cache handling. |
| `POST /auth/token`, `DELETE /auth/token`, `POST /auth/reset-password` and `expedflow:admin:init` | `user.token_issued`, `user.token_revoked`, `user.password_recovered`, `user.initialized`. Safe account identity, lifecycle, bootstrap grant and changed markers. | Verified credentials or current bearer, verified recovery account or explicit system bootstrap. Transactional. |
| `POST /clients`, `PATCH /clients/{client}`, `DELETE /clients/{client}` | `client.created`, `client.updated`, `client.deleted`. Actual name. | Authorized locked actor and transactional client write. |
| `POST /expedients`, `PATCH /expedients/{expedient}`, `POST /expedients/{expedient}/move` | `case.created`, `case.updated`, `case.templates_copied`, `task.copied`, `checklist.copied`. Immutable code, type, clients, name, description marker, status, shared column position, template sources and actual copied IDs. | Authorized business actor. Shared case writer owns updates from both entry points. Creation includes annual numbering and storage intent in its transaction. |
| `DELETE /expedients/{expedient}`, `POST /expedients/{expedient}/restore`, `POST /expedients/{expedient}/force-delete` via `ExpedientLifecycle` | `case.deleted`, `case.tasks_deleted`, `case.restored`, `task.restored`, `case.force_deleted`, `case.descendants_removed`. Lifecycle, cascade IDs, allocated task positions and removed relationships. | Authorized business actor. Existing parent and child locking in the same transaction. |
| `POST /expedients/{expedient}/tasks`, `PATCH /tasks/{task}`, `POST /tasks/{task}/move`, `DELETE /tasks/{task}`, `POST /tasks/{task}/restore`, `POST /tasks/{task}/force-delete`, `PUT /tasks/{task}/assignees` | `task.created`, `task.updated`, `task.moved`, `task.deleted`, `task.restored`, `task.force_deleted`, `task.descendants_removed`, `task.assignments_changed`. Civil dates and times, shared status and position, lifecycle, descendants and sorted assignee changes. | Fresh business actor. Active parent, scope and task ordering inside the transaction. |
| `POST /tasks/{task}/comments`, `PATCH` or `DELETE /tasks/{task}/comments/{comment}`, `POST` to its `restore` or `force-delete` | `comment.created`, `comment.updated`, `comment.deleted`, `comment.restored`, `comment.force_deleted`. Original author, task, lifecycle and body marker. | Current authorized writer and separate original author. Transactional. |
| `POST /tasks/{task}/checklist`, `PATCH` or `DELETE /tasks/{task}/checklist/{item}`, `PUT /tasks/{task}/checklist/order` | `checklist.created`, `checklist.updated`, `checklist.deleted`, `checklist.reordered`. Item, task, name, completed flag and actual final position. | Authorized business actor in the same transaction. |
| `POST /expedient-types`, `PATCH` or `DELETE /expedient-types/{type}`; `POST /statuses`, `PATCH` or `DELETE /statuses/{status}`, `PUT /statuses/order` | `case_type.created`, `case_type.updated`, `case_type.deleted`, `status.created`, `status.updated`, `status.deleted`, `status.reordered`. Type code, names, translated labels and changed positions. | Authorized catalog actor and established reference locks. Transactional. |
| `POST /tags`, `PATCH` or `DELETE /tags/{tag}`, `PUT /expedients/{expedient}/tags` | `tag.created`, `tag.updated`, `tag.deleted`, `tag.detached`, `case.tags_changed`. Names, color, sorted association changes and actual affected case IDs including trash. | Authorized business actor. Case/tag locking and transactional pivot writes. |
| `POST /expedient-types/{type}/task-templates`, `PATCH` or `DELETE` of a template, `PUT` to its collection's `order`; corresponding template `checklist` POST/PATCH/DELETE and `PUT checklist/order` | `template.created`, `template.updated`, `template.deleted`, `template.reordered`, `template.checklist_removed`, `template_checklist.created`, `template_checklist.updated`, `template_checklist.deleted`, `template_checklist.reordered`. Names, positions, description marker, type or template, cascading checklist IDs. | Authorized business actor with existing template and catalog locks. Transactional. |
| `POST /expedients` provisioning, `POST /expedients/{expedient}/storage/retry`, `POST /expedients/{expedient}/uploads` through `CaseStorage` | `storage.provisioned`, `storage.retried`, `storage.uploaded`. Confirmed external change and historical case identity. | Admitted actor. Separate short database transaction after I/O. |
| `PATCH /me/locale`, `PATCH /expedients/{expedient}/preferences`, same-column personal `POST /expedients/{expedient}/move`, routine session login/logout, recovery request and all GET routes | No audit row. These operations do not change shared business state or represent routine identity activity. | Existing API behavior and authorization. |
| `expedflow:audit-prune` and database seeding | No audit row. Cleanup counts and failures use technical logs. Catalog initialization only creates the required seed data. | Scheduler and operational database transactions. |

`AuditRecorderTest`, `IdentityAuditTest`, `CaseAuditTest`, `TaskAuditTest`, `CatalogAuditTest`, the Samba tests, `AuditRetentionTest`, `AuditPermissionUpgradeTest` and `PhaseJContractTest` verify the integration. The cascade test covers 501 tasks in two ID chunks. The contract test covers UTC boundaries, legacy exclusion, localized errors, authorization, the 1,000-row bound and read-only routing.

Retention runs at 03:00 UTC. On February 29, the calendar cutoff is February 28 of the previous year at the same UTC time. A record on the exact boundary is retained. Rows with missing or invalid dates are counted and preserved. Run `php artisan expedflow:audit-prune --dry-run` to count candidates. Phase R installs `* * * * * cd /path/to/expedflow && php artisan schedule:run` as the application execution user and monitors the scheduler, application log counts and overlap lease. Retention affects the live audit table. Incidents, business data, Samba contents, operational logs and backup lifecycle are outside the job.

## Phase K API v1 verification

The extended incremental workflow for the protected K merge `45ec87c79db76df0c09729f77591a9d3c019d8d5` passed on attempt 1 in 9m 32s. It reconciled 4,830 mutations across 137 files using 4,830 results from run `46197953594`, with zero fresh work. The same workflow passed k6, passive ZAP and real CIFS. [Extended K evidence](https://github.com/alexbonavila/ExpedFlow/actions/runs/46272605066)

Run `APP_ENV=testing php tests/Support/check-database.php` before `composer test:contract`. The contract suite validates the canonical OpenAPI 3.0.3 file offline with the existing League validator. It compares every explicit method and path with Laravel, checks security and permission metadata and validates requests and responses against the running HTTP kernel. The D–J fixtures remain compatibility evidence. The native CSRF endpoint is exercised through first-party sessions. [Coverage matrix and local read measurements](API_V1_COVERAGE.md)

The ordinary suite uses controlled storage fixtures. The missing-mount smoke checks that the local directory stays empty. Native CIFS stages require the isolated hosted runner with sudo and the CIFS mount helper.

The final guarded local run passed 377 tests and 9,608 assertions. Line coverage was 97.24% (4,793 of 4,929) against the 90% minimum. Measurable type coverage was 100%.

| Suite | Tests | Assertions |
| --- | ---: | ---: |
| Unit | 53 | 163 |
| Feature | 194 | 2,911 |
| Integration | 104 | 947 |
| Architecture | 4 | 15 |
| Contract | 22 | 5,572 |

The coverage run used Xdebug and the workflow's 512 MiB PHP memory limit. PHPUnit recorded suppressed PHP warning events in five `SambaMountTest` cases. All five passed. Strict Composer validation, Pint, Larastan level 8, Actionlint, ShellCheck, the missing-mount smoke and 31 mutation-tooling tests passed. The local inventory includes 4,830 mutations across 137 files. The protected K merge reuse counts were confirmed from the extended workflow planner.

## Phase L browser verification

With the isolated MySQL service running, build the production bundle and run the browser suites.

```sh
APP_ENV=testing php tests/Support/check-database.php
npm run build
npm run test:e2e
npm run test:a11y
```

Set `EXPEDFLOW_TEST_PORT` to a free loopback port when the default port 8001 is occupied. Playwright provisions uniquely named synthetic accounts through the guarded PHP fixture and removes their database sessions, recovery tokens and accounts after use. The browser runner uses MySQL sessions and a run-specific cache namespace. It raises the test-only shared IP allowance to avoid interference between projects and exercises the real per-account limit.

The browser recovery check verifies the generic HTTP response, then uses a real broker token and the production notification builder for the reset fragment. The browser runner discards outbound email jobs. The existing PHP recovery tests exercise job dispatch and notification delivery with Laravel fakes. The identity specs omit trace and screenshot artifacts because forms hold synthetic passwords and reset tokens during the run. The baseline harness retains its existing diagnostics.

The specs cover protected entry, reload, history, session revocation, actual 403, CSRF rejection and recovery, 422, 429, interrupted transport, absence of external asset requests and credential storage, ES/CA/EN behavior, real reset and axe checks. Unit tests cover server 500 handling and invalidated session responses with controlled inputs. The PHP routing tests preserve API, health, Sanctum, static-path and testing boundaries.

The consolidated local run passed 52 Vitest tests and 384 Pest tests with 9,638 assertions, including 104 integration and 22 contract tests. It measured 97.24% line coverage (4,796 of 4,932) and 100% measurable PHP type coverage. Frontend lint, formatting, strict type checking and the Vite build passed. The existing optional Vite font fallback warning remains. Composer validation, Pint, Larastan, ShellCheck, Actionlint and all 31 mutation tooling tests passed. The guarded missing-mount smoke passed. Native CIFS mounts require the hosted runner.

The consolidated browser run used `EXPEDFLOW_TEST_PORT=8017`. Chromium and WebKit passed all eight E2E and three axe checks per engine. Firefox crashed while creating pages in the local container, including for the existing Phase B harness. Its eight E2E and three axe checks require hosted Firefox evidence. The workflow keeps all three projects as required. The Composer audit and npm runtime audit reported no advisories. The full npm audit passed the high-severity gate and retained five existing moderate test-tooling advisories. The redacted Gitleaks history scan passed.

### L09 nonce and navigation regressions

With the existing build directory set aside, the original CSP test reproduced HTTP 500 and `ViteManifestNotFoundException`. The corrected test uses a temporary Laravel public directory with a small Vite manifest for a script and stylesheet. The real renderer supplies both tags, and the test checks each nonce against the response policy alongside the existing HTML, JSON and CSP assertions. The test restores the public path and deletes the fixture in `finally`. The ten security-header and SPA routing tests passed with no repository build manifest present.

Sampling the original mobile toggle's computed colors at fixed points in the Bootstrap transition showed that the text and background converged during keyboard focus and expansion. The Playwright test now checks the collapsed, keyboard-focused, expanded, hovered and pressed states with the existing axe rules. It verifies the visible focus outline, the absence of transitions, Escape behavior, and responsive layout.

L09 local verification passed ten Pest tests with 75 assertions, three shell component tests, and the production build. The focused Playwright runs passed four accessibility and ten E2E checks across Chromium and WebKit on loopback port 8017. Pint, ESLint, Prettier and strict Vue type checking passed. Firefox remains a hosted verification item for L09.

## Phase L.1 CI tooling tests

Run `python3 -B -m unittest discover -s scripts/testing -p 'test_*.py'` from the activated runtime. The suite exercises real Git tree comparisons, classifier boundaries, artifact and provenance fixtures, current inventory reconciliation and event-specific gate decisions. The deliberate below-threshold fixture exercises rejection. Local unit success is evidence about the implementation, and the protected-main evidence seed is required for a hosted warm benchmark.

The consolidated pass ran 51 tooling tests, Bash syntax checking on `scripts/testing/quality-gate.sh`, ShellCheck, Actionlint, strict Composer validation, Pint and Larastan. All passed. The guarded build-free security-header and SPA routing run passed ten tests with 75 assertions. The guarded contract suite passed 22 tests with 5,572 assertions. After restoring the existing compiled assets, the baseline Chromium harness passed on loopback port 8017. The hosting workflow retains fresh browser and real CIFS verification. L.1 ran no local full mutation suite.

## Phase M administration verification

The Playwright specifications exercise the compiled application through the real Sanctum session, CSRF and MySQL APIs. They cover account changes and credential revocation, role grant replacement and assignment conflicts, shared status ordering and referenced deletion, template and checklist scope, audit detail and denial, locale persistence, and 401/403 state clearing. Axe covers mobile navigation and account errors, the permission editor and inline confirmation, keyboard ordering, audit filters and the ordinary template management form.

The guarded fixture owns each synthetic account and its test-specific records. The status scenarios serialize changes to the shared catalog using a MySQL advisory lock. The role and checklist scenarios use separate short tests to keep the existing timeout and leave the hosted projects and axe rules intact.

The consolidated local checks include frontend lint, formatting, strict type checking, 77 Vitest tests and a Vite build. The build emitted the existing optional font fallback warning. Guarded routing, security, account, role, catalog, audit and API contract regression tests passed 77 tests with 6,282 assertions. Composer validation, Pint, Larastan, Actionlint and 52 CI tooling tests passed. Composer reported no security advisories. npm passed the high-severity gate and reported five moderate test-tooling advisories.

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
APP_ENV=testing php tests/Support/check-database.php
php artisan test --compact tests/Feature/{SpaRouting,SecurityHeaders,UserManagement,UserAuthorization,RoleManagement,StatusCatalog,TaskTemplateCatalog,TemplateCopy,IdentityAudit,CatalogAudit}Test.php tests/Contract
EXPEDFLOW_TEST_PORT=8017 npm run test:e2e -- --project=chromium --workers=1
EXPEDFLOW_TEST_PORT=8017 npm run test:a11y -- --project=chromium --workers=1
```

The consolidated Chromium run passed 21 end-to-end and seven axe scenarios, including the Phase B and L regressions. Targeted WebKit runs covered the administration scenarios using the existing local browser libraries. The local environment reproduced Firefox's page-creation crash on a blank page. Hosted CI retains all three browser projects. Full mutation testing and real CIFS evidence remain with the hosted workflow.

### M10 contrast and Firefox accessibility regression

Hosted run `46385018785` measured a 4.35:1 Chromium contrast ratio while the Bootstrap secondary button changed colors. M10 shares accessible button states across the SPA. The browser checks measure the computed foreground and background in normal, hover, keyboard-focus, active and expanded states and verify that the color pair has no transition. The suite continues to scan all existing WCAG A and AA tags on Chromium, Firefox and WebKit. [Hosted accessibility job](https://github.com/alexbonavila/ExpedFlow/actions/runs/46385018785/job/141792174063)

The same run's four Firefox administration failures reached axe's `runPartial` in the content process. The original tests reproduced all four crashes locally. Direct axe execution reproduced them too. The pinned Playwright Firefox build 1572 has an upstream ARIA reflection bug when the page and Playwright's isolated selector context both read `ariaLabelledByElements`. The affected named sections and confirmation groups now derive their accessible names from the same localized text as their visible headings and prompts. [Playwright diagnosis](https://github.com/microsoft/playwright/issues/43967) · [Mozilla bug](https://bugzilla.mozilla.org/show_bug.cgi?id=2090055)

Local M10 verification passed formatting, lint, strict type checking, 79 Vitest cases, the production build, 21 Chromium end-to-end cases, and all 21 axe cases across the three engines. Actionlint, ShellCheck and the 53 infrastructure tests passed. The managed local environment required a Firefox content-sandbox launch override after Firefox reported a read-only `/proc/self/uid_map`. The hosted browser configuration retains its normal launch settings.

## Phase N case verification

The case browser specs exercise client, type and tag management, create and edit, explicit blueprint copy, case deletion and restoration, and the separate tag and storage operations. They also cover filtered CSV export across pages, localized navigation, creator-only access and expired sessions. Axe checks keyboard navigation, responsive tables, form error associations, storage controls and destructive confirmation.

Build the SPA and verify the isolated MySQL connection before running Playwright. Run the two suites sequentially when they share `expedflow_test`, and finish any PHP integration suite first.

```sh
npm run build
APP_ENV=testing php tests/Support/check-database.php
npm run test:e2e
npm run test:a11y
```

The loopback server creates a fresh mode `0700` directory under `/tmp/expedflow-browser-<24 lowercase hexadecimal characters>`. It checks the testing environment and the database guard before binding the synthetic mount verifier, and removes the directory on shutdown. Random fixture identifiers scope accounts and catalog records to each test. The storage scenario sends a real multipart request, checks the duplicate-name response and verifies that permanent case deletion preserves the uploaded file on the synthetic filesystem. The hosted `storage-integration` job exercises the real CIFS mount separately.

The N09 handoff reported 18 targeted browser and axe passes. The prior consolidated browser result could not be recovered, and the retained workspace reports predated the N09 tree. N10 reused the managed runtime and locked project dependencies, restarted only the isolated test database, and restored the missing pinned Firefox and WebKit binaries.

The new N10 local run passed 116 Vitest tests, ESLint, Prettier, strict Vue type checking and the production build. Prettier initially flagged the Phase N axe spec. Reformatting resolved the failure. The build retained the existing optional font fallback warning. The guarded Pest run at 512 MiB passed 400 tests and 9,696 assertions, including the integration and API contract suites. It measured 97.2% PHP line coverage and 100% measurable type coverage. Composer validation and audit, Pint, Larastan, 53 infrastructure regression tests and the redacted Gitleaks scan passed. The npm high-severity audit gate passed and reported five moderate test-tooling advisories.

The consolidated run passed 74 of 75 end-to-end cases and all 27 axe cases, including all 18 Phase N cases across Chromium, Firefox and WebKit. Firefox timed out in the Phase M role-membership case. A focused diagnostic showed that the timed-out pointer interaction dispatched neither pointer events nor a submit event to the page. The scenario now submits from the account ID field with Enter and still exercises assignment, deletion conflict and removal through the real API. The corrected scenario passed on all three engines. Together, the consolidated and targeted runs cover all 102 cases. The run-specific synthetic storage directories were removed on shutdown.

Local runs used managed Chromium 156, pinned Firefox 159 and pinned WebKit 27.2. Firefox needed writable profile directories and the local content-sandbox override. WebKit used workspace-scoped libraries and a local override for the host library cache check. Hosted Playwright retains its standard settings and requires all three engines. Hosted quality-gate and real CIFS evidence are required for acceptance.

## Phase O verification

The browser harness reuses two independent authenticated contexts, the guarded loopback MySQL schema and randomized accounts and records. The case fixture gives each scenario its own adjacent records and removes their descendants on cleanup. The board tests use a real pointer drag across statuses on both boards. They exercise the Position and Destination controls with mouse and keyboard, check private case order and visibility across accounts, and reload both sessions to confirm globally shared status and task order. A limited role can reorder tasks without the task-update grant and can reorder cases without permission to change the case status.

```sh
source /workspace/.expedflow-runtime/activate.sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
composer validate --strict --no-check-publish
composer lint
composer analyse
APP_ENV=testing php tests/Support/check-database.php
APP_ENV=testing XDEBUG_MODE=coverage php -d memory_limit=512M vendor/bin/pest --coverage --min=90 --coverage-clover=coverage/clover.xml --log-junit=test-results/phpunit.xml
APP_ENV=testing composer test:types
npm run test:e2e
npm run test:a11y
composer audit --locked --no-interaction
npm audit --audit-level=high
python3 -B -m unittest discover -s scripts/testing -p 'test_*.py'
bash scripts/testing/secrets.sh
```

The PHP run passed 405 tests and 9,715 assertions, including 104 integration and 22 API contract tests. Line coverage was 97.2% and measurable type coverage was 100%. Vitest passed 124 tests. ESLint, Prettier, strict Vue type checking, Vite, Composer validation, Pint, Larastan and the 53 tooling tests passed. Composer reported no advisories. The npm high-severity audit passed with five existing moderate advisories in test tooling. The redacted Gitleaks history scan passed.

The minified SPA entry increased from 96.57 kB to 102.29 kB (31.31 to 32.86 kB gzip). The board infrastructure with SortableJS is a shared lazy chunk of 41.41 kB (14.64 kB gzip). The lazy case and task board pages are 3.10 and 3.38 kB (1.50 and 1.63 kB gzip). The build retained the existing optional font fallback warning.

Local Playwright reused managed Chromium 156, pinned Firefox 159 and pinned WebKit 27.2. Firefox used workspace profile paths and the managed sandbox override, and WebKit used workspace libraries and the existing local host-cache override. The hosted workflow uses its standard three-engine configuration and verifies real CIFS as a separate mandatory job.

The consolidated Playwright runs passed 87 E2E cases and 30 axe cases. Each engine passed 29 E2E cases and ten axe cases. The additional focused axe scenario for the task form, the populated task board and the focused delete confirmation passed once per engine, for 33 verified accessibility cases in total. The runs include all 75 E2E and 27 axe regressions from the Phase N baseline. The new E2E cases also verify persistence of a separate assignment, escaped comment text, checklist completion, and task trash and restoration with a midnight schedule. Synthetic storage directories were removed at server shutdown.

During targeted testing, native drag delivery varied on the empty columns across engines. SortableJS's pointer fallback and a scenario-local fixture gave the automated pointer a stable destination. The tests wait for observable placement before releasing the pointer and verify the resulting authoritative state in both sessions.

## Phase P independent verification through P07

The standalone calendar tests mount the pinned FullCalendar Vue connector with a memory router and a typed injected API. They check a 42-day month grid, inclusive range conversion, leap and year boundaries, null time and explicit midnight, civil wall time at DST changes, and whole-response rejection for invalid records, duplicate IDs and dates outside the query. They exercise task and case links, locale changes, each missing calendar grant, aborted range and account transitions, and 401/403 clearing. The application registers the production calendar route after the accepted Phase O integration.

The table tests cover the complete pre-pagination row model, deterministic ties, code strings, locale-sensitive search, scoped state reset and protection against downloads during a reload. Real browser table scenarios verify server search, header sorting, page-size changes, page navigation without an API request, disabled export on no matches, and the downloaded case and case type CSV bytes. The browser uses the existing guarded synthetic fixtures.

The independent verification passed all 128 Vitest tests, lint, formatting, strict Vue type checking and the production build. The eight calendar cases also passed with `TZ=Europe/Madrid` and `TZ=America/Los_Angeles` in the JavaScript test process. Guarded PHP feature and contract verification passed 92 tests with 6,465 assertions. The existing calendar API tests exercised two authenticated accounts, an assignment shared by both accounts, midnight, all-day dates, deleted tasks and cases, and a personally hidden case. Consolidated PHP line and type coverage are part of P10.

```sh
npm ci
npm ls @fullcalendar/vue3 temporal-polyfill @tanstack/vue-table vue
npm audit --audit-level=high
npm audit --omit=dev --audit-level=high
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
TZ=Europe/Madrid npm test -- frontend-tests/phase-p-calendar.test.ts
TZ=America/Los_Angeles npm test -- frontend-tests/phase-p-calendar.test.ts
APP_ENV=testing php tests/Support/check-database.php
APP_ENV=testing php artisan test --compact tests/Feature/{TaskCalendar,ExpedientApi,ExpedientLifecycle,TagCatalog,ClientCatalog,ExpedientTypeCatalog,UserManagement,RoleManagement,SpaRouting,SecurityHeaders}Test.php tests/Contract
composer validate --strict --no-check-publish
composer audit --locked --no-interaction
```

The two targeted end-to-end scenarios passed on Chromium, Firefox and WebKit, for six browser passes. The case and administration accessibility suites covered 18 scenarios across the same three engines. The initial run passed 15 scenarios. A locator in the new keyboard sort assertion was scoped twice, so it could not find the correctly updated header. The corrected test passed on all three engines with the original focus, `aria-sort` and axe assertions.

```sh
EXPEDFLOW_TEST_PORT=8017 npm run test:e2e -- e2e/spa-phase-p-tables.spec.ts e2e/spa-cases.spec.ts --grep 'sorts all applied|filters the complete' --workers=1
EXPEDFLOW_TEST_PORT=8017 npm run test:a11y -- e2e/spa-cases-accessibility.spec.ts e2e/spa-administration-accessibility.spec.ts --workers=1
EXPEDFLOW_TEST_PORT=8017 npm run test:a11y -- e2e/spa-cases-accessibility.spec.ts --grep 'supports keyboard case actions' --workers=1
```

Local Firefox needed writable cache and profile paths and the documented content-sandbox override. Local WebKit used the pinned browser with its required Debian libraries in the workspace. Its host preflight could only find libraries in the system cache, so the local run used the host preflight override after resolving the libraries and verifying the browser executable's dynamic links. Hosted browser settings and axe tags remain in effect. Composer validation passed and Composer reported no advisories.

For the combined browser check, create two synthetic accounts with distinct browser sessions and owned cases and tasks. Include a shared assignment, one private assignment per user, and unassigned, undated, independently deleted and deleted-parent tasks. Hide an active case for its assigned user through the accepted Phase O interface and verify that the calendar still shows the task. Exercise ordinary and restricted grants, a revoked or expired session, UTC and two non-UTC browser contexts, the actual Phase O task link, and rescheduling or clearing a date from task detail. Run browser and guarded PHP suites sequentially on the isolated MySQL instance. Mutation execution remains suspended until Phase Q.

## Phase P production and combined verification

P08 verified the merged shell routes, security headers, calendar API and Phase O contract with 34 guarded PHP tests and 23 focused frontend tests. The production calendar uses the native client and the accepted `task-detail` route. The P09 fixture uses owned synthetic accounts, cases and tasks on guarded loopback MySQL. The two-session test verifies exclusive and shared assignments, excluded tasks, private case hiding, all-day and midnight labels, the real task and case links, and assignment and schedule changes through the Phase O editor.

The P09 browser cases also verify the full February 2028 grid range, week and day navigation, civil wall time during a DST gap in Madrid and Los Angeles, a year boundary, Spanish and Catalan controls, denial when any one grant is absent, session expiry, malformed data, and an obsolete response released after a newer range loaded. The calendar console check found no violations during calendar navigation. Existing Bootstrap data-image warnings were observed on other screens. The security headers retain the accepted policy.

The focused calendar scenarios passed in Chromium, Firefox and WebKit across the targeted runs. Axe identified insufficient contrast in the default FullCalendar event background. The calendar now applies the shared application colors, and its links keep visible focus in Firefox. WebKit validation also exposed an incomplete native date state on clearing. The integrated task form now offers an explicit clear action that resets both schedule fields and the native input. The verified task flow submits the form and observes the successful PATCH before checking the calendar again.

The combined frontend run passed ESLint, Prettier, strict Vue type checking, all 137 Vitest tests and the Vite build. Composer validation, Pint, Larastan and 53 CI tooling regression tests passed. The redacted Gitleaks history scan found zero leaks. Composer and the production npm audit reported zero advisories. The full npm audit passed the high-severity threshold with five existing moderate findings in test tooling. The production build retained the existing optional font fallback warning.

The guarded PHP coverage run passed 406 tests and 9,718 assertions with 97.2% line coverage and 100% measurable type coverage. The JUnit report records 104 database integration and 22 API contract tests with zero failures, errors or skips in those suites. The combined local commands were run from the activated workspace.

```sh
source /workspace/.expedflow-runtime/activate.sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
composer validate --strict --no-check-publish
composer lint
composer analyse --no-ansi
APP_ENV=testing php tests/Support/check-database.php
APP_ENV=testing XDEBUG_MODE=coverage php -d memory_limit=512M vendor/bin/pest --coverage --min=90 --coverage-clover=coverage/clover.xml --log-junit=test-results/phpunit.xml
APP_ENV=testing composer test:types
composer audit --locked --no-interaction
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high
python3 -B -m unittest discover -s scripts/testing -p 'test_*.py'
bash scripts/testing/secrets.sh
EXPEDFLOW_TEST_PORT=8017 npm run test:e2e
EXPEDFLOW_TEST_PORT=8017 npm run test:a11y
```

The consolidated axe run passed all 36 scenarios in Chromium, Firefox and WebKit. The initial 102-case end-to-end run passed 89 cases. Thirteen scenarios encountered ambiguous selectors after the addition of local search and sortable headers. The revised selectors target the server search by its exact accessible name and the tag color textbox by its role and exact name. The original form actions and their assertions remain in place.

```sh
EXPEDFLOW_TEST_PORT=8017 npm run test:e2e -- e2e/spa-administration.spec.ts e2e/spa-cases.spec.ts --grep 'admin creates and edits an account|admin disables and enables an account|admin replaces a password|admin filters and opens an audit entry|ordinary users manage clients' --workers=2
```

All 15 focused reruns passed. Together with the consolidated run, the current tests verify all 102 end-to-end scenarios and all 36 axe scenarios, covering the accepted Phase M, N and O flows and the integrated Phase P calendar and tables. Local Firefox used the managed content sandbox override and writable profile paths. Local WebKit used the pinned browser and workspace libraries with the documented host cache preflight override. The hosted checks use the repository configuration for all three engines. Real CIFS remains a mandatory hosted check on the exact Phase P candidate. No candidate mutation execution or mutation evidence preparation was performed.

## Phase Q validation inventory

### Q01 accepted baseline and traceability

PR #24 was merged by the owner at `81522fe32453801e9b86d12ba34789fc87464eaf`. The protected branch and accepted candidate `3f12920a6c5280b38f4492e67f9e9aa2bfb8ecec` both have tree `09a462162fb13a8626789f0f6db7ce48efc7396a`. GitHub reported success for all 13 mandatory jobs, including real CIFS and `quality-gate`, on candidate workflow `46531091109` and protected-main workflow `46532400199`, both attempt 1. Phase P suspended mutation and its PR and push events skipped the extended checks. The branch rules require a PR and the strict, up-to-date `quality-gate` check, prohibit deletion and non-fast-forward updates. [Phase P candidate](https://github.com/alexbonavila/ExpedFlow/actions/runs/46531091109) · [Protected main](https://github.com/alexbonavila/ExpedFlow/actions/runs/46532400199)

Phase P recorded 406 PHP cases including five Samba warnings, 9,718 assertions, 97.2% line and 100% measurable type coverage, 104 integration and 22 contract cases, 137 Vitest cases, 102 E2E cases and 36 axe cases. These are historical comparison results. Q starts with PHP 8.4.28 and Xdebug 3.4.5, Composer 2.8.8 locally, MySQL 8.4.13 on the accepted image pin, Node 24.22.3 and npm 11.19.1. The dedicated loopback MySQL guard passed. Installed dependencies match the baseline lockfiles, including Laravel 13.44.1, Pest 5.3.7, PHPUnit 13.4.7, OpenAPI PSR-7 Validator 0.24, Playwright 1.65.1 and the accepted SortableJS, FullCalendar, Temporal and TanStack pins. The locked k6, ZAP and Gitleaks images and pinned Playwright Firefox/WebKit files are present. The workspace lacks `mount.cifs` and `sudo`, so native CIFS requires the hosted Linux job.

| Requirement | Existing executable evidence to verify |
| --- | --- |
| R01 Single installation and scope | `ApplicationTest`, `SpaRoutingTest` and `SecurityHeadersTest` exercise shell, test route and security boundaries. Operational deployment verification belongs to R. |
| R02 Identity, effective grants and locales | `SessionIdentityTest`, `PasswordRecoveryTest`, `PersonalTokenTest`, `UserAuthorizationTest`, `RoleManagementTest`, `IdentityLocalizationTest`, `ConcurrentIdentityTest` and SPA auth, administration and recovery specs. |
| R03 Client catalog and use | `ClientCatalogTest`, `ExpedientApiTest`, `CatalogContentionTest` and the case browser spec. |
| R04 Types, templates, cases and annual numbering | `ExpedientTypeCatalogTest`, `TaskTemplateCatalogTest`, `TemplateCopyTest`, `ExpedientApiTest` and `ExpedientContentionTest`. |
| R05 Tasks, assignment, comments and checklists | `TaskApiTest`, `TaskAssigneeTest`, `TaskCommentTest`, `TaskChecklistTest`, `TaskAuditTest`, `TaskContentionTest` and the task board browser spec. |
| R06 Shared status catalog | `StatusCatalogTest`, `TaskCatalogIntegrationTest`, `CatalogContentionTest` and administration browser scenarios. |
| R07 Private case and shared task boards | `PersonalKanbanTest`, `TaskContentionTest`, `phase-o-ordering.test.ts` and two-session `spa-boards.spec.ts`. |
| R08 Tags, tables, CSV and calendars | `TagCatalogTest`, `ApiListQueryTest`, `TaskCalendarTest`, Phase P frontend tests and real browser calendar and CSV tests. |
| R09 Lifecycle and record integrity | `ExpedientLifecycleTest`, `TaskLifecycleTest`, `DeletionAuthorizationTest`, `TaskContentionTest` and case and board browser specs. |
| R10 Samba, upload and recovery | `SambaMountTest`, `SambaProvisioningTest`, `SambaUploadTest`, `CaseStorageLockTest`, `CombinedCaseStorageTest`, case browser storage flow and separately hosted `SambaCifsTest`. |
| R11 Audit and incidents | `AuditRecorderTest`, `AuditRetentionTest`, domain audit suites, `SambaIncidentTest`, Phase J contract coverage and the audit browser flow. Incident retention remains an owner decision. |
| R12 Versioned API and quality | `ApiV1SpecificationTest` and phase contract suites across 107 OpenAPI operations on 68 paths and 39 permission keys. CI requires line/types, database/contract, frontend, three browsers, axe, security, CodeQL, build and real CIFS evidence. |

The focused Q work covers duplicate civil validation and scoped transport, backend transaction and contract parity, cross-feature browser lifecycle, the five Samba warnings, representative authenticated performance, CSP resource warnings, upstream alert access and authenticated passive coverage. Q08 restores the existing mutation planner and evidence-verification policy. Scheduled, release and manual runs must exercise extended runtime checks. Exact final acceptance requires a fresh full run followed by the incremental PR gate. The mutation impact and plan artifacts retain seven days, mutation history retains 90 days, and verified static evidence retains 30 days.


### Q03 Backend contract and transaction verification

The canonical v1 document and Laravel endpoint families were checked through the full Contract directory, including the consumer-side schema validator. The guarded focused run also covered browser and bearer credentials, effective grants, account and role lifecycle, annual numbering, rejected case/task transitions, parent-scoped assignment and comments, checklist replacement, authored audit changes, bounded reads, calendar filtering and storage incidents. The MySQL contention cases exercised concurrent identity writes, numbering, case/status and catalog locks, task ordering and lifecycle. The run passed 162 tests with 7,389 assertions. Existing contention and rollback tests already verify the persisted state after failed writes.

```sh
APP_ENV=testing php tests/Support/check-database.php
APP_ENV=testing php artisan test --compact tests/Contract tests/Feature/{SessionIdentity,PasswordRecovery,PersonalToken,RoleManagement,DeletionAuthorization,DomainAuthorization,ExpedientApi,ExpedientLifecycle,TemplateCopy,TaskAssignee,TaskComment,TaskChecklist,TaskCalendar,IdentityAudit,SambaIncident,ApiListQuery}Test.php tests/Integration/{AuditRetention,CatalogContention,ConcurrentIdentity,ExpedientContention,TaskContention}Test.php
```

### Q04 Cross-feature browser and accessibility verification

The calendar browser test now revokes the calendar grant from the signed-in, read-only actor after an authorized task was visible. The next real refresh receives 403, clears protected event content and removes the calendar navigation entry after identity revalidation. This follows the existing malformed-response, expiry and account-switch assertions in the same scenario. The production route inventory contained no `_phase-b` route. The targeted Playwright run passed 12 cases across Chromium, Firefox and WebKit, covering permission revocation and stale calendar reads, calendar keyboard/axe, two-session board privacy and drag, and case and type CSV downloads. The full Phase M–P browser matrix remains part of Q09.

```sh
APP_ENV=production php artisan route:list --json --path=_phase-b
EXPEDFLOW_TEST_PORT=8017 node_modules/.bin/playwright test e2e/spa-calendar.spec.ts e2e/spa-boards.spec.ts e2e/spa-phase-p-tables.spec.ts --grep 'calendar rejects|calendar grid|case preferences|sorts all applied' --workers=2
```

### Q05 Storage warnings and recovery

Running Pest with `PAO_DISABLE=1` exposed the five baseline `readlink(): No such file or directory` warnings in `PinnedDirectory::descriptors`. The transient descriptor opened by `scandir` closes before the snapshot is inspected. Descriptor discovery now tests whether the proc entry exists without reading its target. The device, inode and mount-ID checks still bind the newly opened descriptor. That correction exposed two existing warnings for expected missing entries and name collisions. Quiet existence and link probes handle those paths, while the actual file open remains exclusive and the operation still verifies the mount and entry. A dangling symlink regression checks that an absent target still fails closed.

The six mount unit cases passed with 79 assertions and zero warnings. A guarded serial rerun passed all 29 storage and lifecycle cases with 439 assertions and zero warnings. An earlier pair of test invocations overlapped and caused migration collisions inside the disposable schema. Both processes exited before the database guard and serial rerun. The missing-mount script rejected the operation and verified that the underlying directory stayed empty. Live CIFS remains a hosted gate because this workspace lacks the native mount tools. The MySQL log contains historical `sha256_password` plugin deprecations, distinct from the five PHP storage warnings. No database authentication setting changed.

```sh
APP_ENV=testing PAO_DISABLE=1 vendor/bin/pest tests/Unit/SambaMountTest.php --display-warnings --fail-on-warning --colors=never
APP_ENV=testing PAO_DISABLE=1 vendor/bin/pest tests/Feature/{SambaProvisioning,SambaUpload,CaseStorageLock,SambaIncident,ExpedientLifecycle}Test.php tests/Integration/{CombinedCaseStorage,StandaloneSambaAuthorization}Test.php --display-warnings --fail-on-warning --colors=never
APP_ENV=testing bash scripts/testing/storage.sh --check-unmounted
```

### Q06 Authenticated performance and bundle observations

Run `bash scripts/testing/performance.sh` after building the frontend and checking the dedicated testing database. The pinned k6 image runs the existing welcome smoke with its original checks and thresholds, followed by three ordinary sessions for 30 seconds and a dedicated administrator session for 10 seconds. The sessions use CSRF and browser-style login and check identity, actor-specific assignment scope, counts and JSON responses. The transactional synthetic dataset contains 240 active cases, one trashed case, 1,200 active tasks, one independently trashed task, six statuses, 60 clients, 12 types, 12 tags, shared assignments, 60 comments, 60 checklist items and 20 case preferences hidden for one actor. The wrapper cleans up these records and credentials on exit. The authenticated engineering threshold is p95 below 1,000 ms for each operation, with at least 99% checks and fewer than 1% failed HTTP requests.

The instrumented isolated run recorded 57 welcome requests at 10.88/s, 114 successful checks, no HTTP failures and p50/p95/p99 of 166/187/230 ms. Authenticated k6 recorded 284 requests at 7.06/s, 284 successful checks, no HTTP failures and p50/p95/p99 of 352/444/673 ms, including login. Per-operation measurements follow in milliseconds, bytes and SQL statements.

| Operation | p50 | p95 | p99 | Payload p95 | SQL p95 |
|---|---:|---:|---:|---:|---:|
| Cases with tags | 246 | 584 | 769 | 149,446 | 10 |
| Board | 355 | 413 | 434 | 22,791 | 9 |
| Case detail | 362 | 401 | 406 | 543 | 9 |
| Tasks | 365 | 389 | 394 | 2,163 | 11 |
| Calendar | 393 | 413 | 436 | 114,866 | 8 |
| Clients | 364 | 427 | 457 | 8,820 | 5 |
| Types | 341 | 563 | 651 | 840 | 5 |
| Tags | 329 | 407 | 598 | 1,932 | 5 |
| Users | 113 | 173 | 390 | 602 | 5.15 |
| Roles | 114 | 161 | 301 | 1,393 | 6 |

`EXPEDFLOW_PROFILE_READS=1 EXPEDFLOW_MEASURE_BROWSER=1 bash scripts/testing/performance.sh` also captures diagnostic aggregate counts and local Chromium interactions. Profiling first exposed runner-dependent VU numbering and repeated database-guard work inside instrumented requests. Explicit actor indices and the existing server-start guard keep these measurements scoped and repeatable. Query counts remained bounded across the seeded records. The largest payloads were the tag-expanded case list and the 480 assigned calendar entries. Chromium measured 641 ms for server filtering, 20 ms for local filtering, 49 ms for the next page, 513 ms for opening the board, 630 ms for lazy calendar navigation and 498 ms for switching to agenda. These are isolated samples on the development server.

The Q06 Vite manifest and gzip measurements in bytes were main JS 104,206/32,962, main CSS 311,956/43,483, shared table 41,046/12,179 and calendar JS 328,429/95,648 with CSS 17,010/3,778. Relative to P, main JS decreased 1,167 raw bytes and lazy calendar JS increased 415 raw bytes after the shared validation change. The browser requested the calendar chunk and its CSS on calendar navigation.

### Q07 Security verification

The guarded SecurityHeaders, SessionIdentity, DomainAuthorization, DeletionAuthorization, IdentityContract and AuthorizationContract suites passed 41 tests and 681 assertions. The case creation and tag membership regression reproduced the Bootstrap select data-image and passed after the centralized CSP-compatible control change in Chromium, Firefox and WebKit. The browser exercised selecting, checking, saving and clearing membership. PHP formatting and frontend lint, formatting and types passed.

`bash scripts/testing/zap.sh` used the pinned scanner and production asset build on guarded loopback. The public spider discovered 13 URLs, with two informational rules and the existing confidence-zero root cookie finding. The authenticated plan verified both accounts with real CSRF and browser-style login and scanned 14 authenticated bearer API reads across 13 unique paths. Its sanitized report contained one site and zero alerts. Redacted Gitleaks found no leaks in 176 commits. The full npm audit failed on the Q07 pins. [Advisories and scope](SECURITY.md#phase-q-security-review)

### Q08 Mutation workflow controls

The 54-test infrastructure suite passed using `python3 -B -m unittest discover -s scripts/testing -p 'test_*.py'`. The tests cover all five event types, strict enabled and historical suspended policy binding, manual defaults and valid/invalid choices, both worker ceilings, nonmanual override rejection, full zero reuse, incremental zero work, failed or missing jobs, fresh/global thresholds and candidate/attempt reconciliation. Actionlint 1.7.12 with ShellCheck 0.10.0, standalone ShellCheck, Bash syntax and Action pin tests passed. The existing pinned Pest adapter, impact preparation, planner, worker and history reconciliation provide execution. The fresh full mutation run is reserved for the exact published Q10 candidate. [Event and acceptance policy](CI.md#active-mutation-policy)

### Q09 Combined local verification

The guarded coverage run passed 406 PHP tests and 9,720 assertions with zero failures, errors, skips or warnings. The JUnit report contains 53 Unit, 223 Feature, 104 Integration, four Architecture and 22 Contract cases. The suite-evidence check independently found successful, nonempty Integration and Contract reports. Pest displays 97.1% line coverage. Clover records 4,811 of 4,952 executable statements covered (97.15%). Measurable type coverage is 100%. The case count matches P. The dangling-link regression adds two assertions and all five previously warning-marked mount cases now pass. Mutation impact preparation succeeded from the full coverage XML and JUnit.

The combined run passed all 137 Vitest cases across 25 files, ESLint, Prettier, Vue typing, Vite build, strict Composer validation, Pint, Larastan, the 54 tooling tests, Actionlint and ShellCheck. The Vite build still emits the optional `fontaine` optimized font fallback warning. The locked assets build and load successfully. Composer and production npm audits passed. The full npm audit exited 1 with the Critical development-only advisory and five Moderate entries. Redacted Gitleaks scanned 178 commits and found no leaks. The unmounted CIFS check refused the operation and left the underlying path empty. Native CIFS requires the hosted gate.

```sh
APP_ENV=testing php tests/Support/check-database.php
APP_ENV=testing PAO_DISABLE=1 XDEBUG_MODE=coverage php -d memory_limit=512M vendor/bin/pest --coverage --min=90 --coverage-clover=coverage/clover.xml --coverage-xml=test-results/mutation-coverage --log-junit=test-results/phpunit.xml
GITHUB_OUTPUT=/tmp/expedflow-q-suite-evidence python3 -B scripts/testing/suite-evidence.py
APP_ENV=testing composer test:types
python3 -B scripts/testing/mutation.py prepare test-results/mutation-coverage test-results/phpunit.xml test-results/mutation-impact.json
npm run test:e2e -- --workers=1
npm run test:a11y -- --workers=1
EXPEDFLOW_MEASURE_BROWSER=1 bash scripts/testing/performance.sh
bash scripts/testing/zap.sh
```

The sequential end-to-end run passed 102 cases, 34 each in Chromium, Firefox and WebKit. It exercised the production build on guarded MySQL and loopback port 8017. The local browser runtime used managed Chromium 156.0.8078.79, pinned Firefox 159.0 and WebKit 27.2. Firefox used the documented local content sandbox setting. WebKit used workspace libraries and the local host-preflight setting. The hosted jobs use the repository's browser setup.

| Compiled asset | Accepted P raw / gzip bytes | Combined Q raw / gzip bytes |
|---|---:|---:|
| Main SPA JavaScript | 105,373 / 33,339 | 104,206 / 32,959 |
| Main SPA stylesheet | 311,956 / 43,483 | 312,120 / 43,537 |
| Shared table model | 41,046 / 12,180 | 41,046 / 12,179 |
| Calendar JavaScript | 328,014 / 95,502 | 328,429 / 95,645 |
| Calendar stylesheet | 17,010 / 3,778 | 17,010 / 3,778 |

The final Vite manifest has five entries in the main eager graph. The shared table chunk and calendar JavaScript and CSS stay outside that graph. The browser observes both calendar assets on route navigation.

The separate axe run passed all 36 checks, 12 per engine. Both browser HTML reports are nonempty. The final authenticated run checks exact actor assignment and private board preferences, treats an HTTP 200 response with invalid fixture content as a run failure, and measures UTF-8 bytes for localized responses. A synthetic failure on the pinned k6 image returned exit 110 and a multilingual payload check confirmed byte counting.

| k6 workload | Requests | Throughput | Successful checks | HTTP failures | p50 / p95 / p99 |
|---|---:|---:|---:|---:|---:|
| Original welcome smoke | 50 | 9.47/s | 100 of 100 | 0 | 175 / 456 / 478 ms |
| Guarded authenticated reads | 262 | 6.48/s | 262 of 262 | 0 | 358 / 562 / 679 ms |

The welcome smoke kept its established p95 threshold below 500 ms. Its p95 was 187 ms in Q06 and 456 ms on the combined build. Authenticated case detail was the slowest operation by p95 at 576 ms, within the proposed 1,000 ms engineering target. The tag-expanded list and calendar remain the principal response payloads. The combined Chromium sample measured 646 ms server filtering, 21 ms local filtering, 61 ms pagination, 938 ms board opening, 727 ms lazy calendar navigation and 607 ms agenda switching. These are measurements from the guarded PHP development server.

Both passive ZAP plans passed on the combined build. The public JSON and HTML reports are nonempty. The scanner completed 14 fixed authenticated API requests successfully. Its sanitized report contains one site and zero alerts. A guarded cleanup query found zero remaining synthetic users, cases and ZAP test tokens. Hosted native CIFS, the independent CodeQL inventory and a passing full npm gate remain acceptance requirements.

### Q10 Evidence and handoff

The accepted Phase P tree remains the branch baseline. Through Q10, the diff preserved the canonical API document, routes, permission catalog, database migrations, manifests, locks, action pins and deployment configuration. The substantive application changes are shared frontend validation, CSP-compatible form controls and mount and file-entry warning handling. The committed evidence and regressions cover R01–R12. R10 native CIFS requires the hosted job. The Q10 full npm audit failure and independent CodeQL inventory were open R12 acceptance items at publication. Q11 resolved that specific advisory. The [Q results](CI.md#phase-q-results-and-december-incident) confirm native CIFS, the 4,876-entry full run, incremental PR reuse and post-merge success. Independent CodeQL inventory review remains open. [Exact hosted candidate checks](CI.md#phase-q-exact-candidate-handoff) · [Open security evidence](SECURITY.md#phase-q-security-review)

## Q.1 local validation

13 December 2026 candidate, pending hosted validation. PHP 8.4.28 with Xdebug 3.4.5, Composer 2.11.2 (CI pin verified against the published checksum), Node 24.22.3 and npm 11.19.1. Source the Codex runtime before each shell and select the CI Composer version. Use the restricted loopback MySQL test service and a writable npm cache.

Run `composer validate --strict`, `composer install --no-interaction`, `npm ci`, the [audits](SECURITY.md#q1-dependency-review), `bash scripts/testing/secrets.sh`, `composer lint`, `composer analyse`, `python3 -B -m unittest discover -s scripts/testing -p 'test_*.py'`, Actionlint and ShellCheck. Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build`. Use the [guarded Q09 sequence](#q09-combined-local-verification) with a fresh suite evidence file and loopback port 8017. Require the hosted native CIFS job even when the unmounted guard passes.

Focused checks passed 80 backend cases (6,244 assertions), then 19 authorization and audit cases (217 assertions) and 100% measurable types after the maintenance updates. The initial npm security update passed all 137 Vitest cases and preserved the original production manifest.

The consolidated frozen installs, strict validation, audits at their required thresholds, Pint, Larastan, 54 tooling regressions, Actionlint and ShellCheck passed. The redacted history scan through `e6b760d` found no leaks in 186 commits. The missing-mount guard rejected access and left the underlying path empty. This environment lacks sudo and mount.cifs.

The guard verified the restricted `expedflow_test` database on loopback port 33307. Pest passed 406 tests with 9,720 assertions, zero failures, errors or skips and 97.1% displayed line coverage. The JUnit verifier confirmed 104 Integration and 22 Contract tests including lifecycle, concurrent writes and v1 route and permission parity. Type coverage was 100% and mutation impact preparation succeeded. This matches the Q test and coverage totals. Impact preparation does not measure mutations.

ESLint, Prettier, strict Vue typing, 137 Vitest cases in 25 files and the Vite build passed. Vite reported the existing optional fontaine fallback warning and plugin timing diagnostics. The manifest still has five eager nodes. Main JS (104,206 bytes), lazy shared table (41,046), lazy calendar JS (328,429) and calendar CSS (17,010) match Q in raw size. The main stylesheet grew by 1,294 bytes to 313,414 after AdminLTE maintenance.

Playwright ran one worker on loopback with managed Chromium 156.0.8078.79, Firefox 159.0 and WebKit 27.2. The local browser processes used a writable profile directory outside the shell sandbox after Firefox could not map its user namespace. Workspace libraries satisfied WebKit dependencies. Local page creation was checked directly because the host library cache missed these libraries (`PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1` for the local harness only).

The first run passed 93 of 102 E2E cases and 35 of 36 axe checks. Nine WebKit scenarios and one Firefox keyboard check timed out. Focused reruns passed all ten with the original assertions and deadlines, PHP CLI OPcache enabled and one software rendering thread (`WEBKIT_SKIA_ENABLE_CPU_RENDERING=1 WEBKIT_SKIA_CPU_PAINTING_THREADS=1 LP_NUM_THREADS=1`). The combined counts match Q. Both full reports were nonempty. Hosted browser runs still use the standard CI environment.

Both passive ZAP scopes passed. The public report contained two informational entries and the existing root CSRF cookie exception (10010, confidence zero). The authenticated plan completed 14 reads with zero alerts. No filters changed.

The uncached PHP CLI smoke run exited 99 at p95 721 ms (25 requests, 50 checks passed, no HTTP failures), stopping before authenticated traffic. With CLI OPcache enabled on the same PHP runtime, the unmodified performance script passed both workloads. Smoke p95 was 182 ms (96 requests, 192 checks). Authenticated p95 was 517 ms (358 requests and checks), with cases slowest at 692 ms p95. Neither workload had HTTP failures. Chromium loaded both lazy calendar assets. Month navigation took 2,459 ms and agenda switching 1,402 ms in this sample, slower than Q. Local timings depend on runtime and host load. Require independent hosted results at the unchanged thresholds.

### Q.1 mutation efficiency regression additions

On 14 December 2026 all 69 CI tooling tests passed in the stabilized environment. Actionlint 1.7.12, ShellCheck 0.10.0 and Bash syntax checks passed. Reproduce the checks from the repository root.

```bash
python3 -B -m unittest discover -s scripts/testing -p 'test_*.py'
actionlint
shellcheck scripts/testing/*.sh scripts/testing/smb/*.sh
bash -n scripts/testing/quality-gate.sh
```

The tests cover 4, 8 and 16 workers, timing hint precedence and identity, the 25-minute preparation guard, schedule and dispatch policy, fresh and global score checks and [selective recovery](CI.md#selective-mutation-recovery). Recovery tests simulate GitHub job and artifact metadata, ZIP files and log receipts. They cover failed and cancelled jobs, partial and complete recovery, a single remaining download, repeated attempts, changed inputs, tampering, duplicate and incomplete evidence, fork isolation and infrastructure failures.

A local full planner run without remote history generated 4,876 mutations across 137 files and assigned all 4,876 to 16 workers with zero reuse. This checked planning only. Application inputs were unchanged, so the earlier application results above were retained. Exact-candidate hosted measurement and live recovery behavior remain unverified.

### Q.1 retry gate regression results

On 14 December 2026 the full tooling suite above passed all 77 tests after the [retry gate correction](CI.md#q1-retry-incident-and-corrected-gate). Actionlint 1.7.12, ShellCheck 0.10.0, Bash syntax checks across the testing and SMB scripts, Markdown link checks and Git diff checks passed. The local planner generated 4,876 distinct mutations in 137 files, scheduled 16 workers with zero historical reuse and reproduced the file and execution digests after reading the plan back. No application inputs changed. Line coverage, measurable type coverage and mutation retain their 90%, 100% and 80% minima.

The source lookup was also exercised locally against the job IDs, runner IDs and timestamps from the three attempts of run `49233911960`. It resolved the backend checks, planner, sampled worker and aggregate to attempt 1 and E2E to attempt 2. The failed gate log was unavailable from this environment. Regression fixtures simulate log receipts, ZIP artifacts and the 4,265 detections out of 4,876 outcomes. They exercise mixed producer attempts, failed and cancelled jobs, changed checksums, invalid execution times, unauthorized runs, missing evidence, coverage retention and single-worker retry against an older plan. These local checks do not establish hosted acceptance or a new mutation score.
