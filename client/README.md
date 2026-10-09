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
- My Manuscripts calls GET /api/manuscripts with backend title search, status filtering, stable sorting, and pagination (10 items/page). Title search updates after a 350 ms debounce; changing search, sort, or status resets to page 1. Cards open Manuscript Details through a single native link covering the card. Full titles wrap without truncation; latest version comes from current_version, the backend pointer to manuscript_versions, and review stage comes from the current manuscript workflow status. Revision cards fetch the existing detail endpoint for actual active revision feedback and deadlines, with a separate retry when details fail. Calendar deadlines are overdue after their local due day; missing or invalid deadlines are omitted. Only current revision states request deadlines, selecting the latest active request for the corresponding reviewer. Search and sorting share a compact panel with wrapping status filters; mobile controls retain 44px touch targets. Unfiltered and filtered empty states have distinct guidance, with Clear filters for filtered results.
- Details call GET /api/manuscripts/:id for actual metadata, authors, reviews, revision requests, and version history.
- PDF downloads call GET /api/manuscripts/:id/file with the session bearer token; files are not linked directly to private storage URLs.
- Owned drafts open through the existing /student/submit route with ?draft=<id>. The form loads actual values and retains any saved PDF unless a replacement is attached.
- Existing POST /api/manuscripts/drafts and POST /api/manuscripts save/submit those drafts. Co-authors can read but cannot edit another student's draft.
- Revision actions open actual requested changes on the manuscript detail page. Eligible owners resubmit through POST /api/manuscripts/:id/revisions; see Student manuscript revision resubmission below.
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

My Manuscripts retains server-side title search, status groups, sorting, pagination, permission-aware draft editing, detail links, feedback links, and version history. Compact cards separate concise status labels from the current review stage without changing workflow values. Revision deadlines appear only when supplied by the detail API; overdue means before today, and due soon means today through the next three calendar days. Submit Revision is available only for the server-authorized owner of an eligible active request.

Notifications reuses GET /api/manuscripts/dashboard updates instead of sample records. The existing feed returns at most eight recent mixed notification/activity/submission/review events, not a complete notification history. All shows these events; Unread and Read match only recorded is_read values 0 and 1. Events with a null read state remain in All. Items show descriptions, recorded timestamps, and existing manuscript-detail links. Loading, retry, refresh, and filtered empty states use shared components. Mark as Read and Mark All as Read are omitted because the backend exposes no read-state mutation endpoint.

My Profile uses the existing AuthContext name and email, matching the workspace header. Academic program and department names are resolved from the authenticated student record returned by GET /api/manuscripts/options. All academic fields are read-only. Student numbers and profile-level adviser assignments are not returned by the available APIs and show unavailable placeholders; the internal user ID is not presented as a student number. There is no profile-update endpoint, so no edit controls are shown. Styles are scoped to these student pages and retain EVSU tokens with mobile wrapping and keyboard focus indicators.

Verification: TypeScript/production build, ESLint, and twelve client tests passed, including notification read-state filters, deadline urgency boundaries, concise card stages, and existing navigation/permissions. Browser viewport checks were unavailable in this session.

## Student Manuscript Details

The details page keeps GET /api/manuscripts/:id and the existing authorization/refresh hook. Its Manuscript Details header shows the full title, status, latest version and back navigation. Progress is derived from the actual workflow state and current-version review evidence; drafts remain unsubmitted, revisions stay at the requesting review stage, and rejected manuscripts do not imply final approval. Information uses a compact responsive grid with separate research metadata, a feedback/revision timeline, and recorded version history. Existing #revision-requests and #version-history links remain supported.

Matching revision/review decisions are combined only when role, exact remarks and recorded timestamps agree unambiguously. Reviewer identity, review version, request state and deadline are retained; unrelated or ambiguous records remain separate. Unmatched revision records show Version not recorded because that API response omits its version reference and reviewer identity. Revision notices appear only in eligible revision states and calculate calendar days remaining from recorded due dates. Eligible revision requests expose the real PDF resubmission form in Feedback & Revisions.

