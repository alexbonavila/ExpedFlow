# Architecture

## Model

An API-first modular Laravel monolith with one installation per company. A single repository and deployment retain a logical separation between frontend and backend. Companies do not share a database, and the application uses no distributed services.

```mermaid
flowchart TD
    W[Vue + AdminLTE] -->|HTTPS session and CSRF| A[Laravel API v1]
    M[Future Android app] -->|HTTPS Sanctum token| A
    A --> P[Policies, permissions and validation]
    P --> D[Business actions and Eloquent]
    D --> B[(MySQL)]
    D --> S[Laravel Storage disk / Samba mount]
    A --> E[SMTP password recovery]
```

## Stack and dependencies

| Layer | Decision / proposal |
|---|---|
| Server | Apache, PHP and MySQL with a traditional installation |
| Backend | Stable, supported Laravel. Select its exact version in A, with compatible PHP and official extensions |
| Identity | Laravel 13.44.1 supplies sessions, validation and the password broker. Sanctum 4.5.0 supplies stateful SPA support and personal access tokens |
| Roles | Spatie Laravel Permission 8.5.1 supplies the reserved web guard `admin` role and effective permission names |
| Audit | Spatie Laravel Activitylog 5.1.5 supplies polymorphic actor and subject references, attribute changes and timestamped audit entries |
| Frontend | Vue 3, strict TypeScript and Vite. Phase L evaluates and integrates AdminLTE and the SPA routing and localization dependencies |
| UI | Evaluate drag-and-drop, calendar and table libraries when implementing their respective features |
| API | REST JSON v1 with OpenAPI. Scramble is a candidate |
| Tests/CI | Pest/PHPUnit, Vitest, Playwright and GitHub Actions. See TESTING and CI |

Install a package only when it is justified. Check actual compatibility, supported versions, maintenance, vulnerabilities, dependencies and cost. Record exact versions and lockfiles. Verify the Vue variant of AdminLTE in L before relying on any particular version's stability. Limit B frontend work to infrastructure and a minimal page for verifying the test harness.

The Phase C packages support Laravel 13. Activitylog requires PHP 8.4, the runtime already pinned in CI. Permission and Activitylog share the locked Laravel Package Tools 1.93.3 dependency. Activitylog supplies the audit persistence model and structured changes. Phase J will define the business events and retention operation.

## Phase L frontend foundation

