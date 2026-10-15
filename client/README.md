# Research Repository Frontend

FR-12.1 adds Suggest Summary next to the existing Abstract field on Student Submit Manuscript. The existing textarea remains editable. After uploading a PDF (or opening an owned draft with a saved PDF), generate a summary on demand and review its compact AI-labeled preview below the field. Use Summary fills an empty abstract immediately; a nonempty abstract requires inline Replace Abstract confirmation or Keep Current Abstract. Dismiss removes only the suggestion. Students can edit the applied text before saving/submitting through the existing manuscript metadata API. No automatic generation, extra page, modal, review-status change or schema change is introduced.

`AbstractSummarySuggestions` uses existing buttons, toast notices and responsive form styling. It cancels stale requests when the PDF/title/draft changes and on unmount. Incomplete manuscript evidence is labeled in the preview; summaries are suggestions requiring student review. `manuscriptService` shares the authenticated multipart transport with keyword suggestions and calls `POST /api/manuscripts/abstract-suggestions`. API credentials remain on the backend. Component/API/acceptance tests are in `tests/abstractSuggestions.test.cjs`, and `tests/submissionSelection.test.cjs` verifies that accepted and manually edited text reaches the existing draft save input.

FR-12.2 adds a compact Suggest Keywords action below the existing Student Submit Manuscript keyword input. Upload a PDF (or reopen an owned draft with a saved PDF), click the action, then choose individual AI-labeled chips or Apply all. Applying merges keywords without case-insensitive duplicates; existing removal and manual entry allow replacement before saving. Suggestions are transient and never automatically generated or saved. Loading and success/error feedback reuse existing buttons and notifications. Changing the PDF, title, abstract, or draft clears stale suggestions. `manuscriptService` calls the protected multipart `/api/manuscripts/keyword-suggestions` endpoint; credentials stay on the backend. Accepted keywords use the existing draft/submission API and appear on Manuscript Details unchanged.

Revision deadlines are enforced through the end of the deadline day in Philippine time (Asia/Manila). Student Manuscript Details hides resubmission after expiry and shows: "The revision deadline has passed. Please contact your reviewer to request an extension." Details refresh every minute while visible and when returning to the tab, restoring resubmission after a reviewer extension. Existing requests without a deadline retain their previous behavior.

Advisers can manage active revision deadlines from My Advisees → Manage revision deadline, the manuscript details page, or the expanded active review in Review History. Department Heads use the Revision deadline card in Manuscript Details. Both roles share the same compact Extend Deadline form with future/later-date validation, immediate deadline feedback and success/error messages. The API enforces ownership, active-request/version checks and deadlines; extending does not change review routing or approval history. The student is notified through existing notifications.

Result-count labels above manuscript/research cards, review lists, feedback lists and department tables use a shared 5px spacing group, including Student My Manuscripts, repositories, Adviser My Advisees/Review History/Manuscript Reviews, Department Head manuscript/final-review tables and Public Browse Research. Notification count/filter headers use a 5px bottom margin. Card and row spacing, filters, typography and APIs are preserved; Admin pages without result counts are unchanged.

The Adviser Dashboard review queue shows up to five manuscripts sorted by most recent submission, with a View all link when more are available. Each compact card links to the existing review details route and shows a two-line title with a full-title tooltip, top-right status and a wrapping metadata row separated by middle dots. Student names and dates come from the existing dashboard API; statistics and review integrations are unchanged.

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

Login and signup accept only valid email addresses ending in `@evsu.edu.ph`. Both forms show an EVSU-specific error before submitting other domains, and the backend enforces the same restriction. Domain matching is case-insensitive and surrounding whitespace is trimmed.

On mobile, login and signup form containers are centered horizontally and vertically in the available space below the header. Taller forms keep their padding and remain scrollable on short screens.

The adviser Review actions container expands inline for approval or revision requests. Approval accepts optional remarks (up to 10000 characters), saved with the approval review and displayed through existing student feedback, department-head review and adviser history views. Revision requests require remarks and a due date. Cancel collapses the form, and submission errors use the shared dismissible toast system.

Adviser and department-head manuscript Review Actions cards share scoped compact styling: 16–18px card padding, 40px buttons with 8px gaps, 6px label spacing, 14px form-field spacing, and 110px remarks textareas. Revision forms are hidden initially, opened by Request revisions, and collapsed by Cancel. Footer actions align right and wrap on narrow screens; existing validation and submission integrations are preserved.

The adviser card displays Approve and Request revisions side by side in one row; the unused Add comment button has been removed.

Approval and revision form footers use the same full-width, equal-width button row for Cancel and the submit action, including the department-head revision form.

The adviser card hides its initial Approve and Request revisions buttons while either inline form is active. Cancel collapses the form and restores those buttons.

## Environment and API configuration

Browser API requests use the frontend origin. Vite development and preview servers proxy `/api` to `http://localhost:5000`; keep the backend running separately. Development binds to the network so phones on the same Wi-Fi can open the displayed Wi-Fi URL (for example, `http://192.168.100.210:5173/`). Restart Vite after configuration changes. Production hosting must also forward `/api` to the backend. No frontend environment variable is required. Configure the backend through its `.env`.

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
- `src/assets/`, `src/config/`: existing assets and configuration. `src/data/mock/admin/`: fictional Administrator demo records (see Administrator demo data).
- `src/index.css`, `src/theme.css`: common styles and EVSU tokens.
- `tests/`: frontend service tests.

## Application routing and roles

Public routes: / (Home), /explore (Browse Research), /explore/:id (Research Details), /search (Advanced Search), /verify (QR Verification), /about, /login, /register.

Student workspace: /student, /student/manuscripts, /student/manuscripts/:id, /student/submit, /student/repository, /student/repository/:id, /student/notifications, /student/profile, /student/revisions, /student/versions.

Submit Manuscript displays the academic year as a read-only field fixed at `2026-2027`, including after resetting the form.

Adviser workspace: /adviser with reviews, reviews/:id, advisees, repository, history, profile.

Department Head workspace: /head with manuscripts, manuscripts/:id, approvals, repository, repository/:id, analytics, reports, notifications, profile.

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
- Revision actions open actual requested changes on the manuscript detail page. Eligible owners and research members resubmit through POST /api/manuscripts/:id/revisions; see Student manuscript revision resubmission below.
- #revision-requests and #version-history links scroll to the corresponding loaded details.

`src/types/studentManuscript.ts` describes queries and responses. `src/utils/studentManuscript.ts` centralizes status labels/tones and date presentation. Summary/filter definitions are shared by the backend, so counts and listing use the same authorized dataset.

## Loading, errors, and data consistency

`useStudentResource` handles abortable loading, errors, retries, and discarding obsolete responses. Private data is not cached. Pages fetch on mount and refetch on focus, visibility return, and the manuscripts-changed event dispatched by successful draft saves/submissions. Navigating back after changes therefore fetches fresh records. Failed operations do not dispatch invalidation. A 401 uses the existing auth:session-expired event.

Loading/error/empty states replace invented counts and sample activity. Empty dashboards show zero counts and explanatory empty sections.

## Mock data and remaining scope

Submit Manuscript uses one form panel (`submit-manuscript.css`) with divided Manuscript PDF, Manuscript Information and Research Details sections, a ~120px PDF drop zone and the Save as Draft/Submit actions in the panel footer. It fixes the Primary Author to the authenticated student's full name in a read-only field, retains their user ID first, and prevents duplicate coauthors. Draft authors reload in stored order. The approved Research Adviser, Program and Department are read-only in one desktop row and stack on mobile. The adviser may belong to another program within the same department. Academic values share typography and a 38px minimum height. Drafts use the current profile rather than saved academic IDs. Missing/inconsistent program or department blocks saving/submission with an administrator message; missing adviser approval blocks submission but permits drafts. The backend derives academic IDs and adviser ownership from the registered profile and approved assignment, checks conflicts, and never changes the profile from submission input.

