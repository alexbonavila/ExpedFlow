# API v1

[OpenAPI v1](openapi/v1.json) is the canonical machine-readable contract for all 107 explicit operations. The [contract coverage matrix](API_V1_COVERAGE.md) records verification against Laravel and guarded MySQL.

## Conventions

Use HTTPS, `/api/v1` and `Accept: application/json`. Send UTF-8 JSON for structured bodies and multipart for uploads. Native CSRF preflight has its own response contract. JSON resource responses use `{"data": {...}}` or `{"data": [...]}`. Acknowledgments use `{"message":"...","code":"..."}`. Identity, board, storage and audit shapes are defined by their operations in the canonical spec. V1 responses use private no-store caching.

Collections contain all matching rows. Client applications handle display pagination and CSV from the returned records. The audit list rejects a result over 1,000 candidates. Other collections preserve the complete unpaginated result. Optional table and calendar filters apply only on endpoints that document them.

| HTTP | Meaning |
| --- | --- |
| 200 | Successful read, update or action |
| 201 | Created resource, including a database case whose separate storage outcome may have failed |
| 400 | Malformed nonempty JSON or other bad request |
| 401 | Missing, invalid or revoked authentication |
| 403 | Permission, HTTPS or transport requirement |
| 404 | Missing record, invalid identifier or wrong scope |
| 405 | Unsupported method with an `Allow` response header |
| 409 | Domain or storage state conflict |
| 413 | Request or upload exceeds the applicable size limit |
| 419 | Stateful request failed CSRF validation |
| 422 | Field validation or a documented domain input rule |
| 429 | Throttling with `Retry-After` |
| 500 | Unexpected server error |
| 503 | Service or storage temporarily unavailable |

Errors include a stable `code`, a localized `message` and optional field `errors`. Specialized storage failures also carry `status` and `incident_id`. Matched routes reject malformed JSON after applicable CSRF, authentication, permission and rate-limit checks. Errors reaching Laravel's v1 handler are safe JSON even when the client omits `Accept`. Limits applied at a reverse proxy or web server can use that server's error format.

Path IDs use canonical positive decimal notation within the signed PHP integer range. JSON IDs are numeric and can exceed JavaScript's exact safe-integer range. Use a lossless JSON parser if a consumer needs to preserve a larger ID. Case code `202600105` and type code `05` are strings. Technical timestamps use UTC ISO 8601. Task dates and times are civil values and require no client timezone conversion.

## Identity and accounts

All paths in the table are beneath `/api/v1`. Use HTTPS. First-party browser requests use the same origin as `APP_URL`, with host-only cookies and no cross-origin CORS access. First call the native `GET /sanctum/csrf-cookie`. Send cookies and the decoded `XSRF-TOKEN` cookie value as `X-XSRF-TOKEN` on writes. Keep the session cookie HttpOnly and omit bearer credentials from browser storage. Mobile clients send a single `Authorization: Bearer <token>` header without browser cookies. Browser state takes priority when a request supplies both kinds of credentials.

