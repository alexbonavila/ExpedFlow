# Phase K01 API v1 baseline

The Phase K baseline is `8226928aef720d17be869f7f51712a3a80e25ae0` on protected `main`. Phase J passed its PR CI at `3fd5e277421e82975f743aafc81e21bb8334ebcf` and its post-merge core gate at the baseline. The post-merge run skipped incremental mutation, extended performance and passive security by workflow design. [PR CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46186010258) · [Post-merge CI](https://github.com/alexbonavila/ExpedFlow/actions/runs/46193238040)

## Runtime inventory

`php artisan route:list --path=api/v1 --json` yielded 107 explicit method/path pairs. The paths below are relative to `/api/v1`. Laravel adds HEAD for GET and framework OPTIONS handling. Native `/sanctum/csrf-cookie`, the reset page and health routes sit outside this census. All path variables have the Laravel numeric route constraint. Controller lookups narrow them to canonical positive integers that fit PHP.

The routes run through global security headers and the API locale, HTTPS and cache middleware. Stateful Sanctum runs before route authentication. Authenticated routes apply active identity and route-specific permission middleware before resolving records. The rows show grants and transport or throttle exceptions in route declaration order. Instance policies enforce active or trash scope and parent membership. Writers recheck the applicable permissions under transaction locks.

Four operations accept unauthenticated requests: login, token issuance and the two recovery operations. Login and logout use the SPA session. Token revocation requires bearer credentials. Other protected operations accept either session or bearer credentials, with session precedence for stateful requests. Stateful writes require native CSRF. An action label in the access column is a named limiter where applicable.

There are 39 permission keys and eight restricted keys. The reserved active administrator boundary applies to `users.manage`, `roles.manage`, `roles.assign`, `statuses.manage`, `expedients.force-delete`, `tasks.force-delete`, `task-comments.force-delete` and `audit.view`. Audit additionally requires the explicit reserved-role grant. Case trash uses the listed OR rule. Task and comment trash retain their active parent requirements. Task PATCH that changes status requires `tasks.reorder`. Board moves across statuses require `expedients.update`. Template copy has its own template-read and task-create checks. See [security](SECURITY.md) for the domain policies.

An operation's fixture letters identify its request, response and component schemas under `tests/Fixtures/phase-*-openapi.json`. The status column comes from its latest fixture and is a starting point for canonical reconciliation. The older fixtures overlap on case creation, type listing and status listing. Phase B's scaffold operation is historical and outside the v1 runtime.

### audit (2)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/audit` | `AuditController@index` | audit.view | J | 200, 401, 403, 422 |
| GET | `/audit/{activity}` | `AuditController@show` | audit.view | J | 200, 401, 403, 404 |

### identity (8)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| POST | `/auth/forgot-password` | `PasswordRecoveryController@send` | identity.recovery | D | 200, 403, 419, 422, 429, 500 |
| POST | `/auth/login` | `SessionController@login` | SPA only, identity.credentials | D | 200, 401, 403, 419, 422, 429, 500 |
| POST | `/auth/logout` | `SessionController@logout` | SPA only | D | 200, 401, 403, 419, 500 |
| POST | `/auth/reset-password` | `PasswordRecoveryController@reset` | identity.recovery | D | 200, 403, 419, 422, 429, 500 |
| POST | `/auth/token` | `PersonalTokenController@store` | identity.credentials | D | 201, 401, 403, 419, 422, 429, 500 |
| DELETE | `/auth/token` | `PersonalTokenController@destroy` | — | D | 200, 401, 403, 419, 500 |
| GET | `/me` | `SessionController@show` | — | D | 200, 401, 403, 500 |
| PATCH | `/me/locale` | `LocalePreferenceController@update` | — | D | 200, 401, 403, 419, 422, 500 |

### calendar (1)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/calendar/tasks` | `TaskCalendarController` | expedients.view, tasks.view, calendar.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |

### clients (5)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/clients` | `ClientController@index` | clients.view | F | 200, 401, 403, 500 |
| POST | `/clients` | `ClientController@store` | clients.manage | F | 201, 401, 403, 409, 419, 422, 500 |
| GET | `/clients/{client}` | `ClientController@show` | clients.view | F | 200, 401, 403, 404, 500 |
| PATCH | `/clients/{client}` | `ClientController@update` | clients.manage | F | 200, 401, 403, 404, 409, 419, 422, 500 |
| DELETE | `/clients/{client}` | `ClientController@destroy` | clients.manage | F | 200, 401, 403, 404, 409, 419, 500 |

### expedient-types (5)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| POST | `/expedient-types` | `ExpedientTypeCatalogController@store` | expedient-types.manage | H | 201, 401, 403, 409, 419, 422, 429, 500 |
| GET | `/expedient-types` | `CaseLookupController@types` | expedient-types.view | F, H | 200, 401, 403, 429, 500 |
| GET | `/expedient-types/{type}` | `ExpedientTypeCatalogController@show` | expedient-types.view | H | 200, 401, 403, 404, 429, 500 |
| PATCH | `/expedient-types/{type}` | `ExpedientTypeCatalogController@update` | expedient-types.manage | H | 200, 401, 403, 404, 419, 422, 429, 500 |
| DELETE | `/expedient-types/{type}` | `ExpedientTypeCatalogController@destroy` | expedient-types.manage | H | 200, 401, 403, 404, 409, 419, 429, 500 |

### templates (12)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/expedient-types/{type}/task-templates` | `TaskTemplateController@index` | expedient-types.view, task-templates.view | H | 200, 401, 403, 404, 429, 500 |
| POST | `/expedient-types/{type}/task-templates` | `TaskTemplateController@store` | expedient-types.view, task-templates.manage | H | 201, 401, 403, 404, 409, 419, 422, 429, 500 |
| PUT | `/expedient-types/{type}/task-templates/order` | `TaskTemplateController@reorder` | expedient-types.view, task-templates.manage | H | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/expedient-types/{type}/task-templates/{template}` | `TaskTemplateController@show` | expedient-types.view, task-templates.view | H | 200, 401, 403, 404, 429, 500 |
| PATCH | `/expedient-types/{type}/task-templates/{template}` | `TaskTemplateController@update` | expedient-types.view, task-templates.manage | H | 200, 401, 403, 404, 419, 422, 429, 500 |
| DELETE | `/expedient-types/{type}/task-templates/{template}` | `TaskTemplateController@destroy` | expedient-types.view, task-templates.manage | H | 200, 401, 403, 404, 419, 429, 500 |
| GET | `/expedient-types/{type}/task-templates/{template}/checklist` | `TemplateChecklistController@index` | expedient-types.view, task-templates.view | H | 200, 401, 403, 404, 429, 500 |
| POST | `/expedient-types/{type}/task-templates/{template}/checklist` | `TemplateChecklistController@store` | expedient-types.view, task-templates.manage | H | 201, 401, 403, 404, 409, 419, 422, 429, 500 |
| PUT | `/expedient-types/{type}/task-templates/{template}/checklist/order` | `TemplateChecklistController@reorder` | expedient-types.view, task-templates.manage | H | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/expedient-types/{type}/task-templates/{template}/checklist/{item}` | `TemplateChecklistController@show` | expedient-types.view, task-templates.view | H | 200, 401, 403, 404, 429, 500 |
| PATCH | `/expedient-types/{type}/task-templates/{template}/checklist/{item}` | `TemplateChecklistController@update` | expedient-types.view, task-templates.manage | H | 200, 401, 403, 404, 419, 422, 429, 500 |
| DELETE | `/expedient-types/{type}/task-templates/{template}/checklist/{item}` | `TemplateChecklistController@destroy` | expedient-types.view, task-templates.manage | H | 200, 401, 403, 404, 419, 429, 500 |

### expedients (17)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/expedients` | `ExpedientController@index` | expedients.view | F | 200, 401, 403, 422, 500 |
| POST | `/expedients` | `ExpedientController@store` | expedients.create | F, H, I | 201, 401, 403, 409, 419, 422, 500 |
| GET | `/expedients/board` | `PersonalKanbanController@board` | expedients.view, kanban.manage | H | 200, 401, 403, 429, 500 |
| GET | `/expedients/trash` | `ExpedientController@trash` | expedients.restore OR expedients.force-delete | F | 200, 401, 403, 422, 500 |
| GET | `/expedients/trash/{expedient}` | `ExpedientController@showTrashed` | expedients.restore OR expedients.force-delete | F | 200, 401, 403, 404, 500 |
| GET | `/expedients/{expedient}` | `ExpedientController@show` | expedients.view | F | 200, 401, 403, 404, 500 |
| PATCH | `/expedients/{expedient}` | `ExpedientController@update` | expedients.update | F | 200, 401, 403, 404, 409, 419, 422, 500 |
| DELETE | `/expedients/{expedient}` | `ExpedientController@destroy` | expedients.delete | F | 200, 401, 403, 404, 419, 500 |
| POST | `/expedients/{expedient}/force-delete` | `ExpedientController@forceDelete` | expedients.force-delete | F | 200, 401, 403, 404, 419, 500 |
| POST | `/expedients/{expedient}/move` | `PersonalKanbanController@move` | expedients.view, kanban.manage | H | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/expedients/{expedient}/preferences` | `PersonalKanbanController@show` | expedients.view, kanban.manage | H | 200, 401, 403, 404, 429, 500 |
| PATCH | `/expedients/{expedient}/preferences` | `PersonalKanbanController@update` | expedients.view, kanban.manage | H | 200, 401, 403, 404, 419, 422, 429, 500 |
| POST | `/expedients/{expedient}/restore` | `ExpedientController@restore` | expedients.restore | F | 200, 401, 403, 404, 419, 500 |
| POST | `/expedients/{expedient}/storage/retry` | `SambaController@retry` | expedients.view, case-files.upload | I | 200, 401, 403, 404, 409, 419, 422, 503 |
| GET | `/expedients/{expedient}/tags` | `ExpedientTagController@index` | expedients.view, tags.view | H | 200, 401, 403, 404, 429, 500 |
| PUT | `/expedients/{expedient}/tags` | `ExpedientTagController@replace` | expedients.view, tags.associate | H | 200, 401, 403, 404, 419, 422, 429, 500 |
| POST | `/expedients/{expedient}/uploads` | `SambaController@upload` | samba.uploads, expedients.view, case-files.upload | I | 201, 401, 403, 404, 409, 413, 419, 422, 429, 503 |

### tasks (28)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| POST | `/expedients/{expedient}/tasks` | `TaskController@store` | expedients.view, tasks.create | G | 201, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/expedients/{expedient}/tasks` | `TaskController@index` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/expedients/{expedient}/tasks/trash` | `TaskLifecycleController@trash` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/expedients/{expedient}/tasks/trash/{task}` | `TaskLifecycleController@showTrashed` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| PATCH | `/tasks/{task}` | `TaskController@update` | expedients.view, tasks.view, tasks.update | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| DELETE | `/tasks/{task}` | `TaskLifecycleController@destroy` | expedients.view, tasks.view, tasks.delete | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/tasks/{task}` | `TaskController@show` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/tasks/{task}/assignee-candidates` | `TaskAssigneeController@candidates` | expedients.view, tasks.view, tasks.assign | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/tasks/{task}/assignees` | `TaskAssigneeController@index` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| PUT | `/tasks/{task}/assignees` | `TaskAssigneeController@replace` | expedients.view, tasks.view, tasks.assign | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/tasks/{task}/checklist` | `TaskChecklistController@index` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| POST | `/tasks/{task}/checklist` | `TaskChecklistController@store` | expedients.view, tasks.view, task-checklists.manage | G | 201, 401, 403, 404, 409, 419, 422, 429, 500 |
| PUT | `/tasks/{task}/checklist/order` | `TaskChecklistController@reorder` | expedients.view, tasks.view, task-checklists.manage | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/tasks/{task}/checklist/{item}` | `TaskChecklistController@show` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| PATCH | `/tasks/{task}/checklist/{item}` | `TaskChecklistController@update` | expedients.view, tasks.view, task-checklists.manage | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| DELETE | `/tasks/{task}/checklist/{item}` | `TaskChecklistController@destroy` | expedients.view, tasks.view, task-checklists.manage | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/tasks/{task}/comments` | `TaskCommentController@index` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| POST | `/tasks/{task}/comments` | `TaskCommentController@store` | expedients.view, tasks.view, task-comments.create | G | 201, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/tasks/{task}/comments/trash` | `TaskCommentController@trash` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/tasks/{task}/comments/trash/{comment}` | `TaskCommentController@showTrashed` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| GET | `/tasks/{task}/comments/{comment}` | `TaskCommentController@show` | expedients.view, tasks.view | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| PATCH | `/tasks/{task}/comments/{comment}` | `TaskCommentController@update` | expedients.view, tasks.view, task-comments.update | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| DELETE | `/tasks/{task}/comments/{comment}` | `TaskCommentController@destroy` | expedients.view, tasks.view, task-comments.delete | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| POST | `/tasks/{task}/comments/{comment}/force-delete` | `TaskCommentController@forceDelete` | expedients.view, tasks.view, task-comments.force-delete | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| POST | `/tasks/{task}/comments/{comment}/restore` | `TaskCommentController@restore` | expedients.view, tasks.view, task-comments.restore | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| POST | `/tasks/{task}/force-delete` | `TaskLifecycleController@forceDelete` | expedients.view, tasks.view, tasks.force-delete | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| POST | `/tasks/{task}/move` | `TaskController@move` | expedients.view, tasks.view, tasks.reorder | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| POST | `/tasks/{task}/restore` | `TaskLifecycleController@restore` | expedients.view, tasks.view, tasks.restore | G | 200, 401, 403, 404, 409, 419, 422, 429, 500 |

### incidents (2)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/incidents` | `SambaIncidentController@index` | incidents.view | I | 200, 401, 403, 422 |
| GET | `/incidents/{incident}` | `SambaIncidentController@show` | incidents.view | I | 200, 401, 403, 404 |

### permissions (1)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/permissions` | `RoleManagementController@permissions` | roles.manage | E | 200, 401, 403, 500 |

### roles (6)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/roles` | `RoleManagementController@index` | roles.manage | E | 200, 401, 403, 500 |
| POST | `/roles` | `RoleManagementController@store` | roles.manage | E | 201, 401, 403, 409, 419, 422, 500 |
| GET | `/roles/{role}` | `RoleManagementController@show` | roles.manage | E | 200, 401, 403, 404, 500 |
| PATCH | `/roles/{role}` | `RoleManagementController@update` | roles.manage | E | 200, 401, 403, 404, 409, 419, 422, 500 |
| DELETE | `/roles/{role}` | `RoleManagementController@destroy` | roles.manage | E | 200, 401, 403, 404, 409, 419, 500 |
| PUT | `/roles/{role}/permissions` | `RoleManagementController@replacePermissions` | roles.manage | E | 200, 401, 403, 404, 419, 422, 500 |

### statuses (6)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| POST | `/statuses` | `StatusCatalogController@store` | statuses.manage | H | 201, 401, 403, 409, 419, 422, 429, 500 |
| GET | `/statuses` | `CaseLookupController@statuses` | statuses.view | F, H | 200, 401, 403, 429, 500 |
| PUT | `/statuses/order` | `StatusCatalogController@reorder` | statuses.manage | H | 200, 401, 403, 409, 419, 422, 429, 500 |
| GET | `/statuses/{status}` | `StatusCatalogController@show` | statuses.view | H | 200, 401, 403, 404, 429, 500 |
| PATCH | `/statuses/{status}` | `StatusCatalogController@update` | statuses.manage | H | 200, 401, 403, 404, 419, 422, 429, 500 |
| DELETE | `/statuses/{status}` | `StatusCatalogController@destroy` | statuses.manage | H | 200, 401, 403, 404, 409, 419, 429, 500 |

### tags (5)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/tags` | `TagCatalogController@index` | tags.view | H | 200, 401, 403, 429, 500 |
| POST | `/tags` | `TagCatalogController@store` | tags.manage | H | 201, 401, 403, 409, 419, 422, 429, 500 |
| GET | `/tags/{tag}` | `TagCatalogController@show` | tags.view | H | 200, 401, 403, 404, 429, 500 |
| PATCH | `/tags/{tag}` | `TagCatalogController@update` | tags.manage | H | 200, 401, 403, 404, 409, 419, 422, 429, 500 |
| DELETE | `/tags/{tag}` | `TagCatalogController@destroy` | tags.manage | H | 200, 401, 403, 404, 419, 429, 500 |

### users (9)

| Method | Path | Controller action | Access | Fixture | Statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/users` | `UserManagementController@index` | users.manage | D | 200, 401, 403, 500 |
| POST | `/users` | `UserManagementController@store` | users.manage | D | 201, 401, 403, 409, 419, 422, 500 |
| GET | `/users/{user}` | `UserManagementController@show` | users.manage | D | 200, 401, 403, 404, 500 |
| PATCH | `/users/{user}` | `UserManagementController@update` | users.manage | D | 200, 401, 403, 404, 409, 419, 422, 500 |
| GET | `/users/{user}/authorization` | `UserAuthorizationController@show` | roles.assign | E | 200, 401, 403, 404, 500 |
| POST | `/users/{user}/disable` | `UserManagementController@disable` | users.manage | D | 200, 401, 403, 404, 409, 419, 422, 500 |
| POST | `/users/{user}/enable` | `UserManagementController@enable` | users.manage | D | 200, 401, 403, 404, 419, 422, 500 |
| PATCH | `/users/{user}/password` | `UserManagementController@password` | users.manage | D | 200, 401, 403, 404, 419, 422, 500 |
| PUT | `/users/{user}/roles` | `UserAuthorizationController@update` | roles.assign | E | 200, 401, 403, 404, 409, 419, 422, 500 |


## Contract gaps and acceptance

| Checkpoint | Baseline gap or verification target | Evidence |
| --- | --- | --- |
| K02 | Incoming JSON decoding and early errors can bypass normal validation or locale selection. Review conditional grants and authorization before lookup. | Real session and bearer HTTP tests, localized no-store errors and safe headers |
| K03 | General case tag filters and opt-in case tag projection were deferred. Applicable administrative catalog lists need usable table controls. | Guarded MySQL list and permission tests, stable ordering and query counts |
| K04 | Domain contracts live in separate fixtures. Case/task hierarchy, lifecycle, own calendar and personal board need combined evidence. | Real cross-domain request and response tests with audit assertions |
| K05 | Multipart, partial storage success, incident projections and audit bounds have specialized contracts. | Guarded HTTP integration and hosted real CIFS |
| K06 | No single machine-readable specification exists. | Offline OpenAPI validation and bidirectional runtime route parity |
| K07 | The fixtures represent each route but validation of actual successful paths is uneven. | Canonical HTTP coverage matrix, negative tests and query measurements |
| K08 | Consumer guidance mixes preliminary and current descriptions. | Reconciled docs, guarded combined checks and one candidate PR |

Collections are complete and unpaginated. Audit rejects over 1,000 matching rows. V1 uses JSON resource/action envelopes with separate identity, board and storage shapes. Error responses carry a stable code, a message localized in Spanish, Catalan or English, and field messages when validation supplies them. Keep explicit nulls where specified and keep case/type codes as strings. Tasks retain civil date and time values. Authenticated responses use the account locale. Pre-authentication locale is negotiated from Accept-Language with the application fallback, subject to the early-error check in K02.

### K02 transport verification

Malformed nonempty bodies advertised as JSON return 400 `bad_request` on matching v1 routes after applicable CSRF, authentication, permission and throttle middleware. Empty bodies and well-formed JSON retain endpoint-specific validation. The v1 renderer negotiates `Accept-Language` for early errors, including framework-generated 413, and retains the authenticated locale once selected. Limits enforced before PHP, such as a reverse proxy's request size limit, use that server's error response.

### K03 case and administration lists

Both case lists accept `tag_ids[]=12&tag_ids[]=34` for all-tag membership. Send 1–100 distinct positive decimal IDs in PHP bracket notation. An absent tag ID produces an empty collection. Both lists and both case detail reads accept the exact value `include=tags`. The projection returns `id`, `name` and `color`, ordered by name then ascending ID, and returns an empty array for an untagged case. Each option requires `tags.view` in addition to the applicable active or trash permission. Omitting the projection preserves the original case fields. Dedicated tag endpoints remain responsible for membership writes.

Applicable administration lists accept `q`, `sort` and `direction=asc|desc`. Results use the existing MySQL collation. The search is a literal substring of up to 255 characters, with literal `%`, `_` and `!`. Case type and case searches compare the ASCII code only for terms representable in ASCII. Sort ties use ascending ID. Unknown query parameters remain ignored for these lists.

| List | Search fields | Sort fields | Default |
| --- | --- | --- | --- |
| Clients, tags | Name | `name`, `id` | `name asc` |
| Roles | Name | `id`, `name` | `id asc` |
| Users | Name, email | `id`, `name`, `email` | `id asc` |
| Case types | Name, code | `code`, `name`, `id` | `code asc` |

The managed users list also accepts `active=1` or `active=0`. The assignee candidate API keeps its existing projection and query behavior. No pagination metadata is returned.

### K04 domain integration

The combined template and task flow in `TaskCatalogIntegrationTest` covers the represented client projection, tag link and filtered membership, template independence, mutable task lifecycle and peer comment edits. The author stays on the comment. Audit history retains the peer editor, original author and historical case and comment identities after permanent case deletion. Calendar reads use the current actor and reject a supplied `user_id`. Independent task trash remains distinct from case-cascade trash. The F/G/H fixtures remain the regression contracts for the original shapes.

### K05 storage and audit integration

`PhaseIContractTest` verifies case creation with failed and ready storage, explicit retry on the original case, multipart upload and the incident filter. It checks retained storage and historical incident and audit fields after permanent deletion. A denied upload leaves bytes, incidents and audit history unaffected. Ordinary tests use an isolated fixture for the mount boundary. Hosted storage integration remains the evidence for native CIFS.

A case 201 confirms the database case. Read `storage.status` for the independent post-commit result and use the same-case retry route when appropriate. Upload accepts one `file` part containing PDF, JPEG, PNG or WebP. The default content limit is 26,214,400 bytes and can be configured within the server's transport limits. Incident reads expose a localized projection. Audit reads require the reserved active administrator and explicit role grant, accept UTC calendar days, and reject more than 1,000 matching entries. Business audit writes share the database transaction. Confirmed external I/O and its audit insert have a separate failure window.

### K06 canonical specification

[OpenAPI v1](openapi/v1.json) uses OpenAPI 3.0.3 with 107 operations. The path begins with `/api/v1` exactly once and uses Laravel's parameter names. The parity check excludes only automatically added HEAD when GET shares the route. There is no explicit v1 OPTIONS route. Native CSRF preflight is documented in the authentication description and runs outside the v1 operation set.

| Family | Operations |
| --- | ---: |
| Accounts | 7 |
| Assignees | 3 |
| Audit | 2 |
| Calendar | 1 |
| Case types | 5 |
| Cases | 9 |
| Checklists | 6 |
| Clients | 5 |
| Comments | 9 |
| Identity | 8 |
| Incidents | 2 |
| Personal board | 4 |
| Roles and permissions | 9 |
| Statuses | 6 |
| Storage | 2 |
| Tags | 7 |
| Tasks | 10 |
| Templates | 12 |

Permission metadata lists all required keys, alternative trash keys, restricted keys and conditional policy checks. Explicit public identity operations have empty OpenAPI security requirements. Login still requires a first-party CSRF session. Logout uses the session and token revocation uses bearer credentials. Offline validation and route parity run with `composer test:contract` after the guarded database check.
