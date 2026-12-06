# Student Research Repository Management System

A research repository for students, advisers, department heads, and administrators. Features include manuscript submissions and version history, review and revision workflows, repository search, historical archives, and QR verification.

## Documentation

- [Dependency list](DEPENDENCIES.md): runtime requirements and all direct packages with declared versions.
- [Configuration instructions](CONFIGURATION.md): installation, database, environment, storage, email, web, and mobile setup.
- [Backend reference](backend/README.md), [web reference](client/README.md), and [mobile reference](mobile/README.md).

## Project structure

| Directory | Contents |
|---|---|
| `backend/` | Express API, MySQL queries, migrations, workers, and tests |
| `client/` | React, TypeScript, Vite, and Tailwind web app |
| `mobile/` | React Native, Expo SDK 57, and Expo Router app |
| `docs/` | User manuals and supporting documentation |

The backend uses JWT authentication and private Cloudflare R2 storage, with permanent local PDF copies. Additional integrations support email, grammar checking, AI assistance, and mobile push notifications.

## Getting started

Use Node.js 22.13+ on the 22.x line, or a compatible newer release, npm, and MySQL 8.0. Complete the [configuration guide](CONFIGURATION.md) before starting: backend startup applies migrations to the configured database.

Install from the repository root:

```powershell
npm --prefix backend ci
npm --prefix client ci
# Optional mobile app
npm --prefix mobile ci
```

Run each application in a separate terminal:

```powershell
npm --prefix backend run dev
npm --prefix client run dev
# Optional mobile app
npm --prefix mobile start
```

The API defaults to `http://localhost:5000`. Vite normally serves the web app at `http://localhost:5173` and proxies `/api` to the backend. Configure mobile explicitly to connect to your local API.

## Manuscript workflow

Students save drafts and submit for adviser review. Advisers request revisions or approve manuscripts for department head review. Final approval leads to repository publication and QR verification. Permissions depend on role, assignment, ownership, and manuscript status.

## Validation

Run from the repository root:

```powershell
npm --prefix backend test
npm --prefix client test
npm --prefix client run lint
npm --prefix client run build
npm --prefix mobile run typecheck
npm --prefix mobile run lint
npm --prefix mobile run test:demo
npm --prefix mobile run test:ui
npm --prefix mobile run test:presence
```

Verify configured integrations manually too: database connectivity, email delivery, login, PDF upload/download, submissions, reviews, and mobile connectivity. Automated checks do not verify deployed services or credentials.