Latest PDF download and preview both use the existing bearer-authenticated GET /api/manuscripts/:id/file endpoint. Preview uses a local PDF blob URL instead of private storage links, cleans up URLs on close/unmount, and cancels obsolete requests. Loading/error messages and the original download action remain available. The file API serves only the latest version, so historical versions never link to the current PDF as if it were their file. Version dates are labelled Uploaded for later versions because the API provides created_at rather than a per-version submitted_at. The original version uses the manuscript submission date when available. Historical PDF access requires backend support.

Verification: TypeScript/production build, lint, and seventeen client tests cover workflow progression, rejection evidence, conservative feedback merging, calendar deadline calculations, authenticated PDF reads and cancellation, plus prior student behaviors. Browser viewport and embedded PDF rendering checks were unavailable in this session.

The details feedback timeline also provides All feedback, Revision requests, and Review decisions filters with filtered empty states. A merged request/decision remains one record in All and is available through either relevant filter. The full manuscript title wraps beneath the main heading. The preview toggle remains focusable while open so closing the PDF restores keyboard focus correctly.

## Student Research Repository

The Student listing reuses the existing public repository sample collection and its shared research fields. Cards open the existing /explore/:id details page through a single keyboard-accessible link. They show up to three authors (with a remaining count), program, a three-line abstract preview, up to three keywords, and a Public or Institutional badge. Institutional is the Student presentation of the existing Restricted status; the details page still exposes only the abstract and public metadata for restricted sample records. No manuscript access or API contract changes are introduced.

Search matches title, authors, keywords, abstract, department, program and any supplied research domain. Advanced search expands or collapses Program, Department, Publication year, Research domain and Access level filters; selections combine with the query and remain applied when collapsed. Search and filters are stored in the URL. Missing metadata is omitted. The sample collection has no separate domain field, so the domain filter is disabled with an explanation until a domain is supplied; departments and research types are not relabelled as domains. This listing remains sample-data-backed, not connected to a repository API.

## Tabbed Manuscript Details

The Student details page uses Overview, Feedback & Revisions, and Version History tabs, reusing the existing detail API, Student sections, feedback component and authenticated PDF hook. A My Manuscripts / Manuscript Details breadcrumb replaces the back button. The full title, workflow status, latest version, current review stage and valid active revision deadline appear in the header. Overview contains compact progress, metadata, latest PDF actions, abstract and keywords; revision request summaries and detailed feedback appear only in Feedback & Revisions.

Tabs use native buttons with tab/tabpanel semantics, roving focus, Arrow Left/Right, Home/End, and visible focus outlines. URL hashes select the tab, preserving browser history and the existing #revision-requests, #version-history and #manuscript-pdf-actions deep links. Hidden panels remain mounted so feedback filters and PDF previews survive tab changes. Unique PDF control IDs distinguish Overview and the latest Version History file actions, which share one page-owned PDF resource.

Feedback retains all historical requests and decisions, filters and recorded reviewer/version details. Active deadlines recalculate calendar urgency and time remaining; the page updates at the next calendar day while open. Versions are sorted newest first without mutating API data. Only the latest version has preview/download actions because the existing file endpoint serves only that version. Earlier files show an unavailable explanation. Server-authorized owners can upload revised PDFs through the revision endpoint; no mock success or upload records are used. Draft editing keeps its existing permission and route.

Verification includes detail tab/deep-link markup, deadline validation/urgency, preserved historical feedback, sorted versions, unique PDF IDs and existing draft/loading/error behavior. Browser interaction and visual viewport checks remain unavailable in this environment.

### Manuscript Details information hierarchy

The compact header contains only the full title and current status, latest version, review stage and applicable active deadline beneath the breadcrumb. Overview omits duplicate version and last-updated metadata, showing authors, adviser, program, department and the original submission date with progress, current PDF actions, abstract and keywords. Draft editing stays permission-aware beside the manuscript content. Tab sections reuse StudentSection without separate card borders or backgrounds on this page.

