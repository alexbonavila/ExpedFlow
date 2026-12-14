# Security

See the [Q.1 dependency review](#q1-dependency-review) for current exposure and owner actions. Earlier phase results describe their own lockfiles.

## Threat model

Treat internal applications as untrusted. Authenticated users may attempt to escalate privileges, access other users' preferences, permanently delete data, alter identifiers or submit malicious paths or files. Consider session or token theft, XSS, CSRF, SQL injection, brute force, vulnerable dependencies, Samba mount errors and data leaks in logs or CI.

## Identity and access

Use Sanctum, Laravel's native hashing, session regeneration at login and invalidation at logout, appropriate Secure/HttpOnly/SameSite cookies, CSRF for the SPA, and revocable personal access tokens with a defined lifetime. Use HTTPS even on the LAN. Rate-limit login, reset, API and upload operations as needed. Use SMTP password recovery with expiration and messages that prevent account enumeration. Omit or disable public registration. Never store passwords in plaintext.

The `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` variables initialize the first administrator through an idempotent Artisan command that hashes passwords, validates input and keeps the secret private. Preserve existing accounts at startup and remove bootstrap credentials after use. Keep actual values out of `.env.example`. Use Spatie roles and permissions and Policies per resource. Always check authorization on the server and prevent non-administrators from assigning privileges. Hard deletion requires both the administrator role and the corresponding permission. Protect that operation from accidental delegation. Restrict access to children of deleted cases and to other users' preferences. Revoke sessions and tokens when a user is disabled, according to the policy defined in D.

## Input and output

Use Form Requests, field and sorting allowlists, Eloquent or parameterized queries, mass assignment controls, request size limits, types and encoding. Escape user text and prevent arbitrary comment HTML from rendering. Prevent spreadsheet formula interpretation in CSV, including cells starting with formula characters, and apply correct encoding and escaping. Keep stack traces, SQL and private paths out of API JSON. Never serialize passwords, tokens or configuration data. Apply CSP and appropriate secure HTTP headers. Keep CORS minimal and prefer same-origin access.

## MySQL and auditing

Grant the application's MySQL user the minimum privileges it needs and keep test credentials separate. Enforce database constraints alongside validation. Audit the actor and differences while excluding passwords, hashes, tokens, cookies, credentials and files. Retain audit history for one year through scheduled cleanup. Keep request logs separate from audit history. Show incidents with a safe message and useful reference. Restrict access to technical logs. Avoid accumulating unnecessary personal data. The company handles backups. Document that restoration requires consistent configuration, MySQL and Samba state.

## Samba and files

- Mount outside the document root and use a least-privilege service account. Prefer SMB/ACL permissions that prevent deletion of existing content where feasible. The application provides no document deletion or listing actions.
- Verify that the mount is available and the root is authorized before copying or uploading. Prevent writes to the local directory when Samba goes down. Reject arbitrary client paths. Validate or sanitize case and file names, reserved characters, length, `..`, separators, symlinks and path resolution. Preserve the code and space in the destination folder and handle incompatibility explicitly.
- Use configurable limits, allowed types as needed and streaming. Never execute files, silently overwrite them or follow links outside the root. Handle collisions and partial failures without deleting existing documents. Keep binaries out of the database and prevent Apache from serving them. Record an incident without sensitive details when a failure occurs.
- Keep SMB credentials, absolute paths and folder structure out of the API and UI. Provide only authorized upload endpoints. Hard deletion of a case must never invoke Samba operations.

## Production and supply chain

Use `public/` as the Apache document root. Disable debug and directory listing, minimize file permissions, use supported dependencies, keep configuration cacheable, rotate logs and run the scheduler through cron. Keep secrets out of Git and artifacts. Run Composer/npm audits, Gitleaks, CodeQL and ZAP in CI according to CI.md. Analyze and resolve relevant alerts. Scan company systems only with authorization. Use least privilege, synthetic data and isolated runners in CI.

## Tests

Include negative cases for 401/403, CSRF, rate limiting, role escalation, IDOR, soft and hard deletion, injection, XSS, CSV, path traversal, collisions, missing mounts, revoked tokens and sensitive data exposure. See TESTING.md. Continue security checks from B through the final security validation in Q.

## Phase B checks and finding management

Run `composer audit --locked --no-interaction` and `npm audit --audit-level=high` against the checked-in lockfiles. Composer reports package advisories as failures. npm reports all severities and fails for high and critical findings. Use `bash scripts/testing/secrets.sh` for redacted, full-history Gitleaks scanning. Its single fingerprint allowlist entry covers a reviewed documentation row in the original Phase B inventory. The default rules and all other findings remain active. Dependabot checks Composer, npm and GitHub Actions weekly.

Build the frontend and use the guarded testing database before running `bash scripts/testing/zap.sh`. The pinned ZAP image runs the Automation Framework's passive baseline against the loopback Laravel process. The automation plan scopes scanning to this server, stores HTML and JSON under `test-results/zap/`, and exits nonzero on warning-or-higher findings according to its risk thresholds. Review findings by rule, target route and risk. Remediate and rerun when possible. Record any owner-authorized disposition by rule, route and affected parameter.

### Passive scan dispositions

| Finding | Affected response in the baseline | Disposition |
| --- | --- | --- |
| 10038 CSP missing | `/` and the `/sitemap.xml` error response | Laravel emits a same-origin CSP with a fresh per-request nonce. The nonce covers Vite-generated tags, font styles and the welcome fallback stylesheet. HTML and JSON error tests exercise the policy. |
| 10020 Anti-clickjacking header missing | `/` | CSP denies framing and `X-Frame-Options: DENY` covers clients that use the legacy header. |
| 10037 X-Powered-By disclosure | `/` and `/sitemap.xml` | The loopback PHP listener disables `expose_php`. The Apache document-root rules clear the disclosure header in both header tables. Deploy with `expose_php=Off` in the active PHP SAPI. |
| 10021 MIME sniffing | `/`, compiled stylesheet and preloaded font files | Laravel sends `X-Content-Type-Options: nosniff`. Apache sets it on static assets and the loopback harness sends it with explicit asset MIME types. |
| 10010 Cookie missing HttpOnly | `/`, parameter `XSRF-TOKEN` | The single ZAP filter marks this exact rule, cookie and loopback root URL as a false positive. Laravel intentionally exposes the encrypted token to same-origin clients such as Axios for the `X-XSRF-TOKEN` request header. The session cookie stays HttpOnly. A regression verifies that Laravel rejects a POST without a token and accepts the issued encrypted token. [Official Laravel 13 CSRF documentation](https://laravel.com/docs/13.x/csrf#csrf-x-xsrf-token) |
| 10112 Session Management Response Identified | `/`, parameter `expedflow-session` | Informational evidence of a session cookie. The gate remains at Low. |

The secure-cookie default is enabled and the HTTPS regression checks Secure and SameSite=Lax on both cookies plus HttpOnly on the session cookie. The isolated HTTP harness explicitly sets `SESSION_SECURE_COOKIE=false`. Keep HTTPS and Secure enabled for production. Enable Apache `mod_headers` and allow FileInfo overrides for the public document root, or apply equivalent directives in the virtual host. With compiled assets, the Vue frontend uses the enforced policy. Laravel local development with a Vite hot file emits the policy in report-only mode for HMR. Testing and production enforce it even if a hot file exists.

A fresh unfiltered scan after the header changes reported only the expected root XSRF cookie and the informational session finding. With the scoped disposition, the scan passed. The wrapper also checks each fresh JSON report entry for Low or higher risk with nonzero confidence. This preserves the gate when ZAP groups a false-positive and a confirmed alert under the same rule. A deliberate `SESSION_HTTP_ONLY=false` run confirmed that the real session-cookie finding still fails the gate. The Composer audit was verified by the hosted workflow because the local proxy denied Packagist advisories. The local npm audit reported moderate development-chain findings and passed its High threshold.

### Post-merge dependency review

The hosted security job passed at `f33b90f`, and the manual extended run passed the dynamic security gate. CodeQL execution also passed. Review the alert inventory through an authorized GitHub session for an independent severity assessment. [Main run](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832019557) · [Manual extended run](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832795169)

| Proposal | Compatibility and evidence |
| --- | --- |
| [PR #2](https://github.com/alexbonavila/ExpedFlow/pull/2), actions/checkout 7.0.1 | The pinned action uses its own Node 24 runtime. Ubuntu 24.04 hosted checks passed. The workflow uses `pull_request`, so the new fork safeguards for privileged events do not affect its current checkout path. [PR run](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832174531) |
| [PR #3](https://github.com/alexbonavila/ExpedFlow/pull/3), @types/node 26.6.6 | Frozen install, declaration check and Vitest passed under the pinned Node 24.22.3. Node 26 declarations can permit APIs absent at runtime on Node 24. Keep the declaration major aligned with the current runtime. [PR run](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832205215) |
| [PR #4](https://github.com/alexbonavila/ExpedFlow/pull/4), jsdom 31.0.1 | Its Node 24 range starts at 24.15.0. The pinned 24.22.3 satisfies it and Vitest 5.1.2 accepts the jsdom peer. Frozen install, Vitest, type check and Vite build passed in isolation. [PR run](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832265102) |

The npm Dependabot updater failed in [run 45832034121](https://github.com/alexbonavila/ExpedFlow/actions/runs/45832034121) and again in [run 45850555534](https://github.com/alexbonavila/ExpedFlow/actions/runs/45850555534). Composer and GitHub Actions updates succeeded in the same update cycle as the later failure. Both public npm runs report a generic updater error. GitHub requires repository write access for the [first log](https://github.com/alexbonavila/ExpedFlow/network/updates/1732729864) and the [latest log](https://github.com/alexbonavila/ExpedFlow/network/updates/1732917379). The tested proposals passed under the current runtime. The accessible hosted job logs for both failed runs show npm `ETARGET`: `@typescript-eslint/eslint-plugin@8.74.0` could not be resolved before the configured version-age cutoff while updating the TypeScript peer dependency. This identifies the immediate updater failure; the upstream resolution behavior still requires follow-up if it recurs. Keep the existing dependency security policy and tested lockfile; retry through ordinary Dependabot maintenance.

The separately published Dependabot change excludes only routine major version updates for `@types/node`. Local YAML validation confirmed the targeted rule, the weekly schedules and the other ecosystem settings. The lockfile and manifest already use major 24, matching `.node-version`. Minor and patch updates within that major remain eligible, and the major-version filter leaves security updates eligible. Review the runtime pin and the declarations together when changing the Node major. The change passed [PR #7 CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/45952196316) and was merged at `5f06ab8`. The three ordinary version-update PRs (#2, #3, #4) were closed without merging during the requested closeout, preserving the tested baseline. Keep compatible future updates under normal maintenance, and review the new updater results independently. [Dependabot configuration change](https://github.com/alexbonavila/ExpedFlow/commit/91926882d0ecf490ebbfe659da11f0bb16cf356b)

## Phase D identity controls

Use secure host-only session cookies, HttpOnly, SameSite=Lax and the existing 120-minute idle lifetime. The SPA reads only the XSRF cookie and uses native Laravel CSRF protection. v1 identity routes require HTTPS except under the isolated testing environment. Keep production `APP_URL` on the intended HTTPS origin and keep the configured session connection on the same MySQL database as the account and broker tables. Leave persistent remember-me disabled. Mobile clients keep their tokens in platform-protected storage. Enable the existing database cache in production so named request limits apply across application processes.

Credential verification uses Laravel hashing with a time floor for invalid credentials. New passwords use the configured hasher and bcrypt's 72-byte cap. The database enforces email uniqueness. Claim checks and admin authorization are server-side. An auth generation guards sessions written late during concurrent revocation. A password reset, administrative password replacement or disablement increments the generation, clears the remember credential and deletes sessions, reset tokens and personal access tokens. Re-enabling preserves the generation. Administrative disables hold the reserved `web` role row while deciding whether the last active admin is protected. The explicit account lock serializes issuance, password change and revocation.

### Initialize the first administrator

Populate `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` privately in `.env` or the deployment's Laravel configuration source. Use a unique password and keep the environment file restricted. Run the command from the application installation after migrations:

```sh
php artisan expedflow:admin:init --no-interaction
```

Remove the three bootstrap values immediately after success and regenerate cached configuration if used. A same-email rerun preserves the account and password. A conflicting email or ambiguous role state requires owner review of the existing records. Keep passwords out of shell arguments, committed files, logs and email. Startup, migrations and general seeding leave accounts and roles untouched.

### SMTP recovery

Configure `APP_URL` with the trusted HTTPS installation origin. Set `MAIL_MAILER=smtp` and configure `MAIL_HOST`, `MAIL_PORT`, `MAIL_SCHEME`, `MAIL_USERNAME`, `MAIL_PASSWORD` and `MAIL_FROM_ADDRESS` privately as appropriate for the provider. Use TLS. Run the existing database queue with a supervised `php artisan queue:work database` process. All valid recovery requests enqueue identical work regardless of eligibility. The encrypted job stores the normalized email. The broker creates the hashed reset token in MySQL and the plaintext appears only in the recipient's mail. Recovery requires an SMTP transport. Log and array transports cannot receive recovery notices or cause token issuance. Failed SMTP delivery rolls back the token and records a credential-free warning. The reset link uses a URL fragment to keep its values out of HTTP access logs. Verify real SMTP and the reset screen in the later installation and frontend phases.

## Phase E authorization matrix

Spatie's `web` guard applies to both Sanctum transports. An authenticated active account can use its own identity, locale and applicable logout endpoints without a role. Other access requires an effective permission from the fixed catalog. The initial `admin` role receives the entire catalog. The initial `user` role receives every delegable key. Administrators may tailor delegable grants on either role or on custom roles. Restricted keys always require an active member of `admin` and an explicit grant. Ordinary, roleless and custom-role accounts never gain restricted access from direct grants or token abilities.

| Resource and operation | Permission keys | Assignment and scope |
|---|---|---|
| Accounts, passwords, activation and deactivation | `users.manage` | Restricted. No account deletion. |
| Permission catalog and role administration | `roles.manage` | Restricted. Both system roles are protected. |
| Inspect account authorization and replace role memberships | `roles.assign` | Restricted. An administrator cannot demote themself or leave zero active administrators. |
| Shared statuses | `statuses.view`, `statuses.manage` | View is delegable. Creation, editing, reordering and removal are restricted. MySQL references include deleted records. |
| Clients and case types | `clients.view`, `clients.manage`; `expedient-types.view`, `expedient-types.manage` | Delegable. Catalog management includes removal subject to database references. |
| Cases | `expedients.view`, `expedients.create`, `expedients.update`, `expedients.delete`, `expedients.restore`, `expedients.force-delete` | Authorized access covers all cases without ownership or assignment filtering. Soft deletion and restoration are delegable. Permanent deletion is restricted. |
| Tasks | `tasks.view`, `tasks.create`, `tasks.update`, `tasks.assign`, `tasks.reorder`, `tasks.delete`, `tasks.restore`, `tasks.force-delete` | Check the declared case, its active state and case access. Only permanent deletion is restricted. |
| Task comments | `task-comments.create`, `task-comments.update`, `task-comments.delete`, `task-comments.restore`, `task-comments.force-delete` | Check the declared task and case. Active comments are read with task access. Authorized changes can affect another user's comment. Only permanent deletion is restricted. |
| Task checklists | `task-checklists.manage` | Delegable. Check the declared task and case. Active items are read with task access. No checklist trash. |
| Templates and template checklists | `task-templates.view`, `task-templates.manage` | Delegable. Check the template's declared type and the item's declared template. No template or template checklist trash. |
| Tags and case-tag associations | `tags.view`, `tags.manage`, `tags.associate` | Delegable. Associating tags also requires access to the active case. Catalog deletion uses the declared relational behavior. |
| Personal Kanban preferences | `kanban.manage` | Delegable. Only the actor's preferences for accessible active cases. |
| Calendar | `calendar.view` | Delegable. Only active dated tasks assigned to the actor, with access to their cases and tasks. |
| Case uploads and incidents | `case-files.upload`, `incidents.view` | Delegable. Upload requires access to the active case. Incidents use a future safe projection. Samba browsing, listing, downloads and removal are unavailable to all roles. |
| Audit log visibility | Reserved for J | Audit visibility and incident retention remain undecided. Never expose raw logs or operational secrets. |

Phase E implements the authorization boundaries. F through J must wire the applicable decisions into real routes and transactions, with no per-case ACL, hierarchical roles or tenancy.

### Transactional authorization and cache

Run authentication and authorization before binding account records so unprivileged callers cannot probe for their existence. Every administrative write acquires the reserved `admin` web role row first, then locks relevant user rows by ascending ID and locks any additional target roles by ID. The first-administrator command and catalog installer use the same reserved row. Recheck actor activity, credential generation, administrator membership and the operation's current permission inside the write transaction. The disable and membership paths share the last-active-administrator check. Conflicts roll back without modifying credentials or assignments. Proposed business writes in later phases must recheck their permissions and invariants inside the relevant mutation transaction.

The authoritative decision queries current Spatie web memberships and permission pivots in MySQL. It avoids reliance on cached Gate guesses, previously loaded Eloquent relationships and client claims. Catalog and role graph changes clear the native Spatie cache after commit using the configured store. Rollbacks leave the previously valid cache intact. In-flight reads that already passed authorization may finish with their earlier result. Newly admitted requests read committed authorization. The credential revocation rules for disabling and password changes remain in effect.

Phase J should record the actor, target, timestamp and role or permission differences for successful security and assignment changes. Never include secrets, passwords, hashes, tokens or session data. The proposal to omit transient personal Kanban ordering and visibility events requires an explicit decision in J. Audit visibility and incident retention remain open.

## Phase F resource authorization

Phase F keeps the existing permission keys and policy checks. Route permission checks precede existence disclosure. Inside each write transaction the reserved role lock serializes permission and account changes with Phase E. Case and catalog policies run against locked records where applicable. Token abilities and personal board preferences confer no resource authority.

The write boundary locks and rereads the actor and compares its current credential generation with the authenticated request. Bearer writes require the same live Sanctum token record, owner and validity window. SPA writes require a live database session on the default MySQL connection, the authenticated session owner, current credential generation and the configured activity window. Revocation and domain writes serialize on their database records. Deploy with the existing database session configuration. These checks preserve Sanctum and CSRF enforcement.

Case filters use validated field and sort allowlists and bound literal search terms. Client name conflicts and catalog references are reported with localized JSON. Case force deletion still requires the reserved administrator role and an explicit grant. Only owned database dependents are removed. Audit and incident history are retained and storage access stays in Phase I.

## Phase G API authorization

Task access requires case access and the task view grant. Creation uses case access and the create grant. Assignment is independent of access. Each mutation passes through the Phase F `BusinessWrite` credential and effective permission recheck. Reads of trash require the applicable restore or force-delete grant. Permanent task and comment deletion requires the reserved active administrator role plus its explicit restricted grant and a trashed record under active parents. Child lookups are scoped after the general permission check, including trash and wrong-parent paths. Session and bearer operations use the existing identity middleware and localized errors.

Assignment candidates are restricted to callers who can assign the task and expose only active users' IDs and names. Calendar scope always derives from the actor and the current assignment pivot, including for administrators. It also requires all three grants `calendar.view`, `expedients.view` and `tasks.view`. Authored description and comment content is plain text. Audit capture with the fresh actor remains Phase J work.

## Phase H catalog, template and board authorization

H routes inherit Sanctum, active identity, localization and the standard JSON error envelope. Every mutation uses the Phase F guarded write and freshly authenticated actor. Admission happens before numeric IDs are probed. Status management requires the active reserved administrator and an explicit grant. Type, template, tag and board grants are delegable. Template writes recheck type view before locking the parent. The nested scopes and template policies apply to each blueprint and checklist operation.

Opt-in copy rechecks case and task permissions inside the case transaction. Template management is independent of using a visible template. Case-tag reads require tag view, while replacement returns only the submitted membership IDs after it succeeds. Board reads and mutations use the authenticated owner. Only a global move adds the case update policy. Board and association endpoints accept only active cases. Standard case visibility is independent of the actor's hidden preference.

G09 uses the shared error renderer's explicit translation groups. Task domain exceptions select `tasks`, catalog exceptions select `catalogs`, and default errors and validation envelopes select `identity`. The authenticated task and catalog route includes inherit the same active identity boundary.

## Phase I mount boundary

Use Linux with a writable CIFS/SMB3 mount using nodev, nosuid, noexec and cache=none. Keep strict SMB flushes enabled. The application process reads its own mount namespace and requires the exact mountpoint and source. It rejects duplicate aliases of the mounted device and nested mounts. Procfs must be accessible to PHP. The mountpoint and its parents must be canonical, with no symlinks. Use an unprivileged PHP worker and keep the underlying mountpoint root-owned and unwritable to that worker. Mount and unmount remain the operator's responsibility.

The adapter pins directory descriptors and checks their Linux mount IDs before use. Writes use descriptor-relative paths, exclusive creation and verified readback. A mount disappearing after validation cannot redirect those file opens to the uncovered local directory. The adapter rechecks the mount during the operation and refuses to confirm a write across a mount change. A detached share can still contain bytes written before loss was observed.

Reserve the template and destination trees for trusted operators. Restrict directory moves and replacements during requests, disable server-side symlink traversal and reparse points, and deny untrusted clients write access to provisioning markers. The adapter checks normal Linux file types and devices. A server that resolves links invisibly must enforce these restrictions on its side. Set a bounded CIFS reconnect policy and external PHP/request execution limits. The application deadline is checked between system calls and cannot interrupt a stalled kernel syscall.

On the writing host, provision the case and template roots before starting the application. Give the application identity read access to templates and the minimum create and write access needed in case folders. Protect the lock directory from untrusted local users and share it among the host's PHP workers. Configure a consistent source identity, root settings and application key across restarts. No corporate share is needed for development. The installation phase validates the operator's real setup.

Do not assign application endpoints for storage inspection or cleanup. If ownership is ambiguous, a marker is damaged or a partial file differs, inspect and reconcile the synthetic or production share through authorized operator procedures. Preserve the immutable MySQL reference. A worker killed before its incident write can leave bytes without a response or incident, so a retry still verifies ownership and an upload still treats the name as occupied. Recover backups with the matching MySQL snapshot, share and application key.

## Phase J audit access and privacy

Audit reading requires an active member of the reserved `admin` web role and the `audit.view` permission granted to that role. Effective permission checks query the current database grants. Direct user grants and grants via other roles cannot substitute for the administrator role's grant. The fixed catalog has 39 entries, eight restricted.

Audit field projections preserve business names, catalog codes, civil scheduling values and relationship IDs. Passwords, email values, descriptions and comment bodies are represented only by changed markers. Authentication material, file names and paths, protection markers, raw requests, exceptions, and database query details are excluded. Audit reads use the same allowlists when projecting stored history and reject unknown legacy shapes. Application operations keep technical diagnostics and storage incidents in their existing separate channels.

## API v1 boundary

The v1 contract checks route grants before looking up records. Instance policies also enforce lifecycle and parent scope. Conditional policies may depend on the current state, such as the required reorder grant for changing a task's status. Case tag filters and optional tag projection require `tags.view` before list execution or case detail lookup. Each result includes only the documented projection. The case board retains its separate personal visibility and order.

Matched routes check malformed nonempty JSON after applicable stateful CSRF, transport, authorization and rate-limit checks. V1 error rendering uses the active account locale once selected and negotiates the request language for earlier errors. The canonical specification documents all route grants and both Sanctum transports. [OpenAPI v1](openapi/v1.json)

## Phase L browser session

The SPA uses native fetch with same-origin mode and credentials, rejects HTTP redirects, and sends the decoded Laravel XSRF cookie on writes. Sanctum continues to own the HttpOnly session cookie. A CSRF rejection triggers a fresh preflight on the next explicit attempt. API permissions are checked on the server. The browser holds effective permissions in memory for UI affordances.

The reset screen consumes the broker's token and email from the URL fragment, strips the fragment from the current history entry, and holds the values only for the active reset form. Its fetch requests use the origin root as the referrer. Auth assets are bundled locally under the existing Content Security Policy. Browser storage contains only an optional anonymous language preference. API feedback uses trusted message keys and Vue text bindings.

## Phase L.1 CI evidence trust

Static quality reuse runs only in a same-repository pull request to protected main and uses the verifier from the recorded base checkout. The authenticated Actions lookup verifies the successful protected-main run and exact producing attempt. The verifier compares tracked inputs and current runtime and reads a bounded JSON report without extracting archive members. Forks and incompatible or missing evidence take the fresh path. Composer and npm advisories, Gitleaks, CodeQL and real browser checks run on the current candidate.

## Phase M administration

The SPA checks the effective grants returned by `/me` before mounting administrative content. Catalog access, editing, role membership and audit each use their own operation grants. Protected reads discard stale results after identity, parent or scope changes. A 401 clears the session, and a 403 clears affected data and revalidates permissions. An uncertain write requires an explicit refresh before another attempt. Account passwords and confirmation values remain in the active form and clear on submission or unmount. Audit renders the server's validated projections with text bindings.

Browser tests run against the guarded MySQL schema on loopback. The fixture initializes missing test catalogs once and uses synthetic identities, owned custom roles and owned catalog records. The shared status tests hold a MySQL advisory lock while changing the complete order. The fixture sends synthetic credentials through stdin and cleans up scoped records. Browser traces and screenshots are disabled for the administration specs.

## Phase Q security review

The production CSP exercise reproduced Bootstrap's embedded SVG select indicator under `img-src`. The same Bootstrap styling supplies checked checkbox indicators under that directive. Native indicators and the shared accent color now apply in the SPA control stylesheet. The case creation and tag membership browser scenario checks both controls and captures data-image CSP messages. CSP headers, nonce handling, the same-origin fetch transport and runtime calendar/tag colors retain their accepted policy.

The passive workflow keeps the existing public loopback spider and its exact root-only rule 10010 filter for the readable `XSRF-TOKEN` cookie. The guarded authenticated plan verifies real CSRF and browser-style login for separate synthetic ordinary and administrator accounts. It checks each actor through `/me`, the HttpOnly session cookie, anonymous rejection and the ordinary actor's denial from role administration. An initial session-cookie traversal triggered five Low rule 10010 findings for Laravel's intentional readable CSRF cookie on API reads. The scoped scanner traverses the same API with the same actors through the canonical bearer transport. Its 14 fixed GET requests cover identity, cases, the board, tasks, calendar, catalogs, users, roles, audit and incidents. The exact existing exception applies only to the public root, and the authenticated plan has no filters. Both plans retain the scanner exit gate and the independent report gate. Only sanitized rule, scope, method and count data leave the authenticated run's temporary directory.

Composer and npm production audits reported zero advisories in Q10. The full npm audit blocked run 46595499318 on GHSA-ghv9-86vm-4v8m, which covers Windows batch spawning in `cross-spawn@7.0.6`. Q11 applies the owner-authorized fixed version `7.1.0` within `eslint@10.15.0`'s existing development dependency range `^7.0.6`. The registry tarball's SHA-512 matched its published integrity, and its manifest matches the existing child dependency and Node ranges. The lockfile changes only that entry's version, tarball URL and integrity. With npm 11.19.1, the clean install and both audit commands succeeded. The production audit returned zero findings, and the full audit returned five Moderate findings and zero High or Critical findings. The CI severity gate remains High. [Critical advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)

The five Moderate npm entries come from two advisories in the development chain `@vue/test-utils@2.6.0 → js-beautify@2.0.3 → editorconfig@3.0.2 / glob@13.0.7 → minimatch@10.2.6`. The two nested minimatch copies can consume excessive resources when handling certain glob patterns. The glob advisory concerns excessive brace expansion in ignore patterns. The other three entries are npm's dependent-package findings. The affected chain is used by frontend tests with repository-controlled inputs, and the production audit excludes it. [Minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) · [Glob advisory](https://github.com/advisories/GHSA-qxr8-q827-836c)

The published fixes start at `minimatch@11.0.1` and `glob@14.0.6`. The current parents constrain their nested minimatch copies to 10.x, and `js-beautify@2.0.3` constrains glob to 13.x and editorconfig to 3.x. A future approved change can evaluate an upstream update to the parent chain. A targeted override of glob and editorconfig would cross current major-version ranges and needs compatibility tests. `glob@14.0.6` and `editorconfig@4.0.2` both depend on patched minimatch versions. npm also proposes `@vue/test-utils@2.4.11`, a downgrade outside the project's `^2.6.0` range that uses the older js-beautify dependency line. These options require separate approval and frontend regression verification.

The GitHub code-scanning alert endpoint returned HTTP 403, `Resource not accessible by integration`. The Dependabot endpoint returned HTTP 403 and explicitly reported that alerts are disabled. The owner will inspect the CodeQL inventory in GitHub. Hosted CodeQL job success and the alert inventory are separate evidence. The CodeQL job keeps its existing scope and upload permission. Workflow permissions, SHA-pinned actions, synthetic data and artifact trust boundaries were reviewed, including the read-only workflow default.

The GitHub advisory record independently confirms the 1 December 2026 publication, Critical severity and patched versions `7.1.0` and `6.0.7` for their respective branches. The repository's latest visible npm Dependabot updater run succeeded after the two historical npm failures. This establishes updater execution for that run. The separate Dependabot alerts endpoint still reports disabled. [Cross-spawn advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [npm updater run](https://github.com/alexbonavila/ExpedFlow/actions/runs/45952689238)

## Q.1 dependency review

13 December 2026. Reproduced on the Q merge with Composer 2.11.2 and npm 11.19.1. The ranges below describe the installed major lines. The two locked Composer audits (with and without development dependencies) found the same 14 advisories. The targeted dry run required PSR-7 3.6.1 for Guzzle 8.6.5. No direct package or plugin policy was added.

| Production path and change | Severity and affected versions | GitHub advisories |
|---|---|---|
| Direct Laravel 13.44.1 → 13.46.0 | Medium, 13.x below 13.46.0 | GHSA-4829-mfp9-g3rr, GHSA-mgcq-m6gm-6rf9, GHSA-95r9-r7qm-3h5q, GHSA-584h-q53v-xhgf, GHSA-ghf7-h74p-xxrm, GHSA-fm9p-5jp3-v552 |
| Same framework update | Medium, 13.x below 13.45.0 | GHSA-c7rh-m4h3-jw44, GHSA-jrc9-gpx2-4p3r, GHSA-w89r-9vfr-qfrm |
| Same framework update | Medium, above 13.19.0 and below 13.45.0 | GHSA-hr84-34m6-4g4j |
| Laravel → Guzzle 8.6.0 → 8.6.5, PSR-7 3.6.0 → 3.6.1 | Low, 8.x below 8.6.4 and 8.6.1 respectively | GHSA-q8xj-qg45-4pvq, GHSA-fhrc-5gm6-wm85 |
| Laravel → Carbon 3.15.1 → 3.15.2 | Medium, 3.x through 3.15.1 | GHSA-2v85-79j8-g549, GHSA-5m4p-gmwq-gpww |

The npm findings are development-only. `npm update cross-spawn minimatch --package-lock-only` retained the parent ranges. ESLint's `^7.0.6` now resolves cross-spawn 7.1.0 → 7.1.2. [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f) affects 7.0.0 through 7.1.0 (High, Windows command injection). Q11's separate batch-file fix is historical. ESLint and typescript-eslint now resolve minimatch 11.0.9 → 11.0.13, outside GHSA-3924-r96c-gp9w (11.0.6–11.0.9, cache weighting).

Five Moderate package entries remain. The two affected packages below propagate to editorconfig 3.0.2, js-beautify 2.0.3 and Vue Test Utils 2.6.0. These four advisory ranges explain the five entries.

| Test dependency | Advisory and exposure |
|---|---|
| glob 13.0.7 | GHSA-qxr8-q827-836c (13.0.5–14.0.5) permits excessive ignore-pattern expansion. GHSA-c6wh-w8c3-cv3g (through 14.0.5) can bypass absolute ignores under brace-containing paths. |
| minimatch 10.2.6 under glob and editorconfig | GHSA-g3hv-75wg-m249 (7.0.0 through versions below 11.0.1) permits resource exhaustion. GHSA-c859-jr93-m5j4 (7.4.0–11.0.7) can match unintended paths after escaping. |

The tests use repository-controlled inputs. Review pattern and path changes in untrusted contributions. No production dependency follows these paths. Registry checks found no newer compatible parents. js-beautify requires glob ^13.0.6 and editorconfig ^3.0.2, which require minimatch ^10.2.2 and ~10.2.4 respectively. Monitor upstream for compatible releases supporting glob ≥14.0.6 and minimatch ≥11.0.10. Reject the forced test-utils downgrade and cross-major overrides. Explicit owner acceptance of the residual risk remains pending.

Run `composer audit --locked --no-interaction` and repeat with `--no-dev`. Both exited 1 before remediation and 0 after the PHP fixes. `npm audit --audit-level=high` moved from exit 1 to 0. `npm audit --omit=dev --audit-level=low` remained clean. Detailed `npm audit --json` still exits 1 on the Moderate findings. Gitleaks found no leaks in the 13 December scheduled job or the redacted local history through the maintenance updates.

On 13 December the open code-scanning endpoint returned 403 for this integration. The owner must open [Code scanning](https://github.com/alexbonavila/ExpedFlow/security/code-scanning), inspect open alerts for main and the latest candidate analysis, and record the date, revision and dispositions confirming no unresolved blocking findings. A passing analysis alone cannot close this review. [Dependabot alerts](https://github.com/alexbonavila/ExpedFlow/security/dependabot) returned 403 with alerts disabled. The 14 December cleanup closed PRs #26–34 without merging and removed their branches. Commit `7efe79e` disables routine PRs for Composer, npm and GitHub Actions once integrated into the default branch. The centralized policy in [AGENTS.md](../AGENTS.md#centralized-dependency-maintenance) preserves daily audits. The integration received HTTP 403 for both administrative changes. The owner must enable alerts and verify that automatic security update PRs are disabled in [repository security settings](https://github.com/alexbonavila/ExpedFlow/settings/security_analysis). The automatic update setting could not be read.
