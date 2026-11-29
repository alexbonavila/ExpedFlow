# API v1 contract coverage

The contract suite validates successful requests and their responses for each of the 107 explicit v1 operations through Laravel. The same listener validates error responses on matched v1 routes. It checks private no-store and the absence of Location. The table records observed contract-suite statuses. The operation security and permissions are verified independently by runtime parity. Domain feature tests also verify policy, scope and transaction outcomes.

Requests use the actual HTTP method, path, headers, cookies, body, query and uploaded part. The test adapter maps PHP’s parsed tag_ids list to the OpenAPI parameter name tag_ids[]. The HTTP fixtures exercise repeated bracket notation. Native CSRF loading and missing CSRF are exercised by the real session flow, outside operation parity. Unmatched 404, method 405 with Allow, early 413, localized fallback and safe 500 have focused transport assertions.

## Accounts

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/users` | 200 | IdentityContractTest · Phase D identity, IdentityContractTest · account management | — |
| POST `/api/v1/users` | 201 | IdentityContractTest · account management | — |
| GET `/api/v1/users/{user}` | 200 | IdentityContractTest · Phase D identity | 404 |
| PATCH `/api/v1/users/{user}` | 200 | IdentityContractTest · account management | — |
| POST `/api/v1/users/{user}/disable` | 200 | IdentityContractTest · account management | 409 |
| POST `/api/v1/users/{user}/enable` | 200 | IdentityContractTest · account management | — |
| PATCH `/api/v1/users/{user}/password` | 200 | IdentityContractTest · account management | — |

## Assignees

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/tasks/{task}/assignee-candidates` | 200 | PhaseGContractTest · bearer | — |
| GET `/api/v1/tasks/{task}/assignees` | 200 | PhaseGContractTest · bearer | — |
| PUT `/api/v1/tasks/{task}/assignees` | 200 | PhaseGContractTest · bearer | — |

## Audit

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/audit` | 200 | PhaseIContractTest, PhaseJContractTest · audit permission, PhaseJContractTest · audit range and bounds, PhaseJContractTest · historical projections | 401, 422 |
| GET `/api/v1/audit/{activity}` | 200 | PhaseJContractTest · historical projections | 401, 403, 404 |

## Calendar

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/calendar/tasks` | 200 | PhaseGContractTest · bearer | — |

## Case types

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| POST `/api/v1/expedient-types` | 201 | PhaseHContractTest · catalog and board | — |
| GET `/api/v1/expedient-types` | 200 | PhaseFContractTest, PhaseHContractTest · catalog and board | — |
| GET `/api/v1/expedient-types/{type}` | 200 | PhaseHContractTest · catalog and board | — |
| PATCH `/api/v1/expedient-types/{type}` | 200 | PhaseHContractTest · catalog and board | — |
| DELETE `/api/v1/expedient-types/{type}` | 200 | PhaseHContractTest · catalog and board | 409 |

## Cases

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/expedients` | 200 | PhaseFContractTest, PhaseHContractTest · catalog and board | 401, 403 |
| POST `/api/v1/expedients` | 201 | PhaseFContractTest, PhaseHContractTest · catalog and board, PhaseIContractTest | 419, 422 |
| GET `/api/v1/expedients/trash` | 200 | PhaseFContractTest | — |
| GET `/api/v1/expedients/trash/{expedient}` | 200 | PhaseFContractTest, PhaseHContractTest · catalog and board | — |
| GET `/api/v1/expedients/{expedient}` | 200 | PhaseFContractTest, PhaseHContractTest · catalog and board | — |
| PATCH `/api/v1/expedients/{expedient}` | 200 | PhaseFContractTest | — |
| DELETE `/api/v1/expedients/{expedient}` | 200 | PhaseFContractTest, PhaseHContractTest · catalog and board, PhaseIContractTest | — |
| POST `/api/v1/expedients/{expedient}/force-delete` | 200 | PhaseFContractTest, PhaseIContractTest | 404 |
| POST `/api/v1/expedients/{expedient}/restore` | 200 | PhaseFContractTest | — |

## Checklists

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/tasks/{task}/checklist` | 200 | PhaseGContractTest · bearer | — |
| POST `/api/v1/tasks/{task}/checklist` | 201 | PhaseGContractTest · bearer | — |
| PUT `/api/v1/tasks/{task}/checklist/order` | 200 | PhaseGContractTest · bearer | 409 |
| GET `/api/v1/tasks/{task}/checklist/{item}` | 200 | PhaseGContractTest · bearer | — |
| PATCH `/api/v1/tasks/{task}/checklist/{item}` | 200 | PhaseGContractTest · bearer | — |
| DELETE `/api/v1/tasks/{task}/checklist/{item}` | 200 | PhaseGContractTest · bearer | — |