Feedback records retain contextual revision deadlines, including the active deadline summarized in the header. Full feedback remains exclusively in Feedback & Revisions. Version History uses a subtle Latest label, recorded filenames/statuses/dates and the supported latest-file actions. Revision actions are gated by server-provided resubmission permissions. Existing tab keyboard controls, deep links, error/loading states and historical records remain intact.

## My Manuscripts control and card update

Search, sorting and wrapping status filters share one responsive panel. Full manuscript titles remain visible, with one card-wide native Details link and an independent deadline retry action. Cards show the current version as latest, workflow-derived review stage, original submission date, last updated date and assigned adviser without duplicate fields. Filtered empty results offer Clear filters; unfiltered empty results explain first submission. Existing authenticated services, pagination, authorization and revision-only deadlines are preserved.

Verification: production build, ESLint and all 33 client tests passed. No connected browser was available, so visual viewport checks and live authenticated interaction were not performed. No backend files or API contracts changed.

## Manuscript Details refinements

The existing three tabs, breadcrumbs, full title, keyboard controls and deep links remain. A compact header uses concise status, latest version and current review stage; a valid active revision deadline appears only in the relevant workflow. Progress uses the active workflow as the boundary for completion, preventing old approvals from completing later stages during a revision cycle. Small screens stack compact steps with completed/current/upcoming text and distinct borders.

Overview shows manuscript metadata and grouped document actions. Long abstracts initially show about 600 characters with Show More / Show Less; keywords render as simple tags from actual stored JSON arrays or comma-separated text. Feedback identifies the requesting role, request date, deadline and state, retaining historical reviews and contextual deadlines. Version History sorts newest first, marks Current version and shows the latest recorded review decision for each version. Only the original submission date is available; later versions show their recorded upload dates.

Preview and download in Overview and Version History share a private PDF resource. One in-flight request is permitted, and a fetched PDF is reused for subsequent actions until refresh, document/version/session change or unmount. Object URLs and pending requests are cleaned up. Preview focus does not override tab navigation. The current file API exposes only the latest PDF. Historical PDF access remains unavailable; revised submission now uses the authorized revision endpoint. No backend files or contracts changed.

Verification: production build, ESLint and all 39 client tests passed, including revision-cycle boundaries, contextual feedback dates, version-specific outcomes, keyword parsing and shared PDF request reuse/cancellation. No connected browser was available for visual viewport or live authenticated interaction checks.

## Manuscript Details information cleanup

The header retains breadcrumbs, the full title, one manuscript status badge, latest version and an applicable active deadline. Review stage has its primary location in Review Progress. Overview separates compact manuscript metadata, research content and one Document actions group. Authors span two grid columns on larger screens and metadata uses aligned label/value rows on mobile.

Feedback keeps its filters and all recorded decisions, comments and revision states, labels the latest recorded revision request, and uses plain record outcome text instead of extra status badges. Missing requests have a clean empty state without hiding existing review feedback. Version History uses one recorded review outcome per version, falling back to version status when no decision exists, and labels the current version Latest. Unique change summaries are retained. A single note explains missing submitter names and later-version submission dates without guessing authors or mislabelling upload dates.

Existing keyboard tab navigation, hashes, draft editing, abstract expansion, shared authenticated PDF actions, loading/error handling and revision-cycle progress remain. Revised submission uses the authorized revision endpoint. Historical PDF downloads remain unsupported. All changes remain inside client.

Verification: production build, ESLint and all 41 client tests passed. Added coverage checks section ownership, one Overview document-action group, removal of repeated header stages/manuscript badges, and empty revision requests with retained feedback. No connected browser was available for visual viewport checks.

### Simplified feedback and version document actions

