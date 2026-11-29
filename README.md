# ExpedFlow

Self-hosted case, task and business workflow management system.

ExpedFlow is an internal Laravel application designed for self-managed Apache, PHP and MySQL installations. It exposes a versioned JSON API used by its Vue web client and intended for the future Android client. The product will use an organization's Samba share for its files.

Phase K consolidated the versioned backend API on protected `main`. Phase L adds the same-origin Vue application shell, sign-in, sign-out, password recovery and Spanish, Catalan and English language preferences. [Development plan](docs/DEVELOPMENT_PLAN.md) · [Verification record](docs/CI.md)

## Development setup

Use PHP 8.4 with PDO MySQL, Composer, MySQL 8.4, and the Node LTS version in `.node-version`.

```sh
composer install --no-interaction
npm ci
npm run build
```

In Codex, source `/workspace/.expedflow-runtime/activate.sh` in each Bash shell before running PHP, Composer, Artisan or project tests. For local development, copy `.env.example` to `.env`, set your local database connection and generate an application key. Follow the separate [testing database setup and guard](docs/TESTING.md) before running database tests. Use synthetic data in the disposable test services.

```sh
composer lint
composer analyse
composer test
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
| [Database](docs/DATABASE.md) | Planned schema and invariants |
| [API](docs/API.md) | Conventions and preliminary contracts |
| [Coding standards](docs/CODING_STANDARDS.md) | Quality and design conventions |
| [Development plan](docs/DEVELOPMENT_PLAN.md) | Phases, dependencies and acceptance criteria |