### Administrator demo data

The Administrator pages (Dashboard, User Management, Repository Management, Digital Preservation, QR Verification Management, Activity Logs, System Settings) have no backend endpoints yet, so they run on **fictional sample records** in `src/data/mock/admin/`. Every page shows a "Demo data" notice. Names, emails (`@demo.evsu.edu.ph`), research titles, and `DEMO-QR-…` identifiers are invented; they are not institutional records and the identifiers verify nothing.

- `academicStructure.ts`, `users.ts` (44 accounts across all four roles), `manuscripts.ts` (50 records covering Submitted through Archived), `preservation.ts` (archival copies and backup history), `activityLogs.ts` (about 90 audit events), `settings.ts`. Versions, approvals, logs, alerts, and preservation records are derived from the manuscript and user seeds, so every log entry points at an existing user or manuscript. `dates.ts` fixes the reference time at 14 Oct 2026 so the records stay identical between loads.
- `store.ts` holds the records in a session store. Adding, editing, and deactivating users, importing a manuscript, demo integrity checks, archival, demo backups, and saving settings update that store only. Each change appends a "Demo operation" audit entry. Nothing is sent to the backend, no file is uploaded, and a reload restores the original sample data.
- Pages read the store only through `src/hooks/useAdminData.ts`. To switch to API data, replace that hook's source; the page components don't change. Shared shapes are in `src/types/admin.ts`.
- `src/utils/adminStats.ts` computes all dashboard, repository, and preservation figures and system alerts from the records. Nothing is hardcoded. `usePagination` provides client-side pagination.
- `src/components/admin/` holds the Admin page shell, the responsive table (it becomes labelled cards below 768px), filters, the confirmation dialog, and the user, manuscript-detail, and import modals. These reuse the Student/Department Head cards, summaries, charts, pagination, and status badges.

Dashboard, My Manuscripts, and Manuscript Detail no longer use hardcoded manuscript data. The submission form uses real backend options and saved drafts. Other pre-existing placeholder pages, including standalone Revision Requests, Versions and some other-role summaries, remain outside this integration; do not interpret their sample data as database-backed features.

### Public research catalog

The Guest/Public interface (`PublicLayout`, `src/pages/public/`, styles in `src/pages/public/repository.css` scoped to `.public-shell`) is designed as an academic research catalog:

- **Header and footer:** a compact institutional header with Home, Browse Research, Advanced Search, QR Verification, About and Sign In, a gold active-page indicator, and a mobile menu below 1080px. The footer repeats these links. No EVSU logo file exists in the project yet, so the maroon "R" brand mark used in the workspaces stands in for it.
- **`ResearchResultItem`** (`src/components/public/ResearchResultItem.tsx`) is the single research-record presentation on Home (Recently Added Research), Browse Research, Advanced Search results and Related Research. Each record shows the title link, authors and year, department and program, a three-line abstract preview, up to four keywords, and a View Research link. Records are separated by dividers inside one bordered list rather than shown as individual cards.
- **Browse Research** keeps search, department, year and sort in the URL, with 8 results per page. **Advanced Search** searches title, author, keywords, abstract/topic, department, program and a year range, and shows results only after a search.
- **Research Details** shows the title, authors and department/program/year in the header. The main column holds the abstract, keyword search links, PDF access information, the citation, and related research (same department, ranked by shared keywords). The sidebar shows adviser, research type, record type (current or historical import), repository identifier, date added, and QR verification status; it moves below the content on narrow screens.
- **QR Verification** reads `?code=` so a scanned QR link shows its result immediately. The possible results are Verified Repository Record, Verification Not Found, and Verification Revoked or Invalid. Historical records state that verification confirms the repository record, not a new academic approval.

**Data source:** the backend has no unauthenticated repository endpoint, so public pages read the fictional sample collection in `src/data/mock/public/publicResearch.ts` (16 approved records, 4 historical, 1 revoked identifier, 1 abstract-only) through `src/services/publicRepositoryService.ts`. Pages call only that service, so a future public API can replace its internals. Statistics and collection counts are computed from the records, and each page states that the records are samples. The PDF section explains access rather than offering a download, because the sample records have no files.

## Styling, responsiveness, and EVSU theme

Existing EVSU colors remain in theme.css. Student layouts retain their shared cards, typography, spacing and responsive grids. Search controls and actions wrap on small screens; manuscript metadata uses the existing responsive definition-list layout. No decorative icons were introduced.

## Production build and testing

`npm run build` runs tsc -b and Vite. `npm run lint` runs the configured ESLint checks. `npm test` tests actual frontend request construction, auth/session errors, aborted requests, PDF requests and mutation invalidation using node:test and the existing TypeScript dependency. No new packages are required.

Backend `npm test` also exercises the actual frontend services end to end against Express and an isolated MySQL database. R2 operations are stubbed in those tests. Browser rendering/responsive behavior and live R2 downloads require separate browser/storage verification; service tests do not claim visual coverage.

## Student workspace refinements

My Manuscripts retains server-side title search, status groups, sorting, pagination, permission-aware draft editing, detail links, feedback links, and version history. Compact cards separate concise status labels from the current review stage without changing workflow values. Revision deadlines appear only when supplied by the detail API; overdue means before today, and due soon means today through the next three calendar days. Submit Revision is available only for the server-authorized owner or research member of an eligible active request.

Student and Adviser Notifications share UserNotificationsPage and use GET /api/notifications with server-backed All/Unread/Read filters and pagination. Only stored notifications addressed to the signed-in account and currently accessible manuscripts are shown. PATCH /api/notifications/:id/read and /api/notifications/read-all persist read state, refresh the list and reset later pages after success. Dashboard mixed activity feeds remain unchanged. Loading, retry, filtered empty states, unread indicators and manuscript-detail links are preserved.

My Profile uses the existing AuthContext name and email, matching the workspace header. Academic program and department names are resolved from the authenticated student record returned by GET /api/manuscripts/options. Department and program are displayed as read-only values in My Profile. Student numbers and profile-level adviser assignments are not returned by the available APIs and show unavailable placeholders; the internal user ID is not presented as a student number. Names, account fields and academic information remain read-only. The summary card places Change Password alongside the name and email as a UI-only action that currently reports unavailability. Students choose their department and program during signup. Styles are scoped to these student pages and retain EVSU tokens with mobile wrapping and keyboard focus indicators.

Verification: TypeScript/production build, ESLint, and twelve client tests passed, including notification read-state filters, deadline urgency boundaries, concise card stages, and existing navigation/permissions. Browser viewport checks were unavailable in this session.

## Student Manuscript Details

The details page keeps GET /api/manuscripts/:id and the existing authorization/refresh hook. Its Manuscript Details header shows the full title, status, latest version and back navigation. Progress is derived from the actual workflow state and current-version review evidence; drafts remain unsubmitted, revisions stay at the requesting review stage, and rejected manuscripts do not imply final approval. Information uses a compact responsive grid with separate research metadata, a feedback/revision timeline, and recorded version history. Existing #revision-requests and #version-history links remain supported.

Matching revision/review decisions are combined only when role, exact remarks and recorded timestamps agree unambiguously. Reviewer identity, review version, request state and deadline are retained; unrelated or ambiguous records remain separate. Unmatched revision records show Version not recorded because that API response omits its version reference and reviewer identity. Revision notices appear only in eligible revision states and calculate calendar days remaining from recorded due dates. Eligible revision requests expose the real PDF resubmission form in Feedback & Revisions.

