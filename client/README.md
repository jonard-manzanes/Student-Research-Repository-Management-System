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
- My Manuscripts calls GET /api/manuscripts with backend title search, status filtering, stable sorting, and pagination (10 items/page). Title search updates after a 350 ms debounce; changing search, sort, or status resets to page 1. Cards use existing status/permissions for actions. Revision cards fetch the existing detail endpoint for actual active revision feedback and deadlines, with a separate retry when details fail. Calendar deadlines are overdue after their local due day; missing deadlines show "Not set".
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

Dashboard, My Manuscripts, and Manuscript Detail no longer use hardcoded manuscript data. The submission form uses real backend options and saved drafts. Other pre-existing placeholder pages, including standalone Revision Requests, Versions and some other-role summaries, remain outside this integration; do not interpret their sample data as database-backed features.

## Styling, responsiveness, and EVSU theme

Existing EVSU colors remain in theme.css. Student layouts retain their shared cards, typography, spacing and responsive grids. Search controls and actions wrap on small screens; manuscript metadata uses the existing responsive definition-list layout. No decorative icons were introduced.

## Production build and testing

`npm run build` runs tsc -b and Vite. `npm run lint` runs the configured ESLint checks. `npm test` tests actual frontend request construction, auth/session errors, aborted requests, PDF requests and mutation invalidation using node:test and the existing TypeScript dependency. No new packages are required.

Backend `npm test` also exercises the actual frontend services end to end against Express and an isolated MySQL database. R2 operations are stubbed in those tests. Browser rendering/responsive behavior and live R2 downloads require separate browser/storage verification; service tests do not claim visual coverage.

## Student workspace refinements

My Manuscripts retains server-side title search, status groups, sorting, pagination, permission-aware draft editing, detail links, feedback links, and version history. Compact cards separate concise status labels from the current review stage without changing workflow values. Revision deadlines appear only when supplied by the detail API; overdue means before today, and due soon means today through the next three calendar days. Submit Revision remains unavailable because there is no revision-upload endpoint or corresponding permission.

Notifications reuses GET /api/manuscripts/dashboard updates instead of sample records. The existing feed returns at most eight recent mixed notification/activity/submission/review events, not a complete notification history. All shows these events; Unread and Read match only recorded is_read values 0 and 1. Events with a null read state remain in All. Items show descriptions, recorded timestamps, and existing manuscript-detail links. Loading, retry, refresh, and filtered empty states use shared components. Mark as Read and Mark All as Read are omitted because the backend exposes no read-state mutation endpoint.

My Profile uses the existing AuthContext name and email, matching the workspace header. Academic program and department names are resolved from the authenticated student record returned by GET /api/manuscripts/options. All academic fields are read-only. Student numbers and profile-level adviser assignments are not returned by the available APIs and show unavailable placeholders; the internal user ID is not presented as a student number. There is no profile-update endpoint, so no edit controls are shown. Styles are scoped to these student pages and retain EVSU tokens with mobile wrapping and keyboard focus indicators.

Verification: TypeScript/production build, ESLint, and twelve client tests passed, including notification read-state filters, deadline urgency boundaries, concise card stages, and existing navigation/permissions. Browser viewport checks were unavailable in this session.

## Student Manuscript Details

The details page keeps GET /api/manuscripts/:id and the existing authorization/refresh hook. Its Manuscript Details header shows the full title, status, latest version and back navigation. Progress is derived from the actual workflow state and current-version review evidence; drafts remain unsubmitted, revisions stay at the requesting review stage, and rejected manuscripts do not imply final approval. Information uses a compact responsive grid with separate research metadata, a feedback/revision timeline, and recorded version history. Existing #revision-requests and #version-history links remain supported.

Matching revision/review decisions are combined only when role, exact remarks and recorded timestamps agree unambiguously. Reviewer identity, review version, request state and deadline are retained; unrelated or ambiguous records remain separate. Unmatched revision records show Version not recorded because that API response omits its version reference and reviewer identity. Revision notices appear only in eligible revision states and calculate calendar days remaining from recorded due dates. There is no revision-upload API or supported submission flow; the Feedback & Revisions tab shows a brief availability note when revision is required, without an unsupported submission button.