| Method and path | Guard and input | Success |
|---|---|---|
| `POST /auth/login` | First-party session with CSRF. `email`, `password`. | 200 identity, regenerated session ID |
| `POST /auth/logout` | Active first-party session with CSRF. Empty body. | 200 `logged_out` |
| `POST /auth/token` | Email and password must be supplied even when already signed in. Also supply `device_name` of at most 100 characters. | 201 `{"data":{"token":"<issued-once>","expires_at":"<UTC timestamp>"}}` |
| `DELETE /auth/token` | Active bearer credential. Empty body. | 200 `token_revoked`, current token only |
| `POST /auth/forgot-password` | Public. `email`. | 200 `recovery_requested` for all validly formatted addresses |
| `POST /auth/reset-password` | Public. `email`, `token`, `password`, `password_confirmation`. | 200 `password_reset`, all previous sign-ins revoked |
| `GET /me` | Active session or bearer. | 200 identity |
| `PATCH /me/locale` | Active session or bearer. `locale` is `es`, `ca` or `en`. | 200 updated identity |
| `GET /users` | Active admin session or bearer. | 200 complete array of accounts with [optional table controls](#table-queries) |
| `POST /users` | Active admin. `name`, `email`, `password`, optional `locale`. | 201 ordinary account, Spanish locale if omitted |
| `GET /users/{user}` | Active admin. Numeric account ID. | 200 account |
| `PATCH /users/{user}` | Active admin. Supplied fields can include `name`, `email`, `locale`. | 200 account |
| `PATCH /users/{user}/password` | Active admin. `password`, `password_confirmation`. | 200 `password_replaced` |
| `POST /users/{user}/disable` | Active admin. Empty body. | 200 disabled account |
| `POST /users/{user}/enable` | Active admin. Empty body. | 200 active account |

An account has `id`, `name`, `email`, `locale` and Boolean `active`. The identity adds `permissions`, a sorted list of effective permission names. Resources are wrapped in `data`. Actions return `message` and `code`. Unknown input fields are ignored. Names and emails are bounded at 255 characters. Emails are normalized before lookup or storage. New passwords require at least 12 characters, with a maximum of 72 bytes when using bcrypt. A bearer token defaults to 30 days and uses the `identity` ability. Server authorization still applies.

Identity responses send `Cache-Control: no-store`. Errors return `message`, `code` and optional field `errors`. All v1 errors are JSON even without `Accept: application/json`. An active authenticated user's locale controls messages. Public requests negotiate `Accept-Language` among ES, CA and EN and fall back to the configured application locale, then English. Error codes are stable across languages.

| HTTP | Error codes |
|---|---|
| 400 | `bad_request` |
| 401 | `unauthenticated`, `invalid_credentials` |
| 403 | `forbidden`, `https_required`, `session_required`, `bearer_required` |
| 404 | `not_found` |
| 405 | `method_not_allowed` |
| 413 | `payload_too_large` |
| 409 | `email_conflict`, `self_disable`, `last_active_admin` |
| 419 | `csrf_mismatch` |
| 422 | `validation_failed`, `invalid_reset_token` |
| 429 | `rate_limited`, with retry information |
| 500 or 503 | `server_error` or `unavailable` respectively |

Login and token issuance share one rate-limit bucket. Recovery and reset share a separate bucket. Each defaults to 5 attempts per minute per normalized identity and IP, plus 30 per minute per IP. Recovery uses the native 60-second issuance throttle and 60-minute expiry. The SPA consumes the token and email from the URL fragment at `/reset-password#token=<token>&email=<email>` and posts both fields with the new password. The SPA removes the fragment from the current history entry and keeps reset credentials in memory for the active form. Fragments stay out of HTTP requests. The SMTP worker builds links from trusted `APP_URL`. The Phase D OpenAPI fixture covers these operations. [Identity OpenAPI](../tests/Fixtures/phase-d-openapi.json)

## Roles and permissions

The existing HTTPS, Sanctum, active-account, real SPA CSRF, locale and `Cache-Control: no-store` rules apply. The endpoints below require both membership in the reserved `web` role `admin` and the listed effective permission. Token abilities cannot satisfy either condition. Only the source-controlled keys in the [permission matrix](SECURITY.md#phase-e-authorization-matrix) can be assigned.

| Method and path | Permission | Request and success |
|---|---|---|
| `GET /api/v1/permissions` | `roles.manage` | 200 with `data`, the complete catalog in declaration order. Each item has `key`, `group`, localized `label` and `description`, and boolean `restricted`. |
| `GET /api/v1/roles` | `roles.manage` | 200 with the complete web role list in `data`, ordered by ascending ID by default. |
| `POST /api/v1/roles` | `roles.manage` | `name` and `permissions` list. 201 with the new role in `data`. |
| `GET /api/v1/roles/{role}` | `roles.manage` | 200 with the web role in `data`. |
| `PATCH /api/v1/roles/{role}` | `roles.manage` | `name`. 200 with the renamed custom role in `data`. |
| `PUT /api/v1/roles/{role}/permissions` | `roles.manage` | `permissions` list. 200 with the updated role in `data`. |
| `DELETE /api/v1/roles/{role}` | `roles.manage` | 200 with localized `message` and `code: role_deleted` for an unassigned custom role. |

Each role exposes `id`, `name` and its assigned known `permissions` keys in ascending order. Custom names are user-authored, trimmed and limited to 125 characters. MySQL's `utf8mb4_unicode_ci` uniqueness for the web guard is case and accent insensitive. Reserved-name variants collide with their system role. Permission replacement accepts a complete JSON list of unique keys, including an empty list where permitted. Each essential administrator key must remain assigned to `admin`, and every other role is limited to delegable keys. The two system roles cannot be renamed or deleted.

Missing or non-web resources return `404 not_found`. Conflicts return `409 role_name_conflict`, `system_role` or `role_assigned`. Invalid or unavailable permission keys, duplicate keys and restricted grant violations return `422 validation_failed` with localized field errors. Guests and invalid credentials receive 401. Active clients without the required authority receive 403.

| Method and path | Permission | Request and success |
|---|---|---|
| `GET /api/v1/users/{user}/authorization` | `roles.assign` | 200 with the account's `data.roles` and `data.permissions`. |
| `PUT /api/v1/users/{user}/roles` | `roles.assign` | `role_ids` is the complete list of distinct positive integer web role IDs. 200 with the updated authorization in `data`. |

Assigned roles are objects with `id` and `name` in ascending ID order. `permissions` uses the same sorted effective keys as `/me`. It combines catalog grants from assigned web roles with existing direct web grants, subject to account state and the admin prerequisite for restricted keys. An account with no web role retains identity access only. Its direct grants are dormant until it is assigned a web role. A disabled account has no effective permissions. Assignments preserve existing direct grants and leave other guards outside the web API. There is no direct-grant write endpoint. Resource checks also enforce parent scope, deletion state and personal ownership where applicable.

New accounts receive `user` atomically. Profile updates ignore role and permission input. Role replacement accepts an empty list for other accounts, including a disabled target, subject to the administrator membership invariant. Self-demotion and loss of the last active administrator are conflicts (`self_demotion`, `last_active_admin`). Changes apply on subsequent requests using existing SPA sessions and bearer tokens.

The [Phase E OpenAPI fixture](../tests/Fixtures/phase-e-openapi.json) covers the authorization additions. The [Phase D fixture](../tests/Fixtures/phase-d-openapi.json) retains regression coverage for the existing identity operations. Phase E uses positive canonical integer path IDs within the server's integer range. Invalid IDs return 404.

## Clients, catalogs and cases

All routes are under `/api/v1`. They use the existing Sanctum and active-identity requirements, the actor's locale, JSON and `Cache-Control: no-store`. Collections are complete arrays under `data`. There are no pagination parameters, links or totals.

| Method and path | Permission and response |
|---|---|
| GET `/clients`, `/clients/{client}` | `clients.view`. List ordered by name, then ID, or a single client. |
| POST `/clients`, PATCH `/clients/{client}` | `clients.manage`. Supply `name`, the only business field. The returned client has `id`, `name`, `created_at` and `updated_at`. POST returns 201. |
| DELETE `/clients/{client}` | `clients.manage` and the catalog policy. Returns 200 with `message` and `code: client_deleted`. Any referenced client, including references from trash, returns 409. |
| GET `/expedient-types` | `expedient-types.view`. Ordered by two-digit `code`, then ID. Each item has `id`, `name` and string `code`. |
| GET `/statuses` | `statuses.view`. Ordered by `position`, then ID. Each item has `id`, localized `name` and `position`. Labels fall back to the configured locale, then the literal stored name. |
| GET `/expedients`, `/expedients/{expedient}` | `expedients.view` via the case policy. Active cases only. All authorized users have global scope. |
| POST `/expedients` | `expedients.create`. Returns a 201 case with its server-assigned code. |
| PATCH `/expedients/{expedient}` | `expedients.update`. Returns the updated active case. Type changes retain its assigned code. Status changes append to the destination and increment the column version. |
| DELETE `/expedients/{expedient}` | `expedients.delete`. Moves an active case and its active tasks to trash. Returns `message` and `code: case_deleted`. |
| GET `/expedients/trash`, `/expedients/trash/{expedient}` | `expedients.restore` or an eligible `expedients.force-delete` grant. Trashed cases only. |
| POST `/expedients/{expedient}/restore` | `expedients.restore`. Returns the active case after restoring the parent and its cascade-marked tasks. |
| POST `/expedients/{expedient}/force-delete` | Reserved administrator with `expedients.force-delete`. Permanently removes a trashed case. Returns `message` and `code: case_force_deleted`. |

Numeric path IDs use the canonical positive server integer range. Authorization precedes resource lookup. Wrong lifecycle scope, repeated actions and missing IDs return 404. Unauthorized callers receive 401 or 403 without confirmation of record existence. Valid session writes require CSRF. The error envelope also retains 419, 422, 429 where limited and safe 500 handling. Conflicts use `client_name_conflict`, `client_referenced`, `annual_sequence_exhausted`, `annual_sequence_inconsistent` or `case_order_exhausted` with localized messages. Invalid references, malformed input and an identical requester and represented client are field validation errors.

Trim Unicode boundary whitespace from names and accept 1–255 characters. Internal spacing, case, accents and authored text are preserved. Client names are unique under the database's case- and accent-insensitive collation. Create requires `name`, `expedient_type_id`, `requester_client_id` and an explicit `status_id`. `description` and `represented_client_id` are optional and nullable. PATCH changes only supplied fields. The resulting client pair must differ, including on a partial update. Write IDs are positive JSON integers. Description is plain text, with a 65,535 UTF-8 byte limit from MySQL TEXT. Technical fields supplied by clients are ignored. Case writes reject `template_id`, `tags`, `tag_ids`, `move`, `preferences` and `uploads`. Use the dedicated tag, board and upload routes. The template-copy fields are available on POST only as documented below.

Case responses contain numeric ID and foreign keys, string `code`, name, description, selected type, requester, represented client and localized status summaries, `column_position`, `column_version` and UTC ISO 8601 timestamps. Only trash includes `deleted_at`. The resource omits the storage path and hidden task markers. Active and trash lists accept ID equality filters for `status_id`, `expedient_type_id`, `requester_client_id` and `represented_client_id`. `q` matches a literal substring of name or code up to 255 characters. Sort by `code` (default), `name`, `created_at` or `column_position`. Use `direction=asc` (default) or `desc`. Ascending ID breaks ties. Both lists also accept [tag filters and projection](#table-queries). Personal board visibility has no effect on these lists.

Install the shared status catalog through the existing seeder. Use the authorized type and client catalog endpoints to prepare values before case creation. The original schemas remain available as regression fixtures. [Phase F fixture](../tests/Fixtures/phase-f-openapi.json)

## Tasks and calendar

The [Phase G OpenAPI fixture](../tests/Fixtures/phase-g-openapi.json) retains the original request and response shapes. All paths below are relative to `/api/v1`. Lists return all matching data without pagination. Successful resources use the `data` envelope. Creates return 201. Deletion actions return `message` and `code`. Other successful actions return 200.

| Method and path | Behavior |
| --- | --- |
| GET, POST `/expedients/{expedient}/tasks` | List or create active tasks. Lists sort by shared status position and ID, then task position and ID. |
| GET `/expedients/{expedient}/tasks/trash`, GET `/expedients/{expedient}/tasks/trash/{task}` | List or read independently trashed tasks in an active case. Lists sort by deletion time descending, then ID ascending. |
| GET, PATCH, DELETE `/tasks/{task}` | Read, update or independently soft-delete an active task. |
| POST `/tasks/{task}/move` | Set the shared status and optionally insert at a visible one-based index after removing the moving task. Omit `position` to append. Changed explicit moves compact the destination. Source positions and an unchanged order are preserved. |
| POST `/tasks/{task}/restore`, POST `/tasks/{task}/force-delete` | Restore or permanently delete an independently trashed task under an active case. |
| GET, PUT `/tasks/{task}/assignees` | Read current assignments or replace the entire set with `user_ids`. An empty list clears assignments. Summaries expose `id`, `name` and `active`. Existing disabled assignees can be retained or removed. |
| GET `/tasks/{task}/assignee-candidates` | List active users under the assign grant, exposing `id` and `name` only. |
| GET, POST `/tasks/{task}/comments` | List comments oldest first with ascending ID as a tie-breaker, or add a comment as the authenticated actor. |
| GET, PATCH, DELETE `/tasks/{task}/comments/{comment}` | Read, edit or soft-delete an active comment. An authorized peer can edit and delete it. |
| GET `/tasks/{task}/comments/trash`, GET `/tasks/{task}/comments/trash/{comment}` | List or read trashed comments. Lists sort by deletion time descending, then ID ascending. |
| POST `/tasks/{task}/comments/{comment}/restore`, POST `/tasks/{task}/comments/{comment}/force-delete` | Restore or permanently delete a trashed comment under an active task and case. |
| GET, POST `/tasks/{task}/checklist` | List items ordered by position and ID, or append an item. |
| GET, PATCH, DELETE `/tasks/{task}/checklist/{item}` | Read, edit or physically delete a checklist item. |
| PUT `/tasks/{task}/checklist/order` | Replace the order with `item_ids` containing each current item exactly once. A stale set returns 409. |
| GET `/calendar/tasks` | List the current actor's assigned active dated tasks in active cases, with inclusive optional `from` and `to` filters. Sort by civil date, null time first, then time and ID. |

Task creation requires a trimmed 1–255 character name and an explicit positive JSON integer `status_id`. PATCH applies supplied fields only. It also requires `tasks.reorder` when changing the status. Names preserve internal spacing. Optional description is nullable text up to 65,535 UTF-8 bytes. Civil dates use strict `YYYY-MM-DD` within MySQL DATE range `1000-01-01` to `9999-12-31`. Time accepts `HH:mm` or `HH:mm:ss`, and responses return seconds. Clear a task's date and any existing time in the same PATCH. The calendar exposes `all_day` to distinguish null time from explicit midnight. Task lists have no query filters.

Comment writes require a nonblank plain-text `body` with the same byte limit and preserve authored spacing. Comment responses expose the original author's ID and name. Checklist items use a trimmed 1–255 character name and a JSON boolean `completed`, default false. Their position is managed by the server, and completion has no effect on the task status.

Write bodies that describe resources or operation parameters use JSON objects. Accepted fields are allowlisted. Technical fields such as task parent, stored position and comment author are ignored. Task create and PATCH reject `assignees`, `user_ids`, `start_date` and `end_date`. Calendar requests use the authenticated actor and reject owner/user override fields. Task responses include a localized status, minimal assigned users and UTC ISO 8601 timestamps. Trash includes `deleted_at`. The database's internal position and case cascade marker stay private. Render authored fields as text.

## Catalogs, templates and personal Kanban

`GET /expedient-types/{type}` uses the existing type projection and view grant. The manage grant permits creation with a boundary-trimmed `name` and a two-digit ASCII string `code`. PATCH accepts only `name`. A duplicate code returns `type_code_conflict`. Deleting a type referenced by a case (including trash) or template returns `type_referenced`. Successful deletion returns `type_deleted`.

`GET /statuses/{status}` uses the existing localized status projection. Only a reserved administrator with `statuses.manage` may create, rename, reorder or delete statuses. Creation appends to the catalog; renaming clears the seeded translations. `PUT /statuses/order` takes the full current `status_ids` list and returns the reordered catalog. A stale list returns `order_membership_conflict`. Deletion returns `status_referenced` if any case or task, including trash, references the status.

`/expedient-types/{type}/task-templates` and its nested `/{template}/checklist` support list, detail, creation, PATCH, removal and `PUT /order` within their respective scopes. Both require type view plus template view for reads or template management for writes. Templates take `name` and optional plain-text `description` up to 65,535 UTF-8 bytes. Items take `name`. Order payloads contain the complete `template_ids` or `item_ids` in the selected scope. Responses expose IDs, names, positions and UTC timestamps, plus the parent ID and template description where applicable. Deleting a template removes its checklist blueprint only.

Case POST adds optional strict boolean `copy_template` (default false). With true, require an explicit existing `template_status_id`, including when the selected type has no templates. Omit that field otherwise. PATCH accepts neither copy field. Copying requires case creation, case view, task creation, type view and task-template view. If the templates contain checklist items, the existing checklist policy also requires task view and checklist management. The case resource and independent storage outcome are returned with 201.

`GET /tags` and `GET /tags/{tag}` require tag view. Tag create, PATCH and removal use tag manage; the fields are a Unicode-boundary-trimmed `name` and `color` in six-digit RGB hex with a leading `#`, preserving hex letter case. MySQL compares names without case or accents. Tag deletion cascades its active and trashed case links. `GET /expedients/{expedient}/tags` requires case and tag view and returns tag resources. PUT requires case view and tag association and returns `data.tag_ids` in ascending ID order. A complete empty list clears links. Unknown IDs fail validation and leave the old membership intact. Standard F case payloads retain their existing fields. Case list tag filtering and opt-in tag fields are described under [table queries](#table-queries).

`GET /expedients/board` requires case view and personal Kanban management. The complete response contains shared statuses with `id`, localized `name`, catalog `position` and `expedients`, each with `id`, `code`, `name` and the actor's `hidden` flag. The entries include hidden active cases. Valid actor ranks sort first by rank, then by base position and ID. Entries with absent or stale ranks follow by base position and ID. Status columns sort by catalog position and ID. Reads leave preferences unchanged.

`GET|PATCH /expedients/{expedient}/preferences` returns `expedient_id`, the actor's valid `position` or null, and `hidden`. PATCH takes only an explicit boolean `hidden`. `POST /expedients/{expedient}/move` takes a strict integer `status_id` and optional positive integer `position`. The requested index includes hidden entries and is applied after removing the moving case. Omission appends. Same-column moves update personal ranks. Cross-column moves also require case update and use the global case status writer. The response contains the preference projection and `status_id`. The client must convert a visible-only drag position to the full column index.

### Shared case and task behavior

Tasks copied at case creation are immediately available through the task and checklist routes. Later template changes affect future copies. Global case moves retain each task's status and order. Personal board visibility applies to the case board, while ordinary task listing and the assigned calendar retain their own access rules.

## Case storage and uploads

Case creation returns 201 after the database commit, with the existing data and an additive storage object containing status, code, message and nullable incident_id. A failed storage status retains the case and its number. If the client loses the response, use the case lookup to locate the case and then retry provisioning against that case ID.

POST /api/v1/expedients/{id}/storage/retry accepts an empty request. A confirmed folder returns 200. Conflicts, unsafe or incomplete targets and contention return 409. An unavailable mount or unconfirmed I/O returns 503. This endpoint requires both case view access and case-files.upload.

POST /api/v1/expedients/{id}/uploads accepts one multipart file field and the same case permissions. A confirmed write returns 201 with upload_saved and the case ID. The initial allowlist is PDF, JPEG, PNG and WebP. The server checks extension, inspected media type and format signatures or image headers. The default size cap is 25 MiB and the default rate limit is 12 requests per minute per authenticated user. Invalid input returns 422 and oversize input returns 413 when it reaches the application. A proxy can reject the request earlier under its own response rules. Set PHP upload_max_filesize to the desired file limit and allow multipart overhead in PHP post_max_size and proxy or Apache request limits.

A duplicate name, including a Unicode case-folded equivalent, returns 409 upload_name_conflict. A lost response or interrupted upload can leave a file with that name. The API cannot confirm a second request as the same upload. Use a new name or have an operator inspect and resolve the existing content. The storage API reports outcomes without exposing filenames or server paths.

### Operational incidents

GET /api/v1/incidents and GET /api/v1/incidents/{id} require incidents.view. The list is unpaginated and ordered newest first, then by descending ID. Optional equality filters are case_code, operation and type. The response contains the incident ID, safe operation and type, a localized message, UTC creation time, case code snapshot and nullable case and actor IDs. Legacy values outside the known reason and operation sets receive generic labels and messages. Cases and actors may be removed while historical incidents remain visible.

## Audit history

Active administrators with the persisted reserved-role `audit.view` grant can read `GET /api/v1/audit` or `GET /api/v1/audit/{activity}`. Both accept a database-backed SPA session or a bearer token. JSON uses the `data` envelope and `Cache-Control: no-store`. Detail IDs use canonical positive decimal notation and authorization precedes lookup. An anonymous client gets 401, an unauthorized identity gets 403, and an authorized lookup of a missing or unsupported historical entry gets 404. Audit history is read-only.

The list is newest-first by UTC instant and ID. It accepts `from` and `to` as inclusive UTC calendar dates in `YYYY-MM-DD` format. The end defaults to today and the start defaults to six days before the end. The interval may span up to 31 dates. Other optional filters are `event`, `category`, `actor_id`, `subject_kind` with `subject_id`, and a nine-digit `case_code`. The list returns 422 `invalid_filters` for unsupported or invalid filters, `invalid_range` for an invalid range, or `narrow_filters` over 1,000 matched records. Unsupported historical rows are omitted. The list is unpaginated.

An entry includes its ID, stable event and category, UTC creation time, actor kind, ID and origin, subject kind and ID, optional case ID and code, normalized changes, safe metadata and operation UUID. Changes contain either `before` and `after` values or a `changed: true` marker. Use the stable event code for machine interpretation. Audit errors follow the signed-in user's ES/CA/EN locale. The Phase J OpenAPI fixture enumerates event and subject codes. The incident response contract gains `storage_audit_unrecorded` for a confirmed storage operation whose audit entry failed to persist.

## Table queries

Both case lists accept `tag_ids[]=12&tag_ids[]=34`. Send 1–100 distinct positive canonical integer IDs in repeated bracket notation. Results contain every selected tag, and a syntactically valid unknown tag ID yields an empty list. Tag criteria combine with case status, type, requesting client, represented client and literal search using AND. Only case callers with `tags.view` can use this filter.

Both case lists and both case detail reads accept the exact value `include=tags` with the same extra grant. Each case then contains a `tags` array of `id`, `name` and `color`, ordered by name and ascending ID. No membership returns an empty array. Omitting the option preserves the original case fields. Trash reads also require restore or restricted force-delete permission. Only dedicated tag routes change links.

| List | `q` fields | `sort` values | Default |
| --- | --- | --- | --- |
| Clients, tags | Name | `name`, `id` | `name asc` |
| Roles | Name | `name`, `id` | `id asc` |
| Managed users | Name, email | `name`, `email`, `id` | `id asc` |
| Case types | Name, code | `name`, `code`, `id` | `code asc` |

Use `direction=asc|desc`. Ascending ID resolves ties in non-ID sorts. Managed users may specify `active=1` or `active=0`. Search matches a literal substring up to 255 characters under MySQL's collation. The characters `%`, `_` and `!` stay literal. Case and type code comparisons use ASCII terms. Unknown query keys in these tables are ignored. Audit rejects unknown keys. Statuses, tasks, checklists, templates and the board keep their domain order.

## Consumer examples

For the browser, load the native CSRF cookie, send its decoded value in the header and keep using the first-party session. Use `/api/v1/me` for effective permission keys and locale. Controls can use those keys for display, while the server enforces access on each request.

```javascript
await fetch('/sanctum/csrf-cookie', { credentials: 'same-origin' })
const encoded = document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN='))?.slice(11)
const login = await fetch('/api/v1/auth/login', {
  method: 'POST',
  credentials: 'same-origin',
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-XSRF-TOKEN': decodeURIComponent(encoded ?? ''),
  },
  body: JSON.stringify({ email: 'sample@example.test', password: 'example input' }),
})
```

A mobile client sends its issued token in the Authorization header and keeps it in the platform credential store. Use synthetic hosts and an environment variable when exercising the contract.

```bash
curl 'https://expedflow.example/api/v1/me' -H "Authorization: Bearer ${EXPEDFLOW_TOKEN}"
curl -g 'https://expedflow.example/api/v1/expedients?status_id=2&tag_ids[]=12&tag_ids[]=34&include=tags' \
  -H "Authorization: Bearer ${EXPEDFLOW_TOKEN}"
```

Read `GET /api/v1/expedients/board` for ordered status columns. Use `PATCH /api/v1/expedients/42/preferences` with `{"hidden":false}` to show a case again. For a timed task use `PATCH /api/v1/tasks/81` with `{"scheduled_date":"2028-02-29","scheduled_time":"00:00"}`. Its time is returned as `00:00:00`. Use a null time for an all-day task.

If `POST /api/v1/expedients` returns 201 with a failed storage outcome, retain the returned `data.id` and `data.code`. The separate `storage` object can look like this.

```json
{
  "status": "failed",
  "code": "storage_template_missing",
  "message": "The storage template is missing.",
  "incident_id": 19
}
```

For a case with ID 42, issue `POST /api/v1/expedients/42/storage/retry` with no body. After storage is ready, upload one file part.

```bash
curl 'https://expedflow.example/api/v1/expedients/42/uploads' \
  -H "Authorization: Bearer ${EXPEDFLOW_TOKEN}" \
  -F 'file=@sample.pdf;type=application/pdf'
```

Audit readers can use `GET /api/v1/audit?from=2028-02-01&to=2028-02-29&case_code=202800105`. Handle errors by stable code. For example, `{"message":"Check the highlighted fields.","code":"validation_failed","errors":{"name":["The name field is required."]}}` represents validation. Use server text for localized messages and treat authored values as text. Use the case and upload acknowledgments to report storage state. The API exposes no file browsing, inventory, download or deletion.

## Domain error codes

| Surface | Status | Codes |
| --- | --- | --- |
| Accounts and roles | 409 | `email_conflict`, `self_disable`, `self_demotion`, `last_active_admin`, `role_name_conflict`, `system_role`, `role_assigned` |
| Password recovery | 422 | `invalid_reset_token` |
| Cases and clients | 409 | `annual_sequence_exhausted`, `annual_sequence_inconsistent`, `case_order_exhausted`, `client_name_conflict`, `client_referenced` |
| Catalogs and board | 409 | `type_code_conflict`, `type_referenced`, `status_referenced`, `tag_name_conflict`, `order_membership_conflict`, `board_membership_conflict` |
| Tasks and checklist | 409 | `task_status_changed`, `task_order_exhausted`, `task_checklist_membership_changed` |
| Storage | 409 | `storage_unsafe`, `storage_template_missing`, `storage_conflict`, `storage_directory_limit`, `storage_copy_limit`, `storage_busy`, `storage_not_ready`, `upload_name_conflict`, `storage_admission_changed` |
| Storage | 503 | `storage_unavailable`, `storage_configuration_invalid`, `storage_transfer_failed` |
| Audit | 404, 422 | `entry_missing`, `invalid_filters`, `invalid_range`, `narrow_filters` |

In a case creation response, the independent storage code can report a storage failure with HTTP 201. In retry or upload responses, the HTTP status describes that operation. An incident with `storage_audit_unrecorded` means a confirmed storage operation lacked its post-I/O audit insert. The confirmed operation remains successful.

## Compatibility and validation

Additive v1 fields and options require matching schemas and contract tests. Breaking changes require owner review and an explicit versioning strategy. Validate the canonical document, route parity and real API exchanges with `composer test:contract` after checking the dedicated MySQL connection. The older [B](../tests/Fixtures/phase-b-openapi.json), [D](../tests/Fixtures/phase-d-openapi.json), [E](../tests/Fixtures/phase-e-openapi.json), [F](../tests/Fixtures/phase-f-openapi.json), [G](../tests/Fixtures/phase-g-openapi.json), [H](../tests/Fixtures/phase-h-openapi.json), [I](../tests/Fixtures/phase-i-openapi.json) and [J](../tests/Fixtures/phase-j-openapi.json) fixtures remain regression evidence.