Phase L starts on `feat/frontend-l` from protected `main` at `45ec87c79db76df0c09729f77591a9d3c019d8d5`. The checkout was clean and no pull request or published Phase L branch existed. GitHub requires a pull request and a current `quality-gate` for integration. The 12 core jobs and the gate passed on the merged K SHA. The K pull request passed its incremental mutation jobs on its own head. The J scheduled full run covered a different SHA. A manual incremental run was dispatched once on the exact K baseline with a maximum of eight workers for mutation, k6 and passive ZAP. It passed in 9m 32s. [K main core](https://github.com/alexbonavila/ExpedFlow/actions/runs/46257325789) · [K pull request CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46197953594) · [J scheduled CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46253073031) · [K extended CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46272605066)

The lockfile resolves Vue 3.5.46, TypeScript 6.0.3, Vite 8.3.8, the Vue Vite plugin 6.0.11 and the Laravel Vite plugin 3.2.1. ESLint 10.15.0, Prettier 3.10.1 and `vue-tsc` 3.3.14 check the frontend. Vitest 5.1.2 and Vue Test Utils 2.6.0 run component tests in jsdom. Playwright 1.65.1 runs Chromium, Firefox and WebKit with `@axe-core/playwright` 4.14.1. The Blade SPA and the testing-only `/_phase-b` entry have separate Vite inputs. Baseline `npm run typecheck`, `npm test` (one test), `npm run build` and `npm audit --audit-level=high` passed. The build reported the existing optional font fallback warning, and the audit reported five existing moderate issues in the test tooling dependency tree.

| Locked dependency | Compatibility and rationale |
|---|---|
| `admin-lte@4.10.2` | Registry `latest`, MIT, Node 20 or later. Import its compiled CSS into the SPA bundle. Vue owns interactive behavior. AdminLTE 3 would add a jQuery runtime. |
| `bootstrap@5.3.9` | MIT and satisfies AdminLTE's `^5.3.8` peer. AdminLTE's compiled styles already include Bootstrap. The SPA imports the stylesheet once and leaves Bootstrap JavaScript out of the browser bundle. |
| `vue-router@4.6.5` | Maintained v4 release, MIT, Vue `^3.5.0`. Supports HTML5 history and guards. v5 adds route generation and dependencies outside this phase's needs. |
| `vue-i18n@11.4.24` | Registry `latest`, MIT, Node 22 or later, Vue `^3.0.0`. Supplies typed catalogs and Composition API localization. |

The registry advisory endpoint reported no advisories for the four proposed versions and their checked Bootstrap and Intlify peers and direct runtime requirements. The owner approved these exact versions and their required transitive dependencies. The lockfile keeps all previously resolved package versions. Vue I18n 11.4.24 refers to a missing Vue declaration in its missing-message callback. A type-only re-export supplies the existing Vue instance type used by the callback and preserves strict checking and the original runtime imports. The transport uses native `fetch`, and the session uses a shared Vue reactive store. The existing package set has no HTTP client or application store. Fetch and Vue avoid additional Axios and Pinia dependencies.

- The Blade shell serves explicit public routes and the `/app` UI namespace. Vue Router manages browser history and displays its not-found page when the UI namespace returns 404. Laravel retains API, Sanctum, health, assets and testing routes.
- The typed client covers the six consumed identity operations and the native CSRF preflight. It sends same-origin cookies, the current language and the decoded XSRF cookie for writes. Localized feedback uses stable response codes and field names. Ambiguous writes require an explicit user retry.
- Route guards share the pending identity lookup. Definitive invalidation clears session state and protects the home route. The browser can return only to the implemented application home. UI capabilities read effective permissions from `/me`. Server authorization controls access to API operations.
- The installation locale and an optional anonymous browser preference initialize localization. Authenticated changes go through `PATCH /me/locale` and update the interface after confirmation. The browser discards reset credentials when the reset view is closed or the credentials are used.
- The shell and shared auth layout use semantic landmarks, visible keyboard focus, and associated form errors. The application has no date displays in this phase. Future screens must preserve civil date and optional-time values and distinguish midnight from a missing time.

## Laravel organization

- `routes/api.php` contains versioned endpoints grouped by resource and middleware.
- `app/Models` contains Eloquent models, relationships, casts and simple scopes.
- `app/Http/Controllers/Api/V1` adapts HTTP requests without complex logic.
- `app/Http/Requests` handles authorization and validation according to convention. `app/Http/Resources` defines explicit JSON representations.
- `app/Policies` handles permissions and access. Spatie manages the permission catalog and assignments.
- `app/Actions` or specific services handle multi-entity operations, numbering, creation from templates, moves, deletion and restoration, and Samba copies. Add these only when actual logic justifies them.
- `app/Console/Commands` handles administrative initialization, cleanup and necessary operational tasks with the Laravel scheduler.
- `database` contains migrations, factories and seeders. `lang/es`, `lang/ca` and `lang/en` contain translations. `resources/js` contains the SPA, components, views and API client.

Avoid generic repositories over Eloquent, buses, CQRS, Event Sourcing and ceremonial layers. Use transactions for invariants spanning multiple tables, write efficient queries and emit events only when they add value. Inject dependencies through constructors or methods. Use interfaces at real boundaries such as storage when they make testing easier without duplicating Storage. Keep models independent of HTTP and Vue.

## Identity and access

Prefer a same-origin SPA and API with secure session cookies, CSRF and stateful Sanctum. Android uses revocable tokens. Check permissions on every endpoint and enforce Policies regardless of token abilities. The administrator role allows sensitive management and permanent deletion. Additional roles must respect administrative restrictions. Initialize the administrator through a controlled command separate from application startup.

## Consistency and concurrency

Use MySQL/InnoDB, foreign keys, constraints and indexes. Allocate annual numbers within a transaction using a locked sequence row. Do not use `MAX()+1`. Keep Kanban moves atomic and distinguish global status, personal ordering and visibility. Restore only tasks deleted by the case deletion operation. Audit changes with an explicit actor and field differences, including asynchronous work where applicable.

## Samba

The operating system manages the SMB mount. Laravel Filesystem uses a configured root outside `public/`. Verify the mount itself because its directory can exist while it is unmounted. Prevent local disk fallback and use least privilege. Copy templates recursively and stream uploads. The proposal is to persist the original relative path and minimal provisioning indicators, retain the MySQL case when the external operation fails, and record an incident with an idempotent retry. MySQL and Samba do not share a distributed transaction. Design partial-failure recovery in I. Keep Samba contents intact and withhold paths and listings from clients. Report incidents separately from successful operations.

## Deployment

Use `public/` as the Apache document root, HTTPS, private `.env` configuration, `APP_DEBUG=false`, a cron-driven scheduler and corporate SMTP. Clients may need internal network or VPN access depending on the company. The company is responsible for MySQL, configuration and Samba backups and restoration. Document the requirements and upgrade procedure. CI builds and validates code and artifacts. Automatic deployment to user servers is out of scope.

## Phase D identity implementation

Laravel's native guards, session middleware, Sanctum, password broker and notification facilities supply the required flows without an additional package. The API passes credential mutations through the locked account row and uses an inline Laravel Gate for the administration boundary. Phase E adds the required explicit permission to that boundary. Recovery jobs use the existing encrypted database queue and send mail through configured SMTP with a trusted origin. Fortify adds no required mechanism for the selected endpoints. The existing welcome and test pages remain the available UI.

## Phase E policy boundaries

The administration routes use an inline Laravel Gate backed by the fixed web permission catalog. Spatie manages the roles and pivots. Its automatic Gate interception is disabled so that stored names cannot answer arbitrary policy abilities. The domain policies are discovered by Laravel from model names. The following are authorization calls for later endpoints and services.

| Operation | Gate arguments and context |
|---|---|
| Cases | Pass `Expedient::class` for collection and creation actions and an `Expedient` for record actions. Authorized access covers all cases. Apply the date, sequence, type and relation rules in the domain service. |
| Tasks | Pass `[Task::class, $expedient]` for collection and creation actions. Pass `[$task, $expedient]` for record actions. The policies enforce the declared case, its active state and visibility. |
| Comments and checklists | Pass the declared task and case along with the child for record actions. A comment author's identity does not restrict authorized edits. Checklist creation, mutation and ordering use `manage` on `[TaskChecklistItem::class, $task, $expedient]`, including the item for existing records. |
| Task templates | Pass the declared type with the template or its class for creation and list actions. `manageChecklist` takes the template, type and existing item when one is targeted. |
| Personal Kanban preferences | Pass `[ExpedientUserPreference::class, $expedient, $owner]` to `manage` and include the existing preference when present. Global case status mutation uses the case update policy. |
| Calendar | Pass `[$task, $expedient, $owner]` to `calendar`. Apply the equivalent assigned, active and dated predicates to collection queries. |
| Catalogs and incidents | Use the explicitly defined catalog and incident Gates with keys from the matrix. Return safe incident fields in I. |
| Uploads and tags | Check `upload` or `associateTags` on an accessible active case. Enforce storage and relationship invariants in the corresponding future service. |

Query current models in the specified parent scope and recheck contextual decisions at the service's locked write boundary. The preloaded model arguments identify the record, parent and owner. Phase E adds policies and tests without exposing unfinished routes.

### Trash, restoration and physical removal

Cases, tasks and task comments bind separate `delete`, `restore`, `forceDelete`, `viewAnyTrash` and `viewTrash` actions. Trash access requires a restore grant or the explicit administrator force-delete grant. Force deletion accepts a trashed record only. Task and comment actions use the declared active parent hierarchy and its access checks. To restore a case, F must select only trashed tasks carrying its `deleted_by_expedient` marker and authorize them with `restoreCascadeTask` on `[$expedient, $task]`. An independently deleted task stays in trash. G must reject independent restoration of a task bearing the cascade marker and hide children of inactive parents from ordinary queries. Restore order, cascades, locking and the physical writes belong to F/G. No operation deletes Samba data.

The catalog policy occupies the physical `delete` boundary for clients, types, statuses and tags. References to a client in either case role, to a type through a case or template, or to a status through a case or task block removal, including references from trash. H must retain the database's foreign-key enforcement and handle conflicts if references change after a policy decision. Tags and templates use their declared dependent-row cascades. Catalogs, templates and checklist items have no trash operations. Accounts retain disable/enable lifecycle only.

## Phase F shared boundaries for G, H and I

The existing `routes/api.php` Sanctum group loads `routes/expedients.php`. Client routes and the read-only type and status registrations remain in `routes/api.php`. Coordinate edits in these two files and the shared API, database, security and architecture documentation when the owner opens the next phases.

| Consumer | Contract |
|---|---|
| All domain writers | Call `App\Support\BusinessWrite::run(Request $request, PermissionKey $permission, Closure $operation): mixed`. The callback receives a freshly authorized `User` and runs in the guarded transaction. Take locks in the documented database order and keep external I/O outside. |
| G | Use `App\Support\ExpedientLifecycle::lockParent(int $id, bool $trashed = false): Expedient` inside the transaction. Regular child changes require the default active scope. Lock task rows after the parent. On reads, query active cases and their scoped children before applying the existing task policies. Follow the active-position uniqueness and collision rules in DATABASE.md. The case-level `delete(User $actor, int $id): void`, `restore(User $actor, int $id): Expedient` and `forceDelete(User $actor, int $id): void` methods own cascade state. |
| H | The lookup responses are `ExpedientTypeResource` and `StatusResource`. `App\Support\CaseOrdering::lockStatuses(int ...$ids): void` and `appendTo(int $statusId): int` serialize case positions with the established write guard. Call `App\Support\ExpedientWriter::update(User $actor, int $id, array $input): Expedient` for validated case fields and status changes. Personal ordering reconciles stale or missing entries from base position and ID while retaining each user's hidden flag. For operations across cases, lock case IDs in sorted order before statuses. Catalog-only removal uses the FK and the catalog policy without taking case locks after a status lock. |
| I | `App\Support\ExpedientWriter::create(User $actor, array $input): Expedient` returns the case within its write transaction. Once the outer `BusinessWrite` returns to the HTTP entry point, the committed case ID, immutable assigned code, name and type are available. Start storage provisioning after commit, and use that same identity for retries. Keep `samba_relative_path` private, retain incident code snapshots and exclude storage deletion from case removal. Define partial-success and recovery in I. |
| J | The write boundary knows the actual actor and case ID. Later auditing must record appropriate business diffs and relationship changes without secrets. Define event policy, retention and audit visibility in J. |

Template copying, when H adds it, must persist its database rows inside the same creation transaction as the case and number. G/H/I may proceed together only after owner acceptance of F. Before their integration, jointly verify parent deletion versus task creation or modification, restore collisions and markers, shared status lock ordering, preference preservation and post-commit storage failures without renumbering.

## Phase G audit handoff

Comment writes run in `TaskCommentController` inside `BusinessWrite`. Phase J can record the fresh actor, action, task and comment IDs, original author ID and the authorized change inside that transaction. Capture old values before applying a change and record actual changed fields, keeping the original author on every update and deletion. Centralized recording and retention are pending Phase J.

## Phase G integration with H and I

Phase H's opt-in template copy supplies an explicit initial task status and creates ordered tasks in the newly inserted case. Those rows immediately use the same Phase G resources, policies and active-position constraint as manually created tasks. Task and checklist copies have independent IDs and remain available after changes to their source templates.

I owns storage provisioning and incident behavior. Task transactions contain only database changes and return responses after commit. The authenticated API group includes both the G task and H catalog routes. Phase I still requires its own storage and lifecycle integration verification.

## Phase H catalogs and personal Kanban

Phase H starts from the owner-accepted Phase F integration at `6dae36bf2b374f4c1b125b1fe1537eecfc428a9b`. Its routes are included in the existing authenticated and active-identity group through `routes/catalogs.php`. Phase F retains the existing type and status list routes and their resource projections. H owns catalog mutations, type-scoped template blueprints, tags and case associations, and personal case Kanban preferences. G owns ordinary tasks and their shared order. I owns storage provisioning after the case transaction returns.

Every H HTTP mutation runs inside `BusinessWrite` and uses its freshly authorized actor. Parent scopes and composite grants are checked before dependent reads and rechecked in the transaction. H routes use strict JSON field validation and the existing localized error response. New behavior is registered only when implemented.

`ExpedientWriter::create` locks both explicit statuses in one ascending acquisition and calls `TemplateCopier` within the existing creation transaction. Ordered templates and checklist items become independent, newly numbered tasks and incomplete checklist items. The new tasks have no schedule or assignees. The case, annual number and all copies commit together. G uses the existing task schema and active-position constraint. I can provision storage after the HTTP write returns and reuse the same case identity on retries.

## Phase I storage identity

The Phase I adapter has dedicated settings in `config/samba.php`. Installation config identifies the exact private Linux CIFS mountpoint and expected UNC source. The template and case roots are separate, relative, case-insensitively disjoint subtrees. The installation provisions both roots. The last two digits of the assigned case code select the template directory, including on retries after type changes.

The case intent keeps the original relative path. Its folder name begins with the nine-digit code and a single space. The name portion uses NFC Unicode, replaces unsafe characters with underscores and trims trailing dots and spaces. It is truncated on a UTF-8 boundary to fit a 255-byte component, with an underscore for an empty result. A malformed case-root setting reserves the canonical default path in MySQL while storage operations fail configuration validation. Correcting that configuration must agree with the reserved path. Case names in MySQL retain their business value.

The adapter will claim only a directory it creates. Private signed markers bind ownership, template revision and verified completion to the case identity and installation. A preexisting unclaimed directory, including one left by a crash after directory creation and before the claim is recorded, requires operator review.

I serializes each case's provisioning, retry and upload with a nonblocking kernel lock. The private local lock directory must be shared by all PHP workers for an installation on the same Linux host. Use one storage-writing host per database and share. The bounded lock slots can occasionally make unrelated requests briefly contend. The lock has no expiring lease and closes on process exit.

The storage operation performs a fresh authorization and active-case check under short database locks before I/O and before confirming success. Already admitted operations can write while a case or credential is being revoked. The final check withholds confirmation when access changes. Lifecycle operations leave share contents untouched.

Legacy cases with no reference receive one during explicit retry, using their current name and immutable code suffix. A retry checks signed ownership, compares any partial files to the original template revision and fills missing items only. Completion is reserved in MySQL before writing its signed marker. Losing a previously ready directory, seeing a differing partial file or encountering unclaimed content requires operator review. A verified ready retry leaves documents alone even when the template has changed.

## Phase J audit recording

Explicit recording at authorized write boundaries uses Spatie Activitylog 5.1.5 on the caller's MySQL connection. The recorder uses typed event and subject keys, allowlisted fields, database timestamps and a server-generated operation UUID. Transactional inserts share the domain transaction and its retry policy. Database insert failures roll back the domain write and use a sanitized exception. The UUID survives transaction retries and correlates template copies, cascades and a successful initial storage provision with the case operation.

The authenticated actor and administrative target are separate. A verified recovery uses the affected account with the `password_recovery` origin. CLI initialization uses a system actor with the `bootstrap` origin. Deleted models retain numeric IDs in audit history. Comment events capture the original author separately from the actor.

The storage adapter reports a new operation only after it confirms the external change. The application records it in a separate short transaction after the I/O. A verification-only ready retry skips the insert. If post-transfer authorization changes, the original Phase I response and incident behavior still apply and the storage audit reflects the confirmed external change. If the audit insert fails, the API keeps the outcome it already determined. The application attempts a safe operational diagnostic and a separate `storage_audit_unrecorded` incident. A crash between confirmation and the insert can leave a gap. Operators can investigate the incident and storage state using the approved operational procedures. Any later upload remains subject to the existing collision checks.

## Phase M administration boundary

Phase M adds named SPA entry points for users, roles, shared statuses, task templates and read-only audit. Each new entry requires an explicit Laravel view route above the namespace's 404 fallback. The shell contains no protected data. Vue checks effective permissions from `/me` before mounting a protected screen. The v1 API remains the authority for operation grants, reserved role membership and resource scope.

| Surface | Read, payload and status | Write, payload and status |
| --- | --- | --- |
| Users | `users.manage` · GET collection (q, sort, direction, active) or account · 200 | Same grant · POST name/email/password and optional locale · 201. PATCH partial profile or confirmed password, POST enable/disable · 200. |
| Roles and permissions | `roles.manage` · GET collection, role or localized permission catalog · 200 | Same grant · POST name and permission keys · 201. PATCH name, DELETE custom role, PUT complete permission keys · 200. |
| User membership | `roles.assign` · GET assigned roles and effective keys · 200 | Same grant · PUT complete `role_ids` · 200. Role options independently require `roles.manage`. |
| Shared statuses | `statuses.view` · GET collection or item · 200 | `statuses.manage` · POST name · 201. PATCH name, DELETE item, PUT complete `status_ids` · 200. |
| Type selector | `expedient-types.view` · GET catalog of names and two ASCII digit codes · 200 | Outside M. |
| Templates and checklists | Type view and `task-templates.view` · GET scoped lists or details · 200 | Type view and `task-templates.manage` · POST name and optional nullable template description · 201. PATCH, DELETE, PUT complete `template_ids` or `item_ids` · 200. |
| Audit | `audit.view` · GET bounded UTC dates and optional event, category, actor, subject or case filters, or GET detail · 200 | Read-only. |

The permission catalog identifies the eight keys that `PermissionKey::restricted()` and `RoleManagement::synchronize()` retain on the reserved administrator and prohibit on other roles. They are `users.manage`, `roles.manage`, `roles.assign`, `statuses.manage`, `expedients.force-delete`, `tasks.force-delete`, `task-comments.force-delete` and `audit.view`. The API enforces self-disable, self-demotion, last active administrator, assigned-role deletion, referenced-status deletion and stale order membership protections.

The real browser tests need guarded synthetic administrator, ordinary and delegated identities. Extend the existing loopback-only fixture for role setup and owned test records. Continue passing credentials through stdin and preserving seeded system grants. Type and tag CRUD remain in N. Advanced lists and CSV remain in P.

The explicit shell paths are `/app/administration/users`, `/app/administration/roles`, `/app/administration/statuses`, `/app/templates` and `/app/administration/audit`. Vue loads the five route components on demand and retains a recognized internal destination across sign-in. The same native API client enforces HTTP status and response shape, scopes catalog records to their parents, and applies the existing cookie and CSRF policy.

Administration lists use server filtering where specified and paginate complete results locally. The shared ordering controls stage a complete ordered list and confirm it only after the API accepts it. Blueprint editors preserve nullable descriptions and isolate each checklist to its type and template. Audit consumes UTC civil date filters and displays the server's redacted field changes, actor and subject references, and operation ID as text.

## M10 shared frontend architecture

`theme.css` loads authored SPA styles after AdminLTE, which supplies Bootstrap. The stylesheet modules separate tokens, shell and authentication layout, controls, content and accessibility. Existing Bootstrap button classes use shared accessible foreground and background pairs and visible keyboard focus. Button state changes apply their color pair together. Bootstrap utilities continue to handle standard layout and spacing.

`FormField` owns label and validation associations. `TextField` forwards the string model and native input attributes. `FormActions` composes the existing `SubmitButton` with the shared cancel action. `RecordTable` provides a named, keyboard-accessible scrolling region, caption, header and body slots. The existing pagination and confirmation components keep their interfaces. `RequestFeedback` accepts an optional `empty` state alongside loading, success and errors.

`useFieldErrors` handles stable validation keys and retains its earlier administration export. `useSubmission` shares the public recovery form submission lifecycle. `watchForbidden` shares the synchronous protected-data clearing listener across administration views. Existing read and write composable signatures, native transport, session injection, permission checks, locale IDs and payload types remain compatible with M02.

### Phase N integration

Phase N registers explicit Laravel shell routes and lazy Vue screens for client, case type and tag catalogs, active cases, case creation and editing, case trash and read-only incidents. The shell serves recognized deep links and returns HTTP 404 for unknown application paths. Sign-in retains recognized internal destinations. Route and action availability use effective permissions from `/me`, including a direct creation entry for users who can create cases without access to the list. The v1 API enforces authorization and resource scope. Case views clear protected state on account, scope and permission changes and respond to 401 and 403 through the shared request lifecycle.

The case modules reuse the shared forms, table, pagination, confirmation, feedback and request composables. Domain-specific validation, lifecycle, storage and CSV logic stays in the case modules. The native API client also handles multipart bodies and decodes documented storage retry outcomes, preserving the shared cookie, CSRF, locale, cancellation and error handling. Case screens use the central style modules and Bootstrap utilities. The shared danger button and content link states use existing tokens. Named confirmation and storage regions use the same localized text as their visible headings or prompts for the pinned Firefox build. Spanish, Catalan and English share the same message keys.

Case lists filter and sort through v1, paginate complete responses locally and export all authorized filtered rows as an eight-column localized CSV with UTC timestamps and spreadsheet formula protection. Case creation asks for an explicit status and offers a separate opt-in template copy, subject to effective permissions. Editing submits changed fields and tag replacement is a separate operation. Storage results distinguish a committed case from folder provisioning and upload status. Storage retry targets the existing case, and upload requires confirmation from the API. Trash actions follow the existing cascade and restoration contracts. Permanent case removal leaves files intact.

## Phase O board and task boundaries

Phase O starts from the accepted Phase N merge `9abbf9e923c1c928563f668c85d46737176f0969` and tree `3fa6a9aa67fe60cccd4ac12c7266800b6b691119`. The protected-main workflow passed in attempt 1. [Baseline CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46467120072)

| Surface | Effective grants and scope |
|---|---|
| Case board and private preferences | `expedients.view` and `kanban.manage`. Moving across statuses also requires `expedients.update`. |
| Shared task board and task detail | Active case and `expedients.view` plus `tasks.view`. Empty catalog columns require `statuses.view`. |
| Task creation | Active case and `expedients.view` plus `tasks.create`. Status options require `statuses.view`. |
| Task changes | Task read grants plus the relevant `tasks.update`, `tasks.reorder`, `tasks.assign` or `tasks.delete` grant. Status edits require update and reorder. |
| Task trash | Task read grants and either `tasks.restore` or restricted `tasks.force-delete`. Each action requires its own grant. |
| Comments | Task read grants and the matching `task-comments.*` write grant. Trash also requires restore or restricted force-delete. |
| Checklist | Task read grants. Creation, editing, completion, deletion and ordering require `task-checklists.manage`. |

The existing task and comment trash policies enforce the restore-or-purge requirement beyond the base permissions listed in OpenAPI metadata. Use the policies as the capability boundary.

The board shell shares drag and native move controls. Both produce a record ID, status ID and visible insertion gap. The case command converts that gap into a one-based server position against the complete destination order after removing the moving card. A gap before a visible card anchors to that card, and the last gap appends after trailing hidden cards. The task command uses the complete shared column. SortableJS restores the original DOM placement before Vue applies authoritative state. Session scope and pending writes gate both input methods.

The task detail route uses the name `task-detail` at `/app/tasks/:taskId`. Phase P can link by task ID. Test coverage will separate pure rank and permission checks from real two-session browser persistence, pointer drag and accessible movement on the three required engines.

The implementation shares `KanbanBoard`, `BoardColumn`, and `useSortable` across the case and task boards. The adapter uses SortableJS 1.15.7 directly with `@types/sortablejs` 1.15.9. Both are MIT-licensed npm packages pinned with registry integrity hashes. The existing dependency entries match the Phase N lockfile. Sortable's pointer fallback gives the three engines the same drop lifecycle, including empty-column targets. The adapter isolates groups by mounted board and restores the Vue-rendered DOM before passing one move intent to the controller. Native destination and position selects use the same controller. A successful move or visibility change rereads the board and restores focus to its heading. [SortableJS release](https://github.com/SortableJS/Sortable/releases/tag/1.15.7) · [Type declarations](https://www.npmjs.com/package/@types/sortablejs/v/1.15.9)

The SPA uses its existing request transport for board, task, assignment, comment and checklist calls. Each controller scopes requests to the current account grants and record. Failed authorization clears protected data. A stale ordering or uncertain write requires an authoritative read and a new user action. The case board keeps hidden cards in the canonical order and provides a separate reveal list. Task moves use shared destination positions, and tasks remain visible regardless of assignees.

Phase P can link with `{ name: 'task-detail', params: { taskId } }`. The task ID is globally unique and the active task projection supplies its parent case ID. The route requires both case and task view permissions. The schedule is a nullable civil date and nullable clock time. A date without a time is all-day, and midnight is a timed task. The task frontend stores no duration and makes no time-zone conversion.

The independent Phase P calendar defines a task-location callback. After it synchronizes with accepted Phase O, pass the named route above to that callback and retain the exact dependency pins from each branch when reconciling the lockfile. Phase O leaves the calendar and advanced table modules on their own branch.

## Phase P calendar and table design

Phase P starts from the accepted Phase N merge `9abbf9e923c1c928563f668c85d46737176f0969` (tree `3fa6a9aa67fe60cccd4ac12c7266800b6b691119`). The exact Phase N candidate and protected-main workflows passed their required quality gates on attempt 1. Phase P can develop its calendar module and table screens independently. Production calendar registration and task navigation depend on the owner-approved Phase O merge and its exact candidate quality gate.

The read-only calendar uses `GET /api/v1/calendar/tasks` with all three grants: `expedients.view`, `tasks.view`, and `calendar.view`. The API returns active dated assignments for the signed-in account in active cases. It uses inclusive civil dates and ignores the user's board visibility preference. The calendar adapter requests the whole visible interval, subtracting a calendar day from the exclusive end. Month, week, day and agenda present the same validated civil schedule on a floating UTC rendering axis. Null time is all-day and midnight is timed. Event inputs omit an end, and the view never writes a schedule. The UI uses the browser's local civil date for Today. Scoped requests abort and clear data when the account, grants or visible interval changes. Navigation will target the existing case detail and the accepted Phase O named task route.

| Surface | Server criteria and access | Local controls and CSV columns |
| --- | --- | --- |
| Active cases | Literal query, type, status, requester, represented and authorized tag membership. Requires `expedients.view`. | Search, sort and pagination. CSV preserves code, name, type, requester, represented, status, created and updated. |
| Case trash | Separate authorized lifecycle scope and case criteria. | Search, sort and pagination. |
| Clients | Literal name query and independent view and manage grants. | Search, sort and pagination. CSV includes name. |
| Case types | Literal name/code query and independent view and manage grants. | Search, sort and pagination. CSV includes code and name. |
| Tags | Literal name query and independent view and manage grants. | Search, sort and pagination. CSV includes name and color. |
| Managed users | Literal name/email query, active state and restricted `users.manage`. | Search, sort and pagination. CSV includes name, email, locale and active state. |
| Roles | Restricted `roles.manage` with separate assignment permissions. | Search, sort and pagination. CSV includes role name. |
| Incidents and audit | Exact incident criteria and bounded audit criteria, with existing read grants and server ordering. | Shared presentation and local pagination. |

The TanStack v9 model works on the complete authorized response to the applied server criteria. Local search examines displayed fields and keeps literal server queries separate. Sort headers override response order only when explicitly activated, and pagination follows filtering and sorting. Ordered status lists, templates, checklists and boards retain their domain order. The shared CSV serializer consumes only explicit column accessors and uses all filtered, sorted rows before pagination. It neutralizes formula-leading cells, quotes all values, preserves code bytes and writes UTF-8 with a BOM and CRLF line endings.

Exact registry metadata confirms MIT licensing for `@fullcalendar/vue3@7.1.5`, `temporal-polyfill@1.0.9` and `@tanstack/vue-table@9.3.1`. FullCalendar's published Vue and Temporal peer ranges are `^3.0.11` and `^1.0.7`. TanStack requires Vue `>=3.2` and Node `>=20`. Installation verification checks registry integrity against the lockfile, frozen dependency resolution, audit outcomes and a production build against the accepted Phase N baseline.

The independent lockfile adds ten package entries and preserves every existing resolution. FullCalendar resolves its internal core and headless calendar at 7.1.5 and Preact at 10.29.8. TanStack resolves Table Core 9.3.1 and Store 0.11.3. Temporal resolves Temporal Spec 1.0.1 and Temporal Utils 1.0.5. Temporal Spec is Apache-2.0 and the other additions are MIT. Registry and lockfile integrity match for all three direct pins. A frozen npm install succeeds. The production-only npm audit reports zero advisories, and the full high-severity audit passes with the five previously recorded moderate test-tooling advisories.

The independent Vite build emits a shared table model chunk of 41.04 kB (12.29 kB gzip). The main JavaScript chunk grows from 96.57 to 97.82 kB (31.31 to 31.58 kB gzip). The main stylesheet grows from 310.93 to 311.48 kB (43.38 to 43.49 kB gzip). Production calendar chunk size depends on P08 route registration. The calendar uses FullCalendar's classic theme and Vue renders the agenda with the same week interval and separate task and case links. The agenda formats civil dates with `Temporal.PlainDate`.

### Production Phase O integration

Phase P merges the owner-approved Phase O commit `1b524efd81b03e2986ee429dd3492915bef281bc` into the published P07 branch. The accepted candidate `0fefadbde8aec0de89dbac57ddfeffc3ed981a7d` passed the required gate in workflow `46518619331`, attempt 1. Its tree and the protected-main tree are `11a7552c18de3b2ec6485791b775eedf3f5055f4`. The two manifest conflicts were resolved by combining the direct pins and regenerating the lockfile with pinned npm. Every package entry from both input lockfiles retains its exact resolution and integrity. The two documentation conflicts were resolved by retaining the Phase O and Phase P sections in order. SortableJS 1.15.7 remains a production dependency and its declarations at 1.15.9 remain a development dependency.

Laravel serves the protected SPA shell at `/app/calendar`. The Vue route and navigation require all three effective calendar grants. The page consumes the typed calendar endpoint through the existing native client and dependency injection. Events use the accepted `taskRoute.detail` with `taskId`, and the agenda also links to the associated case. The calendar exposes the month, timed week and day, and a semantic agenda. It sends the entire visible date interval, including adjacent month dates, with an inclusive end. Scope and range changes abort and clear the previous read. The calendar displays floating civil time and uses a visual slot for timed events. Its links lead to the accepted editable task interface. That form offers an explicit clear-date action so users can clear both schedule fields and save even when a native date input retains an incomplete entry state.

The shared table model performs local search, sorting, and pagination on the complete authorized response for the applied server criteria. Exports serialize the pre-pagination result using explicit surface columns. Case export preserves its eight-column projection and filename. Case trash, incidents and audit retain their separate read scopes. CSV output quotes cells, neutralizes formula-leading values, and preserves code bytes, Unicode, a BOM and CRLF. Spreadsheet software can infer numeric types during direct open and display fewer leading zeros. Import code columns as text to preserve their displayed zeros.

The production build comparison uses the accepted Phase O source, the same Vite runtime and gzip-compressed asset bytes. Sizes are decimal kB.

| Asset | Phase O raw / gzip | Integrated Phase P raw / gzip |
| --- | ---: | ---: |
| Main SPA JavaScript | 102.30 / 32.62 | 105.37 / 33.34 |
| Main SPA stylesheet | 311.28 / 43.35 | 311.96 / 43.48 |
| Shared table model | — | 41.05 / 12.18 |
| Lazy calendar JavaScript | — | 328.01 / 95.50 |
| Lazy calendar stylesheet | — | 17.01 / 3.78 |

The Vite manifest places the calendar JavaScript and vendor CSS behind the calendar route. The initial import graph excludes those assets, and the production browser test observes their first request on calendar navigation from the case board. Authored calendar colors and focus use the shared theme tokens. The browser test checks the calendar console under the existing CSP.

## Phase Q architecture review

Q02 found that calendar and task consumers implemented the same civil-date validation separately. They now use one validator, with explicit seconds required for the calendar API while the task form still accepts minute precision. Month navigation and floating-time formatting remain calendar concerns. The board, task and calendar endpoint decoders also share the identified-record list decoder. Calendar retains its visible-range check and boards retain cross-column membership checks.

Backend review traced effective grants through route middleware and transaction-time `BusinessWrite` and `AdministrativeWrite` checks, active parent locking through `TaskScope`, and business audit through `AuditContext`. The two write entry points have distinct credential and target-locking responsibilities. Shared status locking already keeps case/task locks ordered. Case and task ranking retain separate collision errors, scopes and lifecycle rules. Storage pinning and post-commit filesystem results remain separate from database writes. The frontend has one native production fetch transport, scoped request state, shared semantic tables and CSV serialization, and a separate Kanban model for persistent ordering. The existing three locale catalogs and centrally authored styles remain in place. Calendar and table assets remain route-loaded in the production manifest.

Strict Vue typing, five targeted Vitest files (42 cases), and the production build passed for the shared decoder change.

Phase Q uses the shared styles for native form indicators under CSP and verifies their behavior through the existing case form and tag membership flow. The final change review covers the canonical OpenAPI document, route and permission definitions, migrations and dependency locks against the accepted P baseline. The guarded HTTP harness supports aggregate read profiling and passive testing on a nonprivileged loopback port. Its query header carries only the statement count. [Combined build and measurements](TESTING.md#q09-combined-local-verification)
