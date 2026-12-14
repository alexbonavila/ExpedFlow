# ExpedFlow

Self-hosted case, task and business workflow management system.

ExpedFlow is an internal Laravel application designed for self-managed Apache, PHP and MySQL installations. It exposes a versioned JSON API used by its Vue web client and intended for the future Android client. The server verifies a private Linux CIFS mount for case provisioning, retry and uploads. The application never lists, downloads or deletes share contents.

Protected main includes phases A–Q. The Spanish, Catalan and English web application supports session authentication and recovery, account and role administration, audit history, clients, cases, catalogs, templates, incidents, personal case boards, shared task boards, assignments, comments, checklists, the assigned calendar, searchable tables and CSV export.

[Phase Q.1](docs/DEVELOPMENT_PLAN.md#phase-q1-maintenance-ledger) is a maintenance candidate pending validation and owner review. Installation and the first stable release belong to Phase R. Android requires separate Phase S approval. [CI evidence](docs/CI.md#phase-q-results-and-december-incident)

## Development setup

Use PHP 8.4 with PDO MySQL, Composer, MySQL 8.4, and the Node LTS version in `.node-version`.

```sh
composer install --no-interaction
npm ci
npm run build
```

In Codex, source `/workspace/.expedflow-runtime/activate.sh` in each Bash shell before running PHP, Composer, Artisan or project tests. For a new local development environment, copy `.env.example` to `.env`, set your local database connection and run `php artisan key:generate` and initialize the empty development database with `php artisan migrate --seed`. Follow the separate [testing database setup and guard](docs/TESTING.md) before running database tests. Use synthetic data in the disposable test services.

```sh
composer lint
composer analyse
APP_ENV=testing php tests/Support/check-database.php && APP_ENV=testing composer test
npm run lint
npm run format:check
npm run typecheck
npm test
```

The [test guide](docs/TESTING.md) also covers coverage, mutation, three-engine Playwright testing, accessibility, performance and the disposable CIFS mount. The [CI guide](docs/CI.md) describes job frequency, gate behavior and the branch rules. The [security guide](docs/SECURITY.md) describes the audits and passive ZAP baseline.

Open the application root on the configured `APP_URL`. Use HTTPS for the real browser session, and keep the SPA and API on the same origin. Run `npm run build` for locally bundled production assets or `npm run dev` alongside Laravel for frontend development. The disposable browser harness serves the compiled bundle on loopback.

The security guide covers administrator initialization and the SMTP recovery worker. The identity contract describes session and bearer integration. [Security guide](docs/SECURITY.md#initialize-the-first-administrator) · [Identity contract](docs/API.md#identity-and-accounts)

## Project documentation

| Document | Contents |
| --- | --- |
| [Agent instructions](AGENTS.md) | Repository rules for development agents |
| [Contributing](CONTRIBUTING.md) | Local validation, Git workflow and review |
| [Requirements](docs/REQUIREMENTS.md) | Confirmed product scope |
| [Architecture](docs/ARCHITECTURE.md) | Stack, responsibilities and integration |
| [Database](docs/DATABASE.md) | Implemented schema and invariants |
| [API](docs/API.md) | 107 operations and [OpenAPI v1](docs/openapi/v1.json) |
| [Coding standards](docs/CODING_STANDARDS.md) | Quality and design conventions |
| [Development plan](docs/DEVELOPMENT_PLAN.md) | Phases, dependencies and acceptance criteria |