Latest PDF download and preview both use the existing bearer-authenticated GET /api/manuscripts/:id/file endpoint. Preview uses a local PDF blob URL instead of private storage links, cleans up URLs on close/unmount, and cancels obsolete requests. Loading/error messages and the original download action remain available. The file API serves only the latest version, so historical versions never link to the current PDF as if it were their file. Version dates are labelled Uploaded for later versions because the API provides created_at rather than a per-version submitted_at. The original version uses the manuscript submission date when available. Historical PDF access requires backend support.

Verification: TypeScript/production build, lint, and seventeen client tests cover workflow progression, rejection evidence, conservative feedback merging, calendar deadline calculations, authenticated PDF reads and cancellation, plus prior student behaviors. Browser viewport and embedded PDF rendering checks were unavailable in this session.

The details feedback timeline also provides All feedback, Revision requests, and Review decisions filters with filtered empty states. A merged request/decision remains one record in All and is available through either relevant filter. The full manuscript title wraps beneath the main heading. The preview toggle remains focusable while open so closing the PDF restores keyboard focus correctly.

## Student Research Repository

The Student listing calls authenticated GET /api/student/repository, replacing its public sample-data import. Approved and archived manuscripts across departments are accessible to active signed-in students only when the existing adviser and department-head approval evidence is present. They are labelled Institutional, not publicly published. Listing, counts, pagination and filter choices come from MySQL; all search terms and selected filters intersect on the server. Search covers title, keywords, abstract, members, program and department. Advanced controls retain Program, Department, Research year, Research domain and Access level; Research year is derived from approval/archive dates, not a publication date. Domain filtering remains disabled in this repository API; explicit domain metadata is maintained through Department Head Analytics. Loading, retry, empty and filtered states use shared Student components.

Cards retain the compact StudentResearchCard design and open the adviser-independent student-protected /student/repository/:id page, which calls GET /api/student/repository/:id. Details show the real abstract, keywords, complete member list with equal author presentation, academic metadata and current approved PDF information. Preview/download use GET /api/student/repository/:id/file and the existing authenticated PDF hook; raw R2 URLs, private review feedback and uploader emails are not exposed. Personal manuscript ownership rules, public sample repository pages and staff routes remain unchanged. The backend rechecks active-student and repository eligibility on every list/detail/file request. No database migration was required.

Client tests cover API identity/filters/cancellation, real-data rendering, details navigation, read-only PDF controls and loading/error/empty/pagination states; the backend suite also runs the actual TypeScript service against an isolated MySQL-backed HTTP server. Storage is stubbed for isolated tests. Live read-only verification also returned one eligible research record, its two members and an authenticated R2 PDF (HTTP 200, application/pdf). Browser visual verification was not performed.

### Repository presentation and APA citations

The Student listing uses StudentResearchCard's optional compact mode to place title, authors, research year/program and available abstract preview in reading order. Cards are single native links to Research Details. Repeated classification badges and keyword tags are omitted in this mode; staff and other consumers retain the default card. The search panel has one accessible search input and Filters control, preserving server filters, URL state, clear controls and pagination without repeated headings/descriptions.

Research Details reuses Breadcrumbs, StudentPage headerContent and the shared RepositoryMetadata component. Breadcrumbs precede the full title. One wrapping header row displays Authors (all names in existing order), research year, program and Institutional classification when applicable; the adviser appears on a second compact row. Department, approval status and the Research information card are removed from repository presentation while API/shared-type metadata remains intact. The remaining sections are Abstract and keywords, Cite this Research and Research Document. The document keeps its compact version/filename/read-only row and private preview/download controls, with actions below the information on smaller screens and full-width preview/loading/error content. The PDF component and hook are unchanged.

researchCitation.ts generates APA 7 reference drafts from structured member surnames/given names and actual record metadata. It preserves surname particles and hyphenated names, formats initials, uses an ampersand through 20 authors and first 19 plus final author for 21+, deduplicates author identities and uses title-first/n.d. fallbacks. Titles remain as recorded to avoid corrupting proper nouns or acronyms; capitalization must be verified against APA sentence case. The compact citation section places its heading on the left and Copy APA/Copy Link controls on the right, wrapping below the heading on mobile. The generated citation sits below the header with an italic research title and hanging indent. A short APA draft note replaces the full warning paragraph; native Citation details expands to reveal all warnings. Copy APA writes the unchanged generated citation as plain text through Clipboard API and both actions briefly announce success or an actionable failure.

The citation utility distinguishes explicitly identified unpublished manuscripts, publicly available repository works and sign-in-only institutional works. Only verified HTTP(S) public repository URLs are eligible for public references; localhost, credential-bearing URLs and private detail/PDF links are excluded. Institutional references omit login URLs. Copy Link uses only a verified public repository permalink carried in derived citation metadata. Local/private addresses, credential-bearing URLs, PDF/file/download paths and temporary signed/token URLs are rejected; no link is derived from the current location or PDF blob. The current Student API supplies no public permalink, so Copy Link is disabled with a short unavailable note. This adds no API fields or backend requirements. Current Student API records support only institutional access; they do not provide the institution, degree/manuscript type, bibliographic author order, verified work/completion year, repository source name, public publication metadata or stable public URL. The displayed citation is labelled APA 7 draft and reports omissions; it never infers a thesis type, institution or public publication from approval/archival. Research year uses recorded approval/archive metadata with a verification note. No additional API fields or backend changes are introduced.