Latest PDF download and preview both use the existing bearer-authenticated GET /api/manuscripts/:id/file endpoint. Preview uses a local PDF blob URL instead of private storage links, cleans up URLs on close/unmount, and cancels obsolete requests. Loading/error messages and the original download action remain available. The file API serves only the latest version, so historical versions never link to the current PDF as if it were their file. Version dates are labelled Uploaded because the API provides created_at rather than a per-version submitted_at. Historical PDF access requires backend support.

Verification: TypeScript/production build, lint, and seventeen client tests cover workflow progression, rejection evidence, conservative feedback merging, calendar deadline calculations, authenticated PDF reads and cancellation, plus prior student behaviors. Browser viewport and embedded PDF rendering checks were unavailable in this session.

The details feedback timeline also provides All feedback, Revision requests, and Review decisions filters with filtered empty states. A merged request/decision remains one record in All and is available through either relevant filter. The full manuscript title wraps beneath the main heading. The preview toggle remains focusable while open so closing the PDF restores keyboard focus correctly.

## Student Research Repository

The Student listing reuses the existing public repository sample collection and its shared research fields. Cards open the existing /explore/:id details page through a single keyboard-accessible link. They show up to three authors (with a remaining count), program, a three-line abstract preview, up to three keywords, and a Public or Institutional badge. Institutional is the Student presentation of the existing Restricted status; the details page still exposes only the abstract and public metadata for restricted sample records. No manuscript access or API contract changes are introduced.

Search matches title, authors, keywords, abstract, department, program and any supplied research domain. Advanced search expands or collapses Program, Department, Publication year, Research domain and Access level filters; selections combine with the query and remain applied when collapsed. Search and filters are stored in the URL. Missing metadata is omitted. The sample collection has no separate domain field, so the domain filter is disabled with an explanation until a domain is supplied; departments and research types are not relabelled as domains. This listing remains sample-data-backed, not connected to a repository API.

## Tabbed Manuscript Details

The Student details page uses Overview, Feedback & Revisions, and Version History tabs, reusing the existing detail API, Student sections, feedback component and authenticated PDF hook. A My Manuscripts / Manuscript Details breadcrumb replaces the back button. The full title, workflow status, latest version, current review stage and valid active revision deadline appear in the header. Overview contains compact progress, a role/date summary for the active revision request, metadata, latest PDF actions, abstract and keywords; detailed feedback appears only in its tab.

Tabs use native buttons with tab/tabpanel semantics, roving focus, Arrow Left/Right, Home/End, and visible focus outlines. URL hashes select the tab, preserving browser history and the existing #revision-requests, #version-history and #manuscript-pdf-actions deep links. Hidden panels remain mounted so feedback filters and PDF previews survive tab changes. Unique PDF control IDs distinguish Overview and the latest Version History file actions.

Feedback retains all historical requests and decisions, filters and recorded reviewer/version details. Active deadlines recalculate calendar urgency and time remaining; the page updates at the next calendar day while open. Versions are sorted newest first without mutating API data. Only the latest version has preview/download actions because the existing file endpoint serves only that version. Earlier files show an unavailable explanation. A brief availability note explains that revised submission is unavailable; no API endpoints, permissions, mock success or upload workflows are invented. Draft editing keeps its existing permission and route.

Verification includes detail tab/deep-link markup, deadline validation/urgency, preserved historical feedback, sorted versions, unique PDF IDs and existing draft/loading/error behavior. Browser interaction and visual viewport checks remain unavailable in this environment.

### Manuscript Details information hierarchy

The compact header contains only the full title and current status, latest version, review stage and applicable active deadline beneath the breadcrumb. Overview omits duplicate version and last-updated metadata, showing authors, adviser, program, department and the original submission date with progress, the brief active request summary, current PDF actions, abstract and keywords. Draft editing stays permission-aware beside the manuscript content. Tab sections reuse StudentSection without separate card borders or backgrounds on this page.

Feedback suppresses the active deadline already shown in the header and retains contextual deadlines on earlier requests. Full feedback remains exclusively in Feedback & Revisions. Version History uses a subtle Latest label, recorded filenames/statuses/dates and the supported latest-file actions. No revision submission button appears because there is no existing submission workflow or permission for revised uploads; no unsupported action is fabricated. Existing tab keyboard controls, deep links, error/loading states and historical records remain intact.