Feedback & Revisions now shows the complete recorded timeline without All feedback, Revision requests or Review decisions filter buttons. Overview omits Document actions and its PDF buttons, while eligible revisions show a compact resubmission notice. Version History uses full-width rows with file actions alongside the version information on desktop and stacked on mobile; PDF preview and feedback span the full row. The legacy #manuscript-pdf-actions deep link opens Version History. Authenticated PDF handling and historical-file limitations remain unchanged. Build, lint and all 41 client tests passed; visual browser checks remain unavailable.

### Stationary Student workspace header

StudentLayout scopes the dashboard shell to a viewport-height layout. Page content scrolls independently beneath the persistent workspace identity header; screens at or below 800px hide the workspace identity header and retain the existing mobile menu. Sidebar overflow remains accessible. Other role layouts retain their current behavior. Build and lint passed; browser visual verification remains unavailable.

## Adviser Dashboard integration

The Adviser dashboard retains its heading and four statistics, now returned by GET /api/adviser/dashboard for the authenticated adviser. Static Priority Review Queue instructions are replaced with Manuscripts Requiring Review; Quick Links are removed because the sidebar already exposes those routes. Each native clickable queue row opens /adviser/reviews/:id and displays its full title, recorded lead student, latest version, review status and relevant recorded date. Later-version dates are labelled Latest version uploaded because the API has no resubmission timestamp.

The existing adviserReviewService centralizes cancellable, uncached bearer-authenticated dashboard requests with normal session-expiry handling. The dashboard reuses the existing generic useStudentResource loader for loading, retries, aborts, visibility/focus refresh and manuscript-change invalidation. Successful adviser decisions now dispatch that existing change event. Statistics render only after a successful response; empty datasets show real zeros and an empty queue. EVSU tokens, shared cards and workspace states are reused, with responsive four/two/one-column statistics and mobile queue metadata. No decorative icons or dependencies were added.

Definitions match the backend: Pending Reviews uses the existing under_adviser_review queue; Revision Requests counts this adviser's active pending/overdue requests on still-assigned manuscripts; Approved Manuscripts counts distinct manuscripts with this adviser's recorded approvals, including historical approvals; Assigned Students counts distinct active lead/member authors across currently assigned manuscripts. No separate student/adviser assignment table exists. Other placeholder adviser pages remain outside this dashboard change.

Verification: frontend build, ESLint, all 46 client tests and all 15 MySQL-backed integration tests passed. Independent live database queries verified every adviser dashboard statistic and queue membership (1 pending review, 1 active revision request, 1 approved manuscript, 2 assigned students for the active adviser). No existing database records or schema were modified. Browser visual checks remain unavailable.

## My Advisees

/adviser/advisees now displays My Advisees with the description View your assigned students and their manuscript progress. It fetches GET /api/adviser/advisees once through adviserReviewService and the existing resource hook, replacing all mock students and manuscripts. Compact cards show the student's program and every authorized manuscript, its real status, latest recorded version and lead/group-member role. Names open the adviser-protected /adviser/advisees/:studentId details view. Under-adviser-review manuscript rows open the existing /adviser/reviews/:id workflow; other rows open the corresponding student details with a manuscript anchor. Unassigned detail IDs show Student unavailable. Existing review authorization is unchanged. No duplicate View Manuscript buttons remain.

Name/title search and manuscript-status filtering operate on the loaded authorized data without more API calls. Conditions intersect on the same manuscript; a student is displayed once even with several matching manuscripts. The count shows the full assigned total and matching students when filtered. Empty manuscript arrays have No manuscripts yet and a No manuscripts filter; the current database has no independent assignment relationship for students without manuscripts, so these students cannot be invented or inferred. Loading, retry, unfiltered/filtered empty states and Clear filters use existing shared components. EVSU tokens and mobile controls remain consistent with the Student workspace.

Verification: frontend build, ESLint, all 51 client tests and all 17 MySQL integration tests passed. Read-only live verification matched every student/manuscript association against independent lead/member queries and the dashboard assigned count (2 students, 2 associations for the active adviser). Existing records and schemas were preserved. Browser visual viewport checks remain unavailable.

## Adviser repository publication blocker