## Clients

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/clients` | 200 | IdentityContractTest · account management, PhaseFContractTest | 403 |
| POST `/api/v1/clients` | 201 | PhaseFContractTest, PhaseJContractTest · audit range and bounds, PhaseJContractTest · historical projections | 409 |
| GET `/api/v1/clients/{client}` | 200 | PhaseFContractTest | — |
| PATCH `/api/v1/clients/{client}` | 200 | PhaseFContractTest | — |
| DELETE `/api/v1/clients/{client}` | 200 | PhaseFContractTest, PhaseJContractTest · historical projections | — |

## Comments

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/tasks/{task}/comments` | 200 | PhaseGContractTest · bearer | — |
| POST `/api/v1/tasks/{task}/comments` | 201 | PhaseGContractTest · bearer | — |
| GET `/api/v1/tasks/{task}/comments/trash` | 200 | PhaseGContractTest · bearer | — |
| GET `/api/v1/tasks/{task}/comments/trash/{comment}` | 200 | PhaseGContractTest · bearer | — |
| GET `/api/v1/tasks/{task}/comments/{comment}` | 200 | PhaseGContractTest · bearer | — |
| PATCH `/api/v1/tasks/{task}/comments/{comment}` | 200 | PhaseGContractTest · bearer | — |
| DELETE `/api/v1/tasks/{task}/comments/{comment}` | 200 | PhaseGContractTest · bearer | — |
| POST `/api/v1/tasks/{task}/comments/{comment}/force-delete` | 200 | PhaseGContractTest · bearer | — |
| POST `/api/v1/tasks/{task}/comments/{comment}/restore` | 200 | PhaseGContractTest · bearer | — |

## Identity

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| POST `/api/v1/auth/forgot-password` | 200 | IdentityContractTest · Phase D identity | — |
| POST `/api/v1/auth/login` | 200 | IdentityContractTest · Phase D identity, IdentityContractTest · account management, PhaseGContractTest · session and CSRF, PhaseHContractTest · session and CSRF, PhaseJContractTest · audit permission | 419 |
| POST `/api/v1/auth/logout` | 200 | IdentityContractTest · Phase D identity | — |
| POST `/api/v1/auth/reset-password` | 200 | IdentityContractTest · account management | — |
| POST `/api/v1/auth/token` | 201 | IdentityContractTest · Phase D identity, IdentityContractTest · account management | 400 |
| DELETE `/api/v1/auth/token` | 200 | IdentityContractTest · account management | 400, 401 |
| GET `/api/v1/me` | 200 | IdentityContractTest · Phase D identity, IdentityContractTest · account management | 401 |
| PATCH `/api/v1/me/locale` | 200 | IdentityContractTest · Phase D identity | 422 |

