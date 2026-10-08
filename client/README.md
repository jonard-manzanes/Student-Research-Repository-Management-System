# Research Repository Frontend

React 19 + TypeScript application built with Vite 8, React Router, and Tailwind CSS 4. It provides public repository pages and Student, Adviser, Department Head, and Administrator workspaces.

## Installation and commands

Run `npm install` in `client/`, then:

| Command | Purpose |
|---|---|
| npm run dev | Vite development server |
| npm run build | TypeScript project checks and production build into dist |
| npm run lint | ESLint |
| npm test | Student manuscript API/error/invalidation tests with node:test |
| npm run preview | Preview production build |

Run the backend separately; see `../backend/README.md`.

## Environment and API configuration

The existing manuscript and adviser services currently use `http://localhost:5000` directly. No frontend environment variable is required or introduced. Configure the backend through its `.env`. Other services retain their current API configuration.

## Folder structure

- `src/pages/`: public, student, adviser, department_head, administrator route pages.
- `src/components/`: shared UI, navigation, Student, and workspace presentation.
- `src/types/`: auth, submission, review, and student manuscript response/query types.
- `src/services/`: authentication, manuscript submissions/reads, and adviser API requests.
- `src/hooks/`: authentication and reusable student resource loading.
- `src/contexts/`: session state and expiry events.
- `src/auth/`: role mapping and protected routes.
- `src/routes/AppRoutes.tsx`: existing route registration.
- `src/layouts/`: shared and role layouts.
- `src/assets/`, `src/config/`, `src/data/`: existing assets/configuration/static data.
- `src/index.css`, `src/theme.css`: common styles and EVSU tokens.
- `tests/`: frontend service tests.

## Application routing and roles

Public routes: /, /explore, /explore/:id, /verify, /about, /login, /register.

Student workspace: /student, /student/manuscripts, /student/manuscripts/:id, /student/submit, /student/repository, /student/notifications, /student/profile, /student/revisions, /student/versions.

Adviser workspace: /adviser with reviews, reviews/:id, advisees, repository, history, profile.

Department Head workspace: /head with manuscripts, manuscripts/:id, approvals, repository, analytics, reports, notifications, profile.

Administrator workspace: /admin with users, repository, digital-preservation, qr-verification, activity-logs, settings, profile. /administrator redirects to /admin.

The integration does not add or change application routes. Route protection and authentication remain in the existing AuthProvider/ProtectedRoute. Backend resource authorization remains authoritative.

## Shared components

Student pages reuse StudentPage, StudentSection, StudentEmptyState, Card, Button, LoadingState and ErrorState. Other roles retain the shared workspace presentation components. Shared interfaces live in `src/types/`; requests are centralized in services.

## Student API integration

- Dashboard calls GET /api/manuscripts/dashboard for actual owner/member manuscript totals, submitted/draft counts, pending reviews, revision counts, approved/archived counts, required actions, recent manuscripts, and recorded updates.
- My Manuscripts calls GET /api/manuscripts with backend title search, status filtering, stable sorting, and pagination (10 items/page). Search is applied with Search/Enter; changing sort/status resets to page 1.
- Details call GET /api/manuscripts/:id for actual metadata, authors, reviews, revision requests, and version history.
- PDF downloads call GET /api/manuscripts/:id/file with the session bearer token; files are not linked directly to private storage URLs.
- Owned drafts open through the existing /student/submit route with ?draft=<id>. The form loads actual values and retains any saved PDF unless a replacement is attached.
- Existing POST /api/manuscripts/drafts and POST /api/manuscripts save/submit those drafts. Co-authors can read but cannot edit another student's draft.
- Revision actions open actual requested changes on the manuscript detail page. The backend has no revised-version upload endpoint, so the UI does not offer a fake revision-submission action.
- #revision-requests and #version-history links scroll to the corresponding loaded details.

`src/types/studentManuscript.ts` describes queries and responses. `src/utils/studentManuscript.ts` centralizes status labels/tones and date presentation. Summary/filter definitions are shared by the backend, so counts and listing use the same authorized dataset.

## Loading, errors, and data consistency

`useStudentResource` handles abortable loading, errors, retries, and discarding obsolete responses. Private data is not cached. Pages fetch on mount and refetch on focus, visibility return, and the manuscripts-changed event dispatched by successful draft saves/submissions. Navigating back after changes therefore fetches fresh records. Failed operations do not dispatch invalidation. A 401 uses the existing auth:session-expired event.

Loading/error/empty states replace invented counts and sample activity. Empty dashboards show zero counts and explanatory empty sections.

## Mock data and remaining scope

Dashboard, My Manuscripts, and Manuscript Detail no longer use hardcoded manuscript data. The submission form uses real backend options and saved drafts. Other pre-existing placeholder pages, including standalone Notifications, Revision Requests, Versions and some other-role summaries, remain outside this integration; do not interpret their sample data as database-backed features.

## Styling, responsiveness, and EVSU theme

Existing EVSU colors remain in theme.css. Student layouts retain their shared cards, typography, spacing and responsive grids. Search controls and actions wrap on small screens; manuscript metadata uses the existing responsive definition-list layout. No decorative icons were introduced.

## Production build and testing

`npm run build` runs tsc -b and Vite. `npm run lint` runs the configured ESLint checks. `npm test` tests actual frontend request construction, auth/session errors, aborted requests, PDF requests and mutation invalidation using node:test and the existing TypeScript dependency. No new packages are required.

Backend `npm test` also exercises the actual frontend services end to end against Express and an isolated MySQL database. R2 operations are stubbed in those tests. Browser rendering/responsive behavior and live R2 downloads require separate browser/storage verification; service tests do not claim visual coverage.