Reference rules were checked against [APA author elements](https://apastyle.apa.org/style-grammar-guidelines/references/elements-list-entry), [published dissertation/thesis references](https://apastyle.apa.org/style-grammar-guidelines/references/examples/published-dissertation-references), and [unpublished dissertation/thesis references](https://apastyle.apa.org/style-grammar-guidelines/references/examples/unpublished-dissertation-references). The generic manuscript fallback is a draft pending verified source/type metadata, rather than a claim of a complete thesis reference.

Regression tests cover layout hierarchy, optional metadata, breadcrumb/card navigation, search/filter integration, APA author limits/initials/availability/URLs, button-triggered clipboard copying/success/failure and repository-specific PDF preview/download through the existing hook. Browser automation could not run because Browser reported no available session; visual/real-browser clipboard verification is not claimed.

## Tabbed Manuscript Details

The Student details page uses Overview, Feedback & Revisions, and Version History tabs, reusing the existing detail API, Student sections, feedback component and authenticated PDF hook. A My Manuscripts / Manuscript Details breadcrumb replaces the back button. The full title, workflow status, latest version, current review stage and valid active revision deadline appear in the header. Overview contains compact progress, metadata, latest PDF actions, abstract and keywords; revision request summaries and detailed feedback appear only in Feedback & Revisions.

Tabs use native buttons with tab/tabpanel semantics, roving focus, Arrow Left/Right, Home/End, and visible focus outlines. URL hashes select the tab, preserving browser history and the existing #revision-requests, #version-history and #manuscript-pdf-actions deep links. Hidden panels remain mounted so feedback filters and PDF previews survive tab changes. Unique PDF control IDs distinguish Overview and the latest Version History file actions, which share one page-owned PDF resource.

Feedback retains all historical requests and decisions, filters and recorded reviewer/version details. Active deadlines recalculate calendar urgency and time remaining; the page updates at the next calendar day while open. Versions are sorted newest first without mutating API data. Only the latest version has preview/download actions because the existing file endpoint serves only that version. Earlier files show an unavailable explanation. Server-authorized owners and research members can upload revised PDFs through the revision endpoint; no mock success or upload records are used. Draft editing keeps its existing permission and route.

Verification includes detail tab/deep-link markup, deadline validation/urgency, preserved historical feedback, sorted versions, unique PDF IDs and existing draft/loading/error behavior. Browser interaction and visual viewport checks remain unavailable in this environment.

### Manuscript Details information hierarchy

The compact header contains only the full title and current status, latest version, review stage and applicable active deadline beneath the breadcrumb. Overview omits duplicate version and last-updated metadata, showing authors, adviser, program, department and the original submission date with progress, current PDF actions, abstract and keywords. Draft editing stays permission-aware beside the manuscript content. Tab sections reuse StudentSection without separate card borders or backgrounds on this page.

Feedback records retain contextual revision deadlines, including the active deadline summarized in the header. Full feedback remains exclusively in Feedback & Revisions. Version History uses a subtle Latest label, recorded filenames/statuses/dates and the supported latest-file actions. Revision actions are gated by server-provided resubmission permissions. Existing tab keyboard controls, deep links, error/loading states and historical records remain intact.

## Adviser joining and approved assignments

The Student Dashboard has no permanent adviser card. My Manuscripts has one contextual `StudentAdviserAction` header button beside "Submit a manuscript": "Join Adviser" (unassigned/rejected) opens a modal with `AdviserJoinForm`; "Pending Approval" opens a modal with the requested adviser, department and request date; "View Adviser" opens a modal with the assigned adviser's name, department and Assigned status (no join form). On the Dashboard, `AdviserLoginNotice` shows assigned students a one-time 3-second toast after sign-in. The adviser's email is not shown because `GET /api/adviser-assignments/student` does not return it. Joining requests approval and never assigns an adviser immediately. A synchronous guard prevents duplicate clicks, errors preserve input and normal retry remains available. Success/errors use the existing notification service, and persistent notifications come from the backend.

Submit Manuscript now displays the approved adviser as a read-only field. Unassigned students can open a Join Research Adviser modal using the same `StudentAdviserPanel`/join form; pending students cannot submit or request another adviser. Saving a draft remains available before approval. Assignment refreshes preserve the PDF and manually entered manuscript metadata. Program/department and Author 1 remain derived from the registered student. The server ignores manually supplied adviser ownership; different active coauthor assignments return an explicit conflict. Existing submission, review and role-specific revision/deadline flows continue unchanged.

Student Profile shows Research Adviser and Adviser Assignment Status under Academic information, without another join form. Adviser My Advisees includes a compact standard-size Join Code header button and modal (copy, generate, regenerate, revoke and optional expiration) and a Pending Requests header button (with count) that opens the requests in a modal. Approved students appear even before uploading a manuscript. Historical manuscript associations remain distinguishable from current assignments so existing reviewers retain their responsibilities. The Head Dashboard contains Adviser Assignments with adviser/search filters, department students and pending requests; its management modal requires a reason and explicit retention acknowledgment for all active manuscripts before reassignment/removal. No new sidebar entries or pages were added.

`adviserAssignmentService.ts` centralizes bearer-authenticated, uncached requests under `/api/adviser-assignments`. Shared types live in `types/adviserAssignment.ts`; `useAdviserAssignment` reuses `useStudentResource`. Successful mutations publish the existing manuscript refresh event and an assignment event. Dashboard/Submit status, Profile, pending adviser requests and Head assignment lists recheck every 30 seconds while visible and refresh on tab focus or same-page mutations. Code values are displayed only in the adviser's modal, with Copy Code beside the code; the Head never receives codes.

`components/student/adviser-assignment.css` keeps the EVSU styles, compact spacing and wrapping controls. At widths below 600px pending rows stack and the join button fills its row. Code text wraps to avoid horizontal overflow. No decorative icons or dependencies were introduced. Tests cover status rendering, failed/duplicate joins, private code controls, read-only profile/submission fields, active-manuscript acknowledgment, service identity/cancellation and refresh events. Browser visual checks were unavailable in this session.

Deployment: run `npm run migrate:adviser-assignments` in `backend/` before using this version. Historical manuscript associations are not automatically converted into approved student assignments.

Frontend file map for this feature:

- Created: `src/types/adviserAssignment.ts`, `src/services/adviserAssignmentService.ts`, `src/hooks/useAdviserAssignment.ts`, `src/components/student/StudentAdviser.tsx`, `src/components/student/adviser-assignment.css`, `src/components/workspace/AdviserAssignmentManagement.tsx`, `src/components/workspace/HeadAdviserAssignments.tsx`, `tests/adviserAssignments.test.cjs`.
- Modified: `src/pages/student/Dashboard.tsx`, `src/pages/student/Profile.tsx`, `src/pages/student/Submit_Manuscript.tsx`, `src/pages/adviser/My_Advices.tsx`, `src/pages/department_head/Dashboard.tsx`, `src/types/manuscript.ts`, `src/types/adviserReview.ts`, `tests/submissionSelection.test.cjs`, `tests/adviserAdvisees.test.cjs`, `README.md`.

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

The adviser, department head, and administrator dashboards start directly with their content, without a dashboard heading or introductory subtitle. The Adviser dashboard retains its four statistics, now returned by GET /api/adviser/dashboard for the authenticated adviser. Static Priority Review Queue instructions are replaced with Manuscripts Requiring Review; Quick Links are removed because the sidebar already exposes those routes. Each native clickable queue row opens /adviser/reviews/:id and displays its full title, recorded lead student, latest version, review status and relevant recorded date. Later-version dates are labelled Latest version uploaded because the API has no resubmission timestamp.

The existing adviserReviewService centralizes cancellable, uncached bearer-authenticated dashboard requests with normal session-expiry handling. The dashboard reuses the existing generic useStudentResource loader for loading, retries, aborts, visibility/focus refresh and manuscript-change invalidation. Successful adviser decisions now dispatch that existing change event. Statistics render only after a successful response; empty datasets show real zeros and an empty queue. EVSU tokens, shared cards and workspace states are reused, with responsive four/two/one-column statistics and mobile queue metadata. No decorative icons or dependencies were added.

Definitions match the backend: Pending Reviews uses the existing under_adviser_review queue; Revision Requests counts this adviser's active pending/overdue requests on still-assigned manuscripts; Approved Manuscripts counts distinct manuscripts with this adviser's recorded approvals, including historical approvals; Assigned Students counts distinct active lead/member authors across currently assigned manuscripts. No separate student/adviser assignment table exists. Other placeholder adviser pages remain outside this dashboard change.

Verification: frontend build, ESLint, all 46 client tests and all 15 MySQL-backed integration tests passed. Independent live database queries verified every adviser dashboard statistic and queue membership (1 pending review, 1 active revision request, 1 approved manuscript, 2 assigned students for the active adviser). No existing database records or schema were modified. Browser visual checks remain unavailable.

## My Advisees

/adviser/advisees is a read-only assigned-student monitoring page using GET /api/adviser/advisees. Existing manuscript/member associations form one card per manuscript ID, with deduplicated assigned authors displayed first, associated program, secondary manuscript title, latest version and current status. Review stage uses the existing status-to-stage labels only when status is recorded. The API supplies student programs; the associated program comes from a consistent lead-author program, with missing/conflicting values shown as unavailable. Counts show distinct manuscript IDs and unique assigned student IDs; filtered counts include every author on matching manuscripts. Search by title or author and status filters remain available, including students without manuscripts. Cards contain no navigation or review actions. This client presentation creates no research-group entity, group IDs or API fields.

The API supplies student programs rather than a manuscript program. Cards use the recorded lead author's program, never an arbitrary member's program; absent or conflicting metadata is unavailable. All group cards are native links to the existing /adviser/reviews/:id details page with no extra action button. That page and its backend endpoint currently authorize only under_adviser_review manuscripts; other statuses reach its existing unavailable state. Supporting details for every status requires a backend authorization/API change outside this client-only implementation. The assigned-members endpoint excludes inactive students, so the client displays all associations returned by that authorized API.

Regression coverage verifies shared-manuscript deduplication, complete membership after search/filtering, distinct IDs with identical titles, lead roles, missing/conflicting metadata, card links, student detail routes and loading/error/empty states. Browser visual verification was not performed.

## Adviser research repository

The Adviser repository reuses the Student institutional repository list and read-only details, including search, filters, pagination, citations and authenticated PDF preview/download. Card links and breadcrumbs stay under `/adviser/repository`. Both roles use the existing `/api/student/repository` endpoints, authorizing active students and advisers. The collection remains private institutional approved/archived research with completed review evidence.

## Adviser Review History

Review History calls GET /api/adviser/reviews for real completed adviser review events. The client loads all matching search pages (50 events per request, the existing API maximum) before grouping by manuscript ID and paginating ten complete groups per page. Search remains server-backed, preserving title, submitting-student and research-member name matching. Decision filters match any recorded decision in a manuscript and retain its full timeline; the heading badge always shows the latest decision. Newest/oldest sorting orders manuscript groups by their latest review date, while timeline entries always remain newest first, with review ID breaking date ties. Missing dates sort after dated reviews within timelines. URL controls reset group pagination to page 1; decision, sort and page changes reuse loaded search results.

Each compact shared EVSU card shows its manuscript title once, latest decision badge and decision count, followed by an expandable review timeline. Each version/decision/date entry expands in place without navigating away from Review History. Distinct review IDs are retained even when the same version was reviewed repeatedly. Duplicate review IDs across fetched pages are deduplicated. Reviews without a manuscript ID remain separately accessible rather than being merged by title or grouped together as null. Loading, retry, no-history/no-match and clear-filter states are preserved; a failed API page rejects the load instead of showing incomplete timelines. All-page fetching costs additional requests for large histories; backend group pagination would require a separate API change. No backend or database changes are made.

HistoricalReviewEntry replaces the removed Historical_Review page and /adviser/history/:id client route. Opening an entry mounts its read-only content and fetches GET /api/adviser/reviews/:id for matched revision deadlines and current PDF permissions. Submitted feedback, submitting-student information, reviewed PDF filename and upload date from the list remain visible while that request loads or fails; failures offer retry. Closing an entry unmounts the detail and PDF hooks, aborting requests and releasing private blob URLs. The content has no decision-editing controls. Missing associated metadata is explicitly unavailable while the real review remains visible. The reused PDF component and hook accept a specific historical file loader; GET /api/adviser/reviews/:id/file rechecks existing permissions for the exact reviewed version. Unauthorized/older PDFs are unavailable and never substituted with the latest file. Blob URLs, cancellation and preview/download reuse retain their existing cleanup.

Review History remains inside the existing adviser ProtectedRoute. Services preserve bearer identity, uncached reads, session expiry and abort signals; the shared resource loader refreshes on focus, visibility and successful review mutations. Client regression coverage verifies complete multi-page loads, repeated version decisions, ID-based grouping, latest badges, date ordering, group pagination, complete timelines under filters, orphan records, cancellation, page failures, native expansion, lazy detail mounting, inline feedback/deadlines/PDF permissions and removal of detail navigation. Browser visual checks were not performed.

### Historical review Research Members field

Expanded historical review content labels the author field Research Members. The current GET /api/adviser/reviews/:id response does not include members; it only supplies the submitting student as student_name. The client displays that real name once, explicitly labelled Submitting student, with Full member list unavailable. Missing student metadata shows Research members unavailable. It does not infer membership from names or fetch unrelated/live-review records. Full member rendering, deduplication by identity and stored ordering require an authorized members array sourced from manuscript_members joined to users, including manuscripts.student_id when absent from membership. No backend, schema, API contract or shared type was changed.

### Staff profile consistency

Adviser and Department Head My Profile pages reuse StaffProfile, Student page/section components and existing responsive profile styles. Both show authenticated names, initials, emails and the appropriate account role instead of sample identities or workload figures. Academic information remains read-only; the authentication response does not provide staff department metadata, so Department is explicitly unavailable. No student-only API requests, new endpoints, route or backend changes are introduced.

## Student manuscript revision resubmission

Manuscript Details now supports POST /api/manuscripts/:id/revisions through manuscriptService. The existing tabs and design remain. An Overview notice appears only in revision states and holds the active deadline; the header retains status and latest version without another deadline. Resubmit Manuscript appears only when the server authorizes the submitting student and opens #resubmit-manuscript in Feedback & Revisions, scrolling and focusing the section.

ManuscriptResubmission presents the eligible request's reviewer name/role, request date, actual feedback and deadline above the PDF field, optional response and Submit Revision. The active request and its matching review appear once in this tab; historical feedback stays below. PDF filename, media type, nonempty size, 50 MB limit and %PDF- signature are checked before upload; the backend repeats validation. Submission errors retain form input. Busy state and a synchronous guard prevent repeat clicks.

Successful submission emits the existing manuscripts-changed event once, refreshing detail tabs and mounted dashboards; returning to the dashboard also refetches records. The page returns to Overview with confirmation and the refreshed workflow/version. The shared resource hook optionally preserves data while background refreshes are in flight, used only by Details so file-picker focus does not discard the selected PDF/response. Changed manuscript/session loaders still clear the data. New version changes invalidate the shared PDF resource.

The backend preserves earlier version files and review events, resolves active requests and returns revisions to the requesting stage. Active student group members can read and resubmit eligible revisions before the deadline; the original submitting student remains the manuscript owner. Historical PDF actions retain their existing availability restrictions. Client types now include server-provided resubmission permission, eligible request ID and revision/review identity references; feedback association uses those references when available, retaining the old conservative fallback for older responses. No mock data or schema changes are introduced.

Revision verification: production build, ESLint and all 60 client tests passed. All 27 backend MySQL integration tests passed, including real frontend revision requests against the isolated database and repeated revision cycles. No connected browser was available for visual/focus interaction verification; R2 was mocked in integration tests.


## Department Head API integration

All Department Head pages now fetch real authenticated /api/head data through headWorkspaceService and shared TypeScript contracts. Existing EVSU layout, compact tables/cards, sidebar, identity header and navigation are preserved. HeadResource is view state; API types reflect actual server responses. ProtectedRoute remains authoritative on the client, with department/reviewer authorization enforced by the backend.

- Dashboard calls GET /api/head/dashboard for active/pending/approved counts, real adviser workload, the department attention queue, recent activity and unread notifications. Summary values do not count a paginated list.
- Manuscripts and Pending final approvals call GET /api/head/manuscripts with backend title search, status/program filters and ten items per page. Approval view fixes status to under_department_head_review. Search debounces 350 ms; changing filters resets page 1. The shared responsive table keeps one action: Review when the server grants canReview, otherwise View Details. Titles are clamped to two lines; details retain the full title.
- Manuscript Details calls GET /api/head/manuscripts/:id for real authors, adviser/academic fields, version-specific feedback, revisions and similarity metadata. Final approval and revision feedback/deadline call POST /approve or /request-revision with the exact current version and appear only when the server grants canReview. Earlier decisions remain read-only. Historical versions use authorized exact-version GET /file?versionId=... reads through the existing PDF hook/component.
- Repository calls GET /api/head/repository with title/author/keyword search, program/research-year/status filters and server pagination. The approved/archive collection is private to the head's department and requires completed review evidence. Approval does not grant public publication access. Research year comes from approval/archive/submission metadata and is not a publication year. Discovery cards reuse StudentResearchCard with optional private route/access/metadata props; other roles retain their defaults. The new protected /head/repository/:id route calls GET /api/head/repository/:id and uses the details page in read-only repository mode. PDFs use /api/head/repository/:id/file and never expose R2 URLs.
- Analytics calls GET /api/head/analytics for four overview metrics, output by submission year and department program, recorded research domains, current workflow status, a sortable adviser workload table, and repository view/download totals, top manuscripts and monthly trends. Charts use only returned counts. Compact filters include program, recorded academic year and inclusive submission dates. Usage additionally filters access-event dates within the selected submission cohort. Hidden list/report URL filters do not affect this page. No semester is inferred.
- Reports opens a compact generator titled Research Reports, with Report Type, Reporting Period and Program. Custom dates and recorded academic years sit under Advanced Filters. The default accreditation report loads on entry, and changing any report filter automatically requests updated data. Generate Report remains available for manual refresh. The Report selection heading is omitted. HeadReportPreview renders real paginated tables and relevant metrics, with secondary distributions collapsed. Export PDF and Export Excel use the generated snapshot ID and original filters so every matching row is exported, not only the preview page. Changing filters cancels any pending request and disables exports until the updated preview arrives.
- Notifications calls GET /api/head/notifications with All/Unread/Read and server pagination. PATCH /notifications/:id/read and /notifications/read-all implement the actual read controls and unread counts. Unknown read states stay in All; no data is marked read merely by fetching.
- My Profile keeps the Student profile design and authenticated account name/email, now loading the assigned department from GET /api/head/profile. StaffProfile's optional academic content slot leaves the Adviser profile unchanged.

useHeadResource reuses useStudentResource for abortable loading, retry, session/focus/visibility refresh and manuscript mutation invalidation, and adds notification read-event refresh plus a 60-second poll while visible. Details preserve loaded form/preview content during background refresh. Optional supplied resources are presentation/test inputs and do not issue extra API reads. Head review success dispatches the existing manuscript change event once, refreshing dashboard/details/history views; read-state success emits the head notification event. No local mock records or hardcoded statistics are introduced.

New shared integrations include useHeadQuery, useHeadResource, HeadReportFilters, HeadVersionPdf, HeadPaginationControls and the existing HeadUI/HeadManuscriptCollection. headWorkspace types describe real list/detail/dashboard/analytics/report/notification/profile responses. headWorkspaceService centralizes bearer headers, cancellation, no-store reads, session expiry, mutations and protected binary downloads.

The backend uses existing tables and transactions; no migration was needed. Missing public publication authorization/date/visibility, separate domain metadata, adviser capacity and accreditation-compliance evidence remain explicitly unavailable rather than inferred. Public/Student sample repositories are unchanged and are not a data source for the Head workspace.

### Author presentation

Research repository author lists use the same styling for every name, preserving the existing names and order. Student Research Details and Adviser research member lists no longer display lead badges or parenthetical lead labels; individual Adviser author roles are labelled Author. Department Head and Public repository views already present plain author lists and retain that behavior. Lead/member API fields remain intact for existing relationships and metadata selection; no sorting, citation order, API, permission, backend or database changes are introduced.

### Shared repository details metadata and abstract states

RepositoryMetadata is reused by Student and Department Head repository mode (Public Research Details uses the public catalog layout described under Public research catalog). Each view preserves names/order and its existing access rules; Head retains Department only access information. ManuscriptResearch has an optional repository presentation mode: abstract and keyword tags when available, No abstract available. when only the abstract is missing, no unnecessary keyword placeholder, and one No abstract or keywords available. message when both are missing. Long abstracts remain expandable, and Public keyword tags retain their existing explore-search links. Normal manuscript workflow pages retain their original metadata, review actions and abstract presentation; Head repository version/PDF history is preserved under Research Document.

Student and Head repository requests remain live API integrations. Public Research Details still uses its existing sample source because there is no public repository API; this client-only presentation change does not fabricate a new data source or publication permissions. Adviser Repository now shares the institutional repository and has its own protected details route. All API endpoints, shared data types, citation generation/copy actions and PDF permissions remain unchanged.

Manuscript Reviews refreshes on mount, manuscript changes, window focus and return to a visible tab through the shared resource hook, and every 60 seconds while visible. Background reads retain the current list. The empty state has no Refresh button or zero waiting badge; failed requests retain Try again.


### Compact Department Head workspace

Dashboard shows three server summary counts, a compact attention queue and adviser workload list, and the latest three activity events sorted newest first. Activity uses concise plain text summaries and manuscript links; unknown action types retain a neutral heading because the API only returns descriptions. Sidebar destinations are not repeated in Quick Access.

Analytics keeps existing calculations and filters, omits summary cards and the redundant department chart, and hides missing/placeholder keyword data. Its empty state has no redundant Research distribution heading. Count charts show a zero-based labelled scale with headroom. Monthly submission/approval series use chronological line charts when at least two recorded months exist, retaining an accessible list of exact values. Missing months are not fabricated.

Reports defaults to Accreditation Summary Report. Its five current UI types are Research Output, Accreditation Summary, Adviser Workload, Manuscript Review and Repository Usage; legacy all/status/approved/program requests remain supported by the API. Reporting periods include all time, this calendar year, previous calendar year and a custom inclusive submission-date range. The server resolves year presets in Asia/Manila. Usage also filters access-event dates; unrecorded semesters are never inferred. Department is taken from the authenticated Head without a selector. Snapshots expire after 15 minutes or server restart/eviction; the page offers regeneration on errors while retaining filters. Workflows and role permissions are preserved.


### Department Head and Student UI consistency

Department Head uses the Student workspace shell styles, including the fixed navigation/header and independently scrolling content area. Content padding comes from DashboardLayout for both roles. HeadPage continues to compose StudentPage and StudentSection; summary grids/values and form fields now use the existing Student classes instead of separate typography and control styling. Cards inherit the shared EVSU surface, border, radius and padding.

Dashboard attention and adviser workload share the Student two-column dashboard grid, stacking at 900px. Analytics uses that same breakpoint; research cards retain the Student repository's 1000px layout. Summary grids retain 1100px/420px transitions, and controls/actions use 44px mobile targets at 600px. Manuscript tables use compact rows and stack at 767px, matching the Student manuscript controls' transition. Details reuse Student manuscript typography and feedback/PDF styling; notifications reuse the compact Student notification rows while retaining all Department Head read controls. Profile continues to reuse StaffProfile and Student profile components. Empty states use content-driven heights in Head pages. Student pages, API calls, data calculations, permissions and export handlers are unchanged.

Reports use one responsive filter/action grid, 16px desktop / 12px mobile card padding, 12px section gaps, 8px action gaps and compact 6px table row padding. Metadata choices reuse the existing departmental manuscript API; report data loads on entry and whenever report type, period, program, academic year or dates change. Incomplete custom ranges request both dates before loading. Shared headReports types, generateHeadReport and HeadReportPreview keep API handling and table presentation separate from the generator. Loading disables duplicate requests; failures preserve filters and support retry; empty reports retain their real zero-valued metric cards and show one message for the details. Desktop exports align to the preview header's right, and mobile tables scroll horizontally. Head notifications retain the Student count/filter header, event headings, right-aligned timestamps, unread markers, two-line descriptions and manuscript titles, whole-row links, mark-as-read actions and server pagination.

Head manuscript lists, research repository and notifications use HeadEmptyState for one centered empty-state message. Analytics retains zero totals and per-section empty states when its cohort is empty. Empty notification lists hide the zero count, and Mark all as read is shown only when unread notifications exist; filters remain available.

### Department Analytics

Apply the backend `npm run migrate:analytics` migration before using the new page. `departmentAnalytics` types describe the extended response; `headWorkspaceService` owns reads and verified-domain updates. `DepartmentAnalyticsSections` contains the sortable adviser table and optional unclassified-manuscript metadata form. Existing HeadSummary, StudentSection, HeadAnalyticsChart, HeadReportFilters and HeadContentState are reused. Analytics cards use 16px desktop / 12px mobile padding, EVSU colors and a horizontally scrollable workload table.

Approval rate is unique manuscripts with a recorded final approval divided by all scoped non-draft manuscripts. Revision rate includes any recorded historical revision request, even after approval. Average review time uses elapsed actionable-to-decision timestamps; missing/inconsistent timestamps show Not recorded rather than zero. Completed adviser reviews and revision requests count unique manuscripts. Sort controls toggle adviser name, assigned manuscripts or pending reviews. All department restrictions are enforced by the API.

Research domains require explicit verified metadata; existing records show Not recorded. The domain form lists up to 50 unclassified manuscripts matching the active filters and saves via PATCH /api/head/analytics/manuscripts/:id/domain. It does not alter manuscript workflows. Public/institutional repository domain search remains unsupported by those existing endpoints.

Repository tracking is performed server-side: one authorized detail view per user/manuscript per rolling 30-minute window; download totals measure completed PDF attachment transfers, including preview retrieval via the same endpoint. Cached blob downloads create no new server transfer. Historical usage is unavailable. Loading/error states hide stale statistics and support retry; empty sections display actual zero counts or no recorded data.

## Toast notifications

The app mounts one NotificationViewport in App. NotificationMessage adapts page-owned action feedback to notificationService; shared notification types live in src/types/notification.ts. No new dependencies or API contracts are introduced. Toasts use EVSU tokens, consistent padding and a responsive top-right stack with accessible live messages and no Close button. Success/info dismiss after 4 seconds, warning after 5 seconds, and error after 6 seconds. Matching kind/message notifications share one visible toast and one timer; dismissing or unmounting clears timers, and rerenders do not restart the countdown.

Student Submit Manuscript reuses its notice state for both draft and submission success instead of separate banners/timers. Adviser approval shows exactly ?Manuscript approved and forwarded to the department head.? without a return-list link. The existing Back to manuscript reviews link remains. Approval and revision update the local status and hide completed review controls while the existing manuscript-change event refreshes lists. Completed head decisions and student revisions remain protected after their success toast disappears.

Transient action feedback is shared across login/registration, sign-out errors, draft/submission/resubmission, adviser/head decisions, PDF preview/download failures, report export errors, notification update errors, and public/student citation copy actions. Services continue returning results or throwing errors; they never independently display a duplicate toast. Field validation, missing academic-profile guidance, loading/result counts, repository access notes, stored notification history and recoverable ErrorState panels remain persistent contextual UI, including their retry/navigation controls.

Notification tests verify all four durations, programmatic dismissal, duplicate suppression, timer cleanup, accessible presentation, and adviser completion behavior. Run npm test, npm run lint and npm run build from client.

The department-head Manuscript Details page shares the adviser review header, responsive document/sidebar grid, PDF card, compact Review actions, Summary and Version history styling. The current version previews automatically through the existing authenticated head PDF service; historical versions retain their existing preview/download controls. Head approval/revision permissions, toasts, reviewer feedback and similarity reports are preserved. The read-only head repository details layout remains unchanged.

Head manuscript review details use breadcrumb navigation, a title capped at two desktop lines, and actual workflow status/version metadata. The right column contains Review Actions, Manuscript Information, consolidated Review History and newest-first Version History. Compact version rows retain authenticated Preview/Download controls and filename tooltips. Analysis & Insights below the PDF displays existing similarity data only; the API has no AI insight results. Scoped head-manuscript-detail.css keeps two columns on tablets and moves available review controls ahead of the PDF on mobile. Shared ManuscriptPdf compact controls are opt-in, preserving other pages.

Head review details hide the entire Review Actions card unless backend canReview permits actions and the current decision has not already completed locally. Review History uses independent native details/summary accordions, all initially collapsed, in descending review-date order. Collapsed summaries show stage, decision badge, version and date; expanded content retains reviewer, complete multiline feedback, deadline and revision status. Version rows show version, filename and Current without repeated upload metadata. Individual historical downloads remain because the main viewer downloads only the current version; previews never update manuscript.current_version.

The head Manuscript Details Version History is informational only: its per-version Preview and Download buttons have been removed. The main current-version PDF viewer keeps its download/retry controls. Head repository Research Document controls are unchanged.

Head Manuscript Details now integrates version selection into the PDF Manuscript header and removes the sidebar Version History card. The compact selector lists recorded versions newest first with filenames and the actual Current badge, defaults to the latest version, and changes only local preview selection. Preview and Download both reuse the authenticated exact-version head PDF service and existing PDF hook. Switching cancels obsolete requests and releases private object URLs. Main workflow status/current_version and review permissions are unaffected; repository Research Document controls are unchanged.

The version selector beside Download PDF has been removed from Head Manuscript Details. The main viewer previews/downloads the latest recorded PDF; the page header version label remains.

On mobile, the Head PDF Manuscript card keeps its title/filename on the left and Download PDF on the right in one row; long filenames truncate with a tooltip.

On mobile only, Head Manuscript Details uses CSS ordering with one instance of each section: breadcrumbs/header, Manuscript Information, available Review Actions, PDF Manuscript, Analysis & Insights, then Review History. Desktop placement and all interactions are unchanged.

My Manuscripts cards use 12px vertical and 16px horizontal padding, 8px list gaps, 4px title/version spacing, 8px before metadata and 3px between metadata labels and values. The result count stays 5px above the first card. The compact metadata grid has three columns on desktop, two on tablets and one on mobile. Review stage, Submitted and Adviser remain; Last updated is omitted from cards while the existing Recently updated sort remains unchanged. Titles retain their existing display behavior, and card heights follow content. Whole-card navigation and revision deadline/retry actions are preserved.

On mobile, My Manuscripts Search by title, Sort manuscripts and Filter share one compact grid row with flexible search/sort widths, 6px gaps and 44px controls. Filtering, search and sorting behavior are unchanged.

My Manuscripts toolbar now uses a full-width mobile search row followed by a flexible Sort dropdown and compact Filter button. Controls are 40px tall with 14px values/buttons and 12px labels; mobile padding is 12px, horizontal gaps 8px and row gaps 12px. Desktop keeps its horizontal arrangement.

Adviser result cards (My Advisees, Review History, repository and dashboard review queue), Department Head repository cards, and Admin activity cards use 8px vertical gaps. Existing result-count groups retain their 5px gap; table rows, statistic cards and internal card spacing are unchanged.

Shared page spacing uses 12px between major sections, 4px from page titles to descriptions, 8px from section headings to content, and 8px vertical result-card gaps. Result-count groups retain 5px gaps. Student and Admin simple cards use 12px vertical/16px horizontal padding; review cards retain 16px padding and complex form, table, modal and PDF layouts retain their intentional internal spacing. Desktop and mobile overrides share these standards. No routes, APIs or behavior were changed.

My Advisees groups unique assigned students into compact cards with their recorded program and filtered manuscript count. Each manuscript appears under its associated students with a clamped linked title, version, review stage and status. Searches match student names or manuscript titles; status filters apply to manuscripts and hide empty groups except the explicit No manuscripts filter. Result totals count unique visible manuscripts and students. Active adviser revision deadlines are confirmed through the existing manuscript detail API before a deadline-management link is shown. Cards use 16px desktop/12px mobile padding and 10px list gaps.

Review Progress retains four ordered stages with 4px status lines and matching backgrounds: green completed/approved (`#DCFCE7`), red needs revision (`#FEE2E2`), yellow pending review (`#FFF8DB`), and neutral not started with a gray dashed line. The active workflow stage retains its rounded corners. Reviewer labels use the latest recorded decision and current workflow; a newer resubmission makes the requesting reviewer pending while preserving earlier approvals. Final Approval is shown separately as Approved or Not Reached.

Student, Adviser and Department Head Notifications reuse NotificationFilters and NotificationItem for the Student count/filter header, unread marker, timestamp, descriptions and whole-row links. Adviser Notifications has a protected route and navigation entry and displays stored notifications addressed to the authenticated adviser, with recorded read state. Department Head retains its notification API, pagination and mark-as-read actions.

Notification centers fill the available main content width on desktop, tablet and mobile without a maximum-width cap. Shared rows size to content with 10px vertical padding, subtle dividers, two-line messages, and a compact timestamp/action column on desktop. On mobile, metadata wraps below the message; filters, unread markers and manuscript navigation are preserved.

Department Head notification filters reset pagination when switching All/Unread/Read. Successful individual or bulk read actions reset later pages to page 1 and explicitly refresh the list; duplicate mutations are blocked and failures retain the read state with an error message. Student and Adviser now use the authenticated /api/notifications API for paginated All/Unread/Read filters and persisted individual/bulk read actions.

## Profile photos

Student, Adviser and Department Head profiles use the shared `components/ProfilePhoto.tsx` in the summary card: clicking the avatar opens the file picker and then a compact crop modal (`ProfilePhotoCropper`, drag to reposition, zoom slider, circular preview) that uploads a 512px JPEG; initials remain the fallback. There is no remove button in the UI (the backend `DELETE` endpoint remains). `services/profilePhotoService.ts` calls `/api/profile/photo` with the bearer token and checks type (JPEG/PNG/WebP) and the 2 MB limit before uploading; the backend validates again. `hooks/useProfilePhoto.ts` loads the private image as a revocable object URL and reloads after `profile-photo-changed`. Feedback uses the existing 3-second toasts.

## Sign-out confirmation and online status

The sidebar Sign out button opens a "Sign out?" confirmation (existing `Modal`, rendered into `document.body` so the sticky mobile sidebar cannot cover it). `AuthContext` sends a presence heartbeat every 60 seconds while signed in (`services/presenceService.ts`) and marks the user offline on sign-out. The student's Adviser modal shows the green dot only when `adviser_online` is true, i.e. the adviser is signed in and active within the last 2 minutes.

## My Advisees cards

My Advisees tracks assigned students and progress only; review actions (decisions, revision requests, deadlines, PDFs) stay in Manuscript Reviews. Each card shows the student name with the program below it, a "Previous association" badge only for historical (not current) associations, then "Latest manuscript" (one) or "Manuscripts" (several) with a two-line title, status badge, muted version (`v2`) and a read-only revision due date when one is active. Each manuscript has one "View Manuscript" link to the existing `/adviser/reviews/:id` page. Cards use a responsive grid (min 360px columns) and stack on mobile. Search, status filtering, Join Code and Pending Requests are unchanged.

The administrator repository route depends on `src/pages/administrator/Repository_Management.tsx`. Its existing demo table is preserved; Import existing manuscript loads department/program options from the authenticated historical repository API and opens `ImportManuscriptModal`. Saved historical imports persist through that API and are not inserted into the session-only demo table.


## Database-connected public catalog

Public Home, Browse Research, Advanced Search and Research Details now load GET /api/public/repository through the configured API origin and PublicRepositoryContext. Search/filter options, counts, department collections, related research and pagination use the returned records. Public pages never import sample research or fall back to fictional data. PublicLayout provides loading, backend errors with Retry and fresh reads on public path navigation. Empty databases produce empty catalogs.

Cards display title, authors, research year, department, program, abstract and keywords. Only final-approved eligible submissions and verified historical imports authorized for public metadata appear. Details use the same fields, keyword links and citation copy; unsupported adviser/type/QR metadata is removed. PDFs retain signed-in institutional access. Verify queries the existing /api/repository/verify/:code endpoint for real historical provenance identifiers. Earlier public sample-catalog descriptions are superseded. Mock records remain as test fixtures and in unrelated demo screens.

### Student manuscript overview presentation

Student Manuscript Details uses equal-width metadata cells for authors, adviser, program, department and original submission: three columns on desktop, two at tablet widths and one below 480px. Labels sit 5px above wrapping values. Overview sections use subtle dividers and 24px combined spacing; header, tabs, review progress and manuscript actions retain their behavior.

Research information keeps Abstract and Keywords together. This page opts into a five-line CSS abstract preview capped at 900px, with Show More / Show Less and responsive overflow detection. The complete abstract remains in the rendered paragraph; expansion removes the clamp. Outlined keyword chips wrap with compact padding. The shared research component retains its previous presentation on other pages. API calls, stored text and workflow permissions are unchanged.

Student signup loads GET /api/auth/academic-options and requires department/program selection. Changing department clears the selected program. Failed option loading offers Retry; creation is disabled until options load.

Public QR verification at /verify?code=UUID now supports student approvals and historical provenance. Student results display title, authors, Department Head approval status, approval date (Asia/Manila), approved version and identifier. Historical results retain their distinct provenance scope. The page requests the anonymous /api/repository/verify/:code endpoint, shows loading/error results, and never exposes manuscript PDFs. VerificationResult and shared verification types keep source-specific fields separate. Tests: node --test tests/qrVerification.test.cjs; frontend build and targeted ESLint cover the changed files.

Approved/archived student manuscript details show a compact QR Verification row below the Manuscript Information fields only after the existing QR endpoint confirms a nonempty record for the current version. The title/header retains only its status badge. The row has a QR label, subtle ready status and a 34px outlined View QR action with QR icons; the existing viewer modal is preserved. StudentManuscriptQr opens the existing modal, loads GET /api/manuscripts/:id/qr with the session token, and displays the saved SVG as an image, approved version, identifier and Open public verification link. The component shows loading, unavailable/error and Try again states; closing aborts loading and reopening fetches the current record. Older approvals without stored QR codes remain unavailable. No PDF is changed and opening the viewer does not generate another QR. Tests: node --test tests/studentQr.test.cjs.

The public Verify page uses camera QR scanning or a saved QR image rather than a typed identifier form. QrScanner uses jsQR to decode pixels locally; images/video are not uploaded. Valid verification URLs or UUID QR payloads are reduced to identifiers and checked against the repository API; scanned external URLs are never followed. Existing /verify?code=UUID links still verify automatically. Camera scanning requires browser camera permission and HTTPS (or localhost); the image option supports browsers without camera access. Stop, navigation, or hiding the tab releases camera tracks. Invalid payloads, denied access, unreadable/no-code images and uploads over 10 MB show errors. A new scan clears the previous verification result. Scanner tests: node --test tests/qrScanner.test.cjs; generated QR image pixels are decoded in the tests. Physical camera hardware and browser permission dialogs have not been exercised.

Duplicate prevention feedback keeps the existing Submit Manuscript form. Structured server conflicts open DuplicateManuscriptModal with Manuscript Already Submitted (no override) or Possible Duplicate Manuscript (Close / Confirm and submit). Confirming sends acknowledgePossibleDuplicate=true on a new backend-validated request; form values and selected PDF are retained. Only existing authorized members receive View existing manuscript; otherwise the message suggests requesting access from the existing owner or adviser. ManuscriptDuplicateError preserves the structured code/message in the existing XHR service. Draft saving and legitimate revision forms keep their workflows. Tests: node --test tests/duplicateSubmission.test.cjs tests/studentManuscript.test.cjs tests/manuscriptRevision.test.cjs (25 passed); changed files pass targeted ESLint and production build.