## Incidents

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/incidents` | 200 | PhaseIContractTest | 403 |
| GET `/api/v1/incidents/{incident}` | 200 | PhaseIContractTest | — |

## Personal board

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/expedients/board` | 200 | PhaseHContractTest · catalog and board | 401, 403 |
| POST `/api/v1/expedients/{expedient}/move` | 200 | PhaseHContractTest · catalog and board | — |
| GET `/api/v1/expedients/{expedient}/preferences` | 200 | PhaseHContractTest · catalog and board, PhaseHContractTest · session and CSRF | — |
| PATCH `/api/v1/expedients/{expedient}/preferences` | 200 | PhaseHContractTest · catalog and board, PhaseHContractTest · session and CSRF | 419, 422 |

## Roles and permissions

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/permissions` | 200 | AuthorizationContractTest · Phase E authorization | — |
| GET `/api/v1/roles` | 200 | AuthorizationContractTest · Phase E authorization | 401, 403 |
| POST `/api/v1/roles` | 201 | AuthorizationContractTest · Phase E authorization, IdentityContractTest · account management | 422 |
| GET `/api/v1/roles/{role}` | 200 | AuthorizationContractTest · Phase E authorization | 404 |
| PATCH `/api/v1/roles/{role}` | 200 | AuthorizationContractTest · Phase E authorization | 409 |
| DELETE `/api/v1/roles/{role}` | 200 | AuthorizationContractTest · Phase E authorization | 409 |
| PUT `/api/v1/roles/{role}/permissions` | 200 | AuthorizationContractTest · Phase E authorization, IdentityContractTest · account management | 422 |
| GET `/api/v1/users/{user}/authorization` | 200 | AuthorizationContractTest · Phase E authorization | — |
| PUT `/api/v1/users/{user}/roles` | 200 | AuthorizationContractTest · Phase E authorization, IdentityContractTest · account management | 409, 419 |

## Statuses

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| POST `/api/v1/statuses` | 201 | PhaseHContractTest · catalog and board | — |
| GET `/api/v1/statuses` | 200 | PhaseFContractTest | — |
| PUT `/api/v1/statuses/order` | 200 | PhaseHContractTest · catalog and board | — |
| GET `/api/v1/statuses/{status}` | 200 | PhaseHContractTest · catalog and board | — |
| PATCH `/api/v1/statuses/{status}` | 200 | PhaseHContractTest · catalog and board | — |
| DELETE `/api/v1/statuses/{status}` | 200 | PhaseHContractTest · catalog and board | 409 |

## Storage

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| POST `/api/v1/expedients/{expedient}/storage/retry` | 200 | PhaseIContractTest | 409, 503 |
| POST `/api/v1/expedients/{expedient}/uploads` | 201 | PhaseIContractTest | 401, 403, 409, 422 |

## Tags

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/expedients/{expedient}/tags` | 200 | PhaseHContractTest · catalog and board | — |
| PUT `/api/v1/expedients/{expedient}/tags` | 200 | PhaseHContractTest · catalog and board | — |
| GET `/api/v1/tags` | 200 | PhaseHContractTest · catalog and board | 401 |
| POST `/api/v1/tags` | 201 | PhaseHContractTest · catalog and board | — |
| GET `/api/v1/tags/{tag}` | 200 | PhaseHContractTest · catalog and board | — |
| PATCH `/api/v1/tags/{tag}` | 200 | PhaseHContractTest · catalog and board | — |
| DELETE `/api/v1/tags/{tag}` | 200 | PhaseHContractTest · catalog and board | — |