The Adviser Research Repository no longer displays sample titles, years, review statuses or Review Record actions. It shows an unavailable state until a publication-authorized backend source exists. The Student repository remains sample-backed; there is no shared published-research API. The live schema and backend code contain no publication authorization, visibility or publication-date records. Approval/archival cannot be treated as publication permission. No publication permissions, research records, counts, PDF access or API endpoints were fabricated. The backend search/filter/pagination integration and shared repository details remain pending an explicit publication metadata source and policy.

## Adviser Review History

Review History now calls GET /api/adviser/reviews for real completed adviser review events. URL-backed search, decision filter and newest/oldest date sorting reset server pagination to page 1; the backend returns accurate totals and ten events per page. Native clickable cards open /adviser/history/:id and display full title, student, reviewed version, date and stored decision. No mock reviews or extra View Details buttons remain. Controls and compact responsive metadata use shared EVSU cards, badges, loading, empty, retry and filter-clearing states.

Historical Review uses GET /api/adviser/reviews/:id and displays the exact recorded version, decision, original feedback and matched revision deadlines. It has no decision-editing controls. Missing associated metadata is explicitly unavailable while the real review remains visible. The reused PDF component and hook accept a specific historical file loader; GET /api/adviser/reviews/:id/file rechecks existing permissions for the exact reviewed version. Unauthorized/older PDFs are unavailable and never substituted with the latest file. Blob URLs, cancellation and preview/download reuse retain their existing cleanup.

Both routes remain inside the existing adviser ProtectedRoute. Services preserve bearer identity, uncached reads, session expiry and abort signals; the shared resource loader refreshes on focus, visibility and successful review mutations. Build, lint, all 56 client tests and all 20 MySQL integration tests passed. Live stored review IDs, version numbers and decisions matched the displayed history, including one event with missing manuscript metadata. Browser visual checks remain unavailable.

### Historical review Research Members field

Historical Review labels the author field Research Members. The current GET /api/adviser/reviews/:id response does not include members; it only supplies the submitting student as student_name. The client displays that real name once, explicitly labelled Submitting student, with Full member list unavailable. Missing student metadata shows Research members unavailable. It does not infer membership from names or fetch unrelated/live-review records. Full member rendering, deduplication by identity and stored ordering require an authorized members array sourced from manuscript_members joined to users, including manuscripts.student_id when absent from membership. No backend, schema, API contract or shared type was changed.

### Staff profile consistency

Adviser and Department Head My Profile pages reuse StaffProfile, Student page/section components and existing responsive profile styles. Both show authenticated names, initials, emails and the appropriate account role instead of sample identities or workload figures. Academic information remains read-only; the authentication response does not provide staff department metadata, so Department is explicitly unavailable. No student-only API requests, new endpoints, route or backend changes are introduced.

## Student manuscript revision resubmission

Manuscript Details now supports POST /api/manuscripts/:id/revisions through manuscriptService. The existing tabs and design remain. An Overview notice appears only in revision states and holds the active deadline; the header retains status and latest version without another deadline. Resubmit Manuscript appears only when the server authorizes the submitting student and opens #resubmit-manuscript in Feedback & Revisions, scrolling and focusing the section.

ManuscriptResubmission presents the eligible request's reviewer name/role, request date, actual feedback and deadline above the PDF field, optional response and Submit Revision. The active request and its matching review appear once in this tab; historical feedback stays below. PDF filename, media type, nonempty size, 20 MB limit and %PDF- signature are checked before upload; the backend repeats validation. Submission errors retain form input. Busy state and a synchronous guard prevent repeat clicks.

Successful submission emits the existing manuscripts-changed event once, refreshing detail tabs and mounted dashboards; returning to the dashboard also refetches records. The page returns to Overview with confirmation and the refreshed workflow/version. The shared resource hook optionally preserves data while background refreshes are in flight, used only by Details so file-picker focus does not discard the selected PDF/response. Changed manuscript/session loaders still clear the data. New version changes invalidate the shared PDF resource.