## Tasks

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| POST `/api/v1/expedients/{expedient}/tasks` | 201 | PhaseGContractTest · bearer, PhaseGContractTest · session and CSRF | 419, 422 |
| GET `/api/v1/expedients/{expedient}/tasks` | 200 | PhaseGContractTest · bearer | 401 |
| GET `/api/v1/expedients/{expedient}/tasks/trash` | 200 | PhaseGContractTest · bearer | — |
| GET `/api/v1/expedients/{expedient}/tasks/trash/{task}` | 200 | PhaseGContractTest · bearer | 404 |
| PATCH `/api/v1/tasks/{task}` | 200 | PhaseGContractTest · bearer, PhaseGContractTest · session and CSRF | 403, 422 |
| DELETE `/api/v1/tasks/{task}` | 200 | PhaseGContractTest · bearer | — |
| GET `/api/v1/tasks/{task}` | 200 | PhaseGContractTest · bearer | 401, 403, 404 |
| POST `/api/v1/tasks/{task}/force-delete` | 200 | PhaseGContractTest · bearer | — |
| POST `/api/v1/tasks/{task}/move` | 200 | PhaseGContractTest · bearer | — |
| POST `/api/v1/tasks/{task}/restore` | 200 | PhaseGContractTest · bearer | — |

## Templates

| Operation | Success | Contract tests with success | Observed errors |
| --- | --- | --- | --- |
| GET `/api/v1/expedient-types/{type}/task-templates` | 200 | PhaseHContractTest · catalog and board | — |
| POST `/api/v1/expedient-types/{type}/task-templates` | 201 | PhaseHContractTest · catalog and board | — |
| PUT `/api/v1/expedient-types/{type}/task-templates/order` | 200 | PhaseHContractTest · catalog and board | — |
| GET `/api/v1/expedient-types/{type}/task-templates/{template}` | 200 | PhaseHContractTest · catalog and board | — |
| PATCH `/api/v1/expedient-types/{type}/task-templates/{template}` | 200 | PhaseHContractTest · catalog and board | — |
| DELETE `/api/v1/expedient-types/{type}/task-templates/{template}` | 200 | PhaseHContractTest · catalog and board | — |
| GET `/api/v1/expedient-types/{type}/task-templates/{template}/checklist` | 200 | PhaseHContractTest · catalog and board | — |
| POST `/api/v1/expedient-types/{type}/task-templates/{template}/checklist` | 201 | PhaseHContractTest · catalog and board | — |
| PUT `/api/v1/expedient-types/{type}/task-templates/{template}/checklist/order` | 200 | PhaseHContractTest · catalog and board | — |
| GET `/api/v1/expedient-types/{type}/task-templates/{template}/checklist/{item}` | 200 | PhaseHContractTest · catalog and board | 404 |
| PATCH `/api/v1/expedient-types/{type}/task-templates/{template}/checklist/{item}` | 200 | PhaseHContractTest · catalog and board | — |
| DELETE `/api/v1/expedient-types/{type}/task-templates/{template}/checklist/{item}` | 200 | PhaseHContractTest · catalog and board | — |

## Representative guarded MySQL reads

The same authenticated bearer makes the requests with 1 and 25 matching rows using synthetic fixtures. SELECT counts include authentication, permission and resource queries. The token last-used write is excluded. Task detail reads the same task in both fixtures. Response size is the JSON byte count. Wall times are individual local observations without threshold assertions.

| Read | SELECTs at both sizes | Bytes at 1 / 25 | Milliseconds at 1 / 25 |
| --- | ---: | ---: | ---: |
| Cases | 7 | 474 / 11655 | 13.54 / 18.76 |
| Cases with tag filter | 8 | 474 / 11655 | 21.33 / 38.76 |
| Cases with filter and tag projection | 9 | 530 / 13055 | 19.23 / 43.01 |
| Clients | 4 | 131 / 3058 | 8.95 / 25.98 |
| Board | 8 | 135 / 1692 | 18.95 / 19.37 |
| Calendar | 7 | 184 / 4376 | 30.4 / 29.73 |
| Task list | 10 | 356 / 8692 | 29.69 / 32.82 |
| Task detail | 10 | 354 / 354 | 31.14 / 27.59 |
| Audit range | 4 | 366 / 8933 | 11.76 / 14.81 |

The case filter adds one permission SELECT and filters membership in the main SQL query. The requested projection adds one eager-loading SELECT for the entire result set. The existing composite membership key supports unique associations.