The backend preserves earlier version files and review events, resolves active requests and returns revisions to the requesting stage. Group members can read but cannot resubmit. Historical PDF actions retain their existing availability restrictions. Client types now include server-provided resubmission permission, eligible request ID and revision/review identity references; feedback association uses those references when available, retaining the old conservative fallback for older responses. No mock data or schema changes are introduced.

Revision verification: production build, ESLint and all 60 client tests passed. All 27 backend MySQL integration tests passed, including real frontend revision requests against the isolated database and repeated revision cycles. No connected browser was available for visual/focus interaction verification; R2 was mocked in integration tests.

## Department Head workspace redesign

All existing /head routes retain their ProtectedRoute, sidebar, identity header and navigation. Department content now uses the Student page/section/Card primitives through HeadPage and role-scoped head-pages.css. My Profile continues to reuse the authenticated StaffProfile and Student profile styling without changes.

The audit found no Department Head API services, hooks or authorized live record state. Existing dashboard values, manuscripts, analytics, repository and notifications were hardcoded; final decision buttons had no handlers, report exports had no implementation, and the detail route ignored its ID. Those sample records, invented statistics, AI insights, similarity percentages and unsupported export/decision claims are removed. Registered routes explicitly show Information unavailable. Search and data filters are disabled until records exist, so unavailable data is not presented as an empty successful fetch or zero totals. No Student/adviser-only APIs or public sample records are used as department data, and no backend/API/schema changes were made.

Presentation components accept optional HeadResource data/loading/error/retry props to render supplied authorized records. This is a client view-state type, not a new API response or a live integration. Existing route registration supplies no such source. Data-dependent views therefore remain unavailable in the running app pending an existing authorized integration. The supported presentation includes:

- Dashboard: compact summaries, Manuscripts Requiring Attention and small Quick access links. Recent Activity only appears when recorded activity is actually supplied; adviser workload remains unavailable because manuscript count cannot establish capacity.
- Manuscripts and approvals: one shared searchable, status-filtered desktop table with full titles, all recorded authors, program, original submission and status; rows become compact labelled cards at 760px. Each record has one View Details link to the existing /head/manuscripts/:id route. Approval view includes only under_department_head_review records.
- Repository: discovery cards reuse StudentResearchCard with an optional View Research label, real metadata options and existing /explore/:id navigation. Search and Program, Publication year and Access level filters operate only on supplied research records; no manuscripts are relabelled as published. Approval does not grant publication permission. No authorized published source is currently connected.
- Analytics: compact summaries and CSS bars calculated only from supplied manuscript records, grouped by program, original submission year and workflow status. Unknown metadata has explicit labels. Publication years are not inferred from submission dates. No chart library or random values were added.
- Reports: compact Accreditation Reports and Research Output Reports sections. Report type selects which section is visible; academic year is unavailable and disabled. There are no fake exports or downloads.
- Notifications: a compact list with recorded titles, messages, timestamps, read/unread labels, existing manuscript detail navigation and All/Unread/Read filters. Unknown read states remain in All. No read-state mutation or unsupported mark-read controls are added.
- Manuscript Details: generic unavailable state until the selected authorized record is supplied; the presentation supports full title, status/version, member and academic metadata and the reused expandable abstract/keywords component. No fabricated PDF, similarity or decision functionality is offered.

New shared pieces: HeadUI, HeadManuscriptCollection, headWorkspace presentation types and filtering/grouping helpers. StudentResearchCard's optional actionLabel defaults to absent, preserving its existing Student appearance. No other Student, Adviser, Admin or Public pages were modified.

Verification: production build, ESLint and all 68 client tests passed. Tests render all nine Department Head routes with the existing shell and navigation, verify authenticated profile identity, data-unavailable/loading/error/empty distinctions, one manuscript detail action, supplied-record search, data-derived chart totals, discovery navigation, notification read states and absence of hardcoded records. Backend file hashes are checked independently to confirm no backend changes during this task. Server-side render tests do not verify browser viewport styling; browser visual checks remain unavailable.
