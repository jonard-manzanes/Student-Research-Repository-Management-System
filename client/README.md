# Research Repository Frontend

## Enrollment Management

Department Heads can open **Enrollment Management** at `/head/enrollment` from their sidebar. The page uses the existing EVSU page, cards, tables, buttons, pagination and modal components. It provides five summary counts, searchable enrollment rows, separate batch history, filters for eligibility/registration/year/semester/batch, and 5/10/20-row pagination. Email verification and account activation are displayed separately from enrollment eligibility; name/department mismatches are flagged for review.

Download the four-column Excel template, upload `.xlsx` or CSV, review the complete preview/error list, select batch metadata and a 3/4/5/6/8/12-month or custom validity period, then confirm import. Middle name is optional. Files are limited to 2 MB and 5,000 rows. The backend assigns the authenticated head's department. Students can be added manually, edited, extended, revoked/restored per record, or restricted/restored across every batch. Batch validity may be extended or shortened; individual exceptions remain independent. All actions use live backend endpoints.

Enrollment checks start in preparation mode per department. After preparing lists and reviewing pending students, the head explicitly enables checks through a confirmation dialog showing the effect on existing accounts/sessions. The migration does not automatically lock out existing students. See `backend/README.md` for rollout, database migration and complete API details.

`src/types/enrollment.ts` holds shared contracts, `src/services/enrollmentService.ts` handles authenticated API calls, `src/components/workspace/EnrollmentForms.tsx` provides import/student/date forms, and `src/pages/department_head/Enrollment.tsx` coordinates the page. Enrollment errors from authenticated services clear the session and preserve the backend message on the login page. Existing protected routes redirect signed-out students; the presence heartbeat checks idle sessions as well. The email-verification page shows the actual backend result, including pending enrollment. Registration and program selection remain available before enrollment is listed.

Run `node --test tests/enrollment.test.cjs tests/presence.test.cjs` for enrollment API/form/session tests, `npm.cmd run lint` for ESLint and `npm.cmd run build` for TypeScript plus the production bundle. No mobile application files are changed by this feature.

## Login screen

When sign-in returns EMAIL_NOT_VERIFIED, a dedicated Verify your email screen
shows the account email, resend action, delivery feedback, spam-folder guidance,
and Back to sign in. Resend errors allow retry; a successful request remains visible
until returning to sign in. Optional sign-in codes keep their own Resend code action.


## Email domain switch

Set `REQUIRE_EVSU_EMAIL=false` in `backend/.env` to accept any valid email address,
or `REQUIRE_EVSU_EMAIL=true` to require `@evsu.edu.ph` (the default). Restart the
backend after changing it. The code default is in `backend/src/config/auth.js`.
This single policy covers web and mobile registration, sign-in, password recovery,
verification resend, and administrator user creation/editing. Clients check email
format locally; the backend enforces the domain and returns its validation message.
Rebuild updated clients once to remove the old hardcoded EVSU checks; later policy
changes only require a backend restart. Existing non-EVSU accounts cannot sign in
or request recovery while EVSU-only mode is enabled.


## Submit Manuscript form

The student submission form uses four numbered sections: PDF upload, research
title and abstract, authors and academic information, and discovery keywords
with academic year. Required submission fields use asterisks; submission requires
a nonempty abstract and at least one added keyword. Incomplete work can still
be saved as a draft. The existing
draft saving, PDF extraction, adviser assignment, duplicate checks, and API
payloads are preserved. A visible Add keyword button complements Enter for
touch users. Scoped styles in `pages/student/submit-manuscript.css` provide
consistent controls, keyboard focus, responsive field stacking, and larger
mobile controls. Form errors and instructions are associated with their fields.

## Sign-in verification switch

Set `SEND_SIGN_IN_VERIFICATION` in `src/config/auth.ts` to `true` (default)
to email a six-digit sign-in code, or `false` to sign in with email and
password only. There is no UI toggle. Restart the dev server after changing
the setting; rebuild and redeploy the production web app to apply it there.
The code flow uses `/api/auth/login/code` and `/api/auth/login/verify-code`,
including resend and change-account actions. Account email verification and
password-reset verification still follow backend rules.

`/forgot-password` is linked beside the login password label. It validates the university email locally, calls `POST /api/auth/forgot-password`, and then shows a neutral "Check your email" confirmation (it never reveals whether the account exists). The emailed link opens `/reset-password?token=…`, where the user enters and confirms a new password (8–72 bytes, show/hide toggle) which is sent to `POST /api/auth/reset-password`. Malformed links show an invalid-link screen; expired or used links show the backend error with a link to request a new one; success links to sign in. Registration now creates an unverified account: the sign-up success message tells the student to check their EVSU email. The emailed link opens `/verify-email?token=…`, which verifies automatically (one request per token, safe under StrictMode) and links to sign in; failed or expired links show the error and a form to send a new link (`POST /api/auth/resend-verification`). Signing in to an unverified account shows the backend message plus a "Resend verification email" button. These pages share `components/AccountRecoveryLayout.tsx` (campus background, EVSU branding, login form styling).

Sign-up shares the login page's campus background, 48% maroon / 52% white desktop panels, EVSU seal and white card styling through `login-page.css`. Below 900px, both use a compact 76px logo banner with a 44px seal and a stacked form. Registration retains all account/academic fields, validation and API behavior. Its footer stays in normal flow so it cannot overlap the longer registration form.

The login page keeps a maroon left panel (48%) and white right panel, with a fixed campus photograph behind both, positioned center bottom and scaled to cover. The panels use 88% opacity maroon/white backgrounds with a straight seam. The solid white login card retains its content, fields, border and size, with a soft shadow. Existing mobile stacking and authentication behavior are unchanged. Styles are scoped in `src/pages/login-page.css`.


## Database-connected public catalog

Public Home, Browse Research, Advanced Search and Research Details now load GET /api/public/repository through the configured API origin and PublicRepositoryContext. Search/filter options, counts, department collections, related research and pagination use the returned records. Public pages never import sample research or fall back to fictional data. PublicLayout provides loading, backend errors with Retry and fresh reads on public path navigation. Empty databases produce empty catalogs.

Cards display title, authors, research year, department, program, abstract and keywords. Final-approved eligible submissions and completed archived historical imports authorized for public access appear. Details use the same fields, keyword links and citation copy; unsupported adviser/type/QR metadata is removed. Student PDFs retain signed-in institutional access; historical originals also require institutional sign-in. Verify queries the existing /api/repository/verify/:code endpoint for real historical provenance identifiers. Earlier public sample-catalog descriptions are superseded. Mock records remain as test fixtures and in unrelated demo screens.

Admin repository management labels its year column, filter, sort and details as Research year. Student records use the calendar year of final approval; historical imports use the entered research year. Records without that date or year show Not recorded.

Repository rows open manuscript details when clicked or focused and activated with Enter or Space. The View button remains available. The repository table omits the QR verification column.

User Management rows open Edit user; Activity Logs rows open Log details. QR Management rows open verification details when a valid QR exists, or manuscript details otherwise. All support row clicks and Enter/Space, while existing action buttons keep their own behavior.

Activity Logs separates Search and filters from the Audit events container, which holds the result count, events table and pagination.

Department manuscripts also separates its search controls from its Manuscripts container (results, table and pagination). The search container uses only the small field labels, without a section heading. The shared final review queue keeps its existing layout.

Department manuscript rows open manuscript details on click or Enter/Space, including the final review queue. Adviser cards open a details dialog showing saved department and workload figures. Existing review/view links and Remove buttons keep their own actions.

The Reports preview hides the Research domain column and domain distribution section. PDF and Excel exports still use the backend report definition.

Reports uses Research year instead of Academic year in Advanced Filters, the report scope, supporting manuscript table and year breakdown. Options and filtering use the existing `year` API parameter: approval year, falling back to archive then submission year. PDF/Excel reports use the same research year definition.

The admin repository Status badge and filter display approved, archived, repository-verified or repository-eligible records as Archived. This is a display label; workflow decisions and publication eligibility remain unchanged. Submitted / added shows the import date (falling back to creation) for historical imports, creation date for archived-display student records, and submission date (falling back to creation) for other records. Date sorting follows the displayed date.

Admin Add user and Edit user password fields include an eye button to show or hide the password being entered. Passwords start hidden; editing allows a new password and keeps the current password when left blank.

### Student manuscript overview presentation

Student Manuscript Details uses equal-width metadata cells for authors, adviser, program, department and original submission: three columns on desktop, two at tablet widths and one below 480px. Labels sit 5px above wrapping values. Overview sections use subtle dividers and 24px combined spacing; header, tabs, review progress and manuscript actions retain their behavior.

Research information keeps Abstract and Keywords together. This page opts into a five-line CSS abstract preview capped at 900px, with Show More / Show Less and responsive overflow detection. The complete abstract remains in the rendered paragraph; expansion removes the clamp. Outlined keyword chips wrap with compact padding. The shared research component retains its previous presentation on other pages. API calls, stored text and workflow permissions are unchanged.

Student signup loads GET /api/auth/academic-options and requires department/program selection. Changing department clears the selected program. Failed option loading offers Retry; creation is disabled until options load.

Public QR verification at /verify?code=UUID now supports student approvals and historical provenance. Student results display title, authors, Department Head approval status, approval date (Asia/Manila), approved version and identifier. Historical results retain their distinct provenance scope. The page requests the anonymous /api/repository/verify/:code endpoint, shows loading/error results, and never exposes manuscript PDFs. VerificationResult and shared verification types keep source-specific fields separate. Tests: node --test tests/qrVerification.test.cjs; frontend build and targeted ESLint cover the changed files.

Approved/archived student manuscript details show a compact QR Verification row below the Manuscript Information fields only after the existing QR endpoint confirms a nonempty record for the current version. The title/header retains only its status badge. The row has a QR label, subtle ready status and a 34px outlined View QR action with QR icons; the existing viewer modal is preserved. StudentManuscriptQr opens the existing modal, loads GET /api/manuscripts/:id/qr with the session token, and displays the saved SVG as an image, approved version, identifier and Open public verification link. The component shows loading, unavailable/error and Try again states; closing aborts loading and reopening fetches the current record. Older approvals without stored QR codes remain unavailable. No PDF is changed and opening the viewer does not generate another QR. Tests: node --test tests/studentQr.test.cjs.

The public Verify page uses camera QR scanning or a saved QR image rather than a typed identifier form. QrScanner uses jsQR to decode pixels locally; images/video are not uploaded. Valid verification URLs or UUID QR payloads are reduced to identifiers and checked against the repository API; scanned external URLs are never followed. Existing /verify?code=UUID links still verify automatically. Camera scanning requires browser camera permission and HTTPS (or localhost); the image option supports browsers without camera access. Stop, navigation, or hiding the tab releases camera tracks. Invalid payloads, denied access, unreadable/no-code images and uploads over 10 MB show errors. A new scan clears the previous verification result. Scanner tests: node --test tests/qrScanner.test.cjs; generated QR image pixels are decoded in the tests. Physical camera hardware and browser permission dialogs have not been exercised.

Duplicate prevention feedback keeps the existing Submit Manuscript form. Structured server conflicts open DuplicateManuscriptModal with Manuscript Already Submitted (no override) or Possible Duplicate Manuscript (Close / Confirm and submit). Confirming sends acknowledgePossibleDuplicate=true on a new backend-validated request; form values and selected PDF are retained. Only existing authorized members receive View existing manuscript; otherwise the message suggests requesting access from the existing owner or adviser. ManuscriptDuplicateError preserves the structured code/message in the existing XHR service. Draft saving and legitimate revision forms keep their workflows. Tests: node --test tests/duplicateSubmission.test.cjs tests/studentManuscript.test.cjs tests/manuscriptRevision.test.cjs (25 passed); changed files pass targeted ESLint and production build.

### Public EVSU imagery

Workspace sidebars and public branding (including the header and home hero card) use `src/assets/EVSU Research Repository Icon.png`. Home, About, and Verify use maroon-overlaid campus photography; Browse and Advanced Search remain photo-free on #FAF4F1. Shared presentation lives in `components/public/EvsuAssets.tsx` and scoped `pages/public/repository.css`; Login, sign-up, and forgot-password also use the repository logo with circular styling.

The campus WebP derivatives are 1920?1078 (175 KB) and 960?539 (72 KB), selected with `srcSet`. Original JPG assets remain unchanged. Image and SVG attribution is in `CREDITS.md`.

Verify now provides keyboard-accessible camera/upload/code tabs, a 5 MB PNG/JPG/WebP drop zone, camera switching, and separate live results. Enter code is presentation-only with verification disabled, as requested. Existing QR API and protected-file behavior are unchanged.

Verify methods now open one reusable native-dialog modal instead of inline tabs. Dialogs trap focus, restore opener focus, lock scrolling, and stop the camera on dismissal. Manual code submission now reuses the existing verification API after UUID validation. Upload decoding ignores stale results after dismissal or method changes.

Grammar reports load from the backend MySQL cache when reopening a manuscript. The existing grammar button becomes **Recheck Grammar** after completion and sends an intentional refresh request. PDF preview remains independent. Uploads get version-specific analysis; grammar does not change approval decisions.

### Department Head manuscript review

The Department Head Manuscript Details page (`pages/department_head/Manuscript_Detail.tsx`) now matches the adviser review:
- **Analysis & Insights**: the shared `components/workspace/AiInsights.tsx`, which shows the AI abstract summary (`POST /api/head/manuscripts/:id/abstract-summary` via `summarizeHeadAbstract`), suggested keywords, research themes (`utils/researchThemes.ts`) followed by Internal Repository Similarity and the grammar checker, in that order. The adviser page uses the same component with the adviser summary endpoint. Grammar and similarity are keyed by the manuscript's current version, so they reuse that version's cached backend results.
- **Approval**: Approve opens a confirmation modal explaining that the version will be approved, archived in the department repository and given a verification QR code. The modal also has optional remarks, which are sent to the approve endpoint. `applyHeadDecision` now takes `{ revision: false, remarks? }` or `{ revision: true, remarks, dueDate }`. Review actions stay hidden once the decision is saved or the backend no longer allows review.
- **Version history** with each version's status, upload date, change summary and a Being reviewed/Latest version mark.
- **Expandable abstract**: Show more/Show less via the shared `ExpandableAbstract`.

Tests: `node --test tests/headService.test.cjs`.


### PDF preview memory cache

Private PDF services share src/services/privatePdfCache.ts. Bytes remain for ten minutes since their last validation, up to eight entries and 100 MB (least recently accessed entries evicted first), scoped to the signed-in token, endpoint and manuscript version. Each new service request revalidates backend authorization through If-None-Match; a 304 reuses the Blob and object URL without R2 or PDF-body transfer. Updated version/key/checksum metadata causes a full response. Concurrent consumers share a transfer; cancellation aborts it only when its last consumer leaves. The hook still shares preview/download within one mounted page.

Object URLs use leases: navigation releases the iframe's lease while a valid entry can retain its URL; expiration/eviction revokes unused URLs. Logout/session changes clear the cache and revoke private URLs. Active previews remain valid if an entry is evicted for space. PDFs never persist to browser storage. The native browser PDF iframe still initializes on remount; zoom/navigation/scroll rendering is independent of transfer caching. No viewer library or design was replaced. Hard browser refresh discards the cache.

Run node --test tests/privatePdfCache.test.cjs tests/manuscriptPdf.test.cjs for Blob/URL reuse, version/session isolation, authenticated revalidation, abort behavior, expiry and memory eviction. Backend preview diagnostics and live Network verification instructions are in backend/README.md. Grammar analysis/cache behavior is unchanged.

The workspace sidebar and public header display the full transparent main_logo.png asset without circular cropping.

## Admin import PDF assistance

Import Research selects the original PDF in Research information (PDF only, up to 50 MB). Admin-only extraction fills an unedited title and original abstract; manual edits and existing correction metadata are preserved. Review the fields before saving. The shared KeywordSuggestions component uses admin-specific requests, offers individual suggestions or Apply all, and merges keywords without duplicates. Keywords remain editable. Extraction failures allow manual entry; selecting a PDF is optional for a draft. Approval evidence stays in Document and verification and is never analyzed. Analysis does not publish an import; completing the import archives it and publishes permission-confirmed metadata.

Admin PDF extraction runs automatically when a PDF is selected and displays request errors instead of replacing them with a generic message. Cleared title/abstract fields can be filled again; nonempty manual edits remain protected.

## Historical import archiving and public access

Import and archive saves metadata, uploads the required original PDF and optional evidence, then calls POST /api/admin/repository/historical/:id/complete. Only successful completion archives the record and creates its QR. Failed uploads/completion leave a resumable draft. There is no separate admin verification form. Corrections require a reason and revision check, keep the existing QR identifier, and immediately apply publication permission.

Historical imports use the student access policy: metadata and abstracts are public when publication permission is confirmed, while original PDFs require institutional sign-in. The publication-access selector is removed and the backend enforces public_metadata regardless of legacy client choices. Without permission, an archived record is excluded from the public catalog and institutional repository. Web details display original adviser, required original head, archive identity and QR verification link. Original PDFs use existing authenticated institutional endpoints; storage keys and approval evidence are never exposed. The normal student workflow and student PDF restrictions are unchanged.

Checks: frontend build and lint; node --test tests/historicalPublic.test.cjs tests/adminRepository.test.cjs tests/qrVerification.test.cjs tests/keywordSuggestions.test.cjs. Restart the backend to load the updated fixed access policy.

## Admin navigation update

Digital Preservation has been removed from the admin menu, route registration and dashboard link. Its unused frontend page, service and types have been removed. Existing backend preservation services and stored records are unchanged; historical imports still archive automatically through Import Research.

The student Submit Manuscript form no longer shows Research Type. This field was local form state only and was not included in the submission API or saved to the database.

Student Submit Manuscript keeps Adviser, Program and Department in one three-column row above 600px viewport width. These fields stack on smaller screens.

Admin Import Research no longer asks for a separate publication-permission checkbox or approval/permission evidence upload. The admin Import and archive action authorizes metadata publication using the fixed student-style access policy; original PDFs remain restricted to institutional sign-in. Stored evidence on older records is preserved.

In Admin QR Verification Management, View verification opens a dialog showing the existing verification details and stored QR code together, with an SVG download link. Requests load only when opened and show loading/retry states. Previews use authenticated admin requests and support approved student versions and archived historical records. The table has no separate QR-image column.

The admin verification dialog is capped at 500px with compact spacing, left-aligned manuscript details, a small historical/approved status badge, a 170px QR and a Download QR button below it. Raw verification UUIDs stay internal; historical records show only the short collection note. The shared Modal supports an opt-in accessible X close control, used here without a duplicate footer button; other dialogs keep their existing close controls.
## Profile account editing

Student, adviser and department head profiles provide Edit information and Change password dialogs using `PATCH /api/auth/me` and `PATCH /api/auth/me/password`. Users may edit first and last names; students may also view, edit or clear Student ID (`student_number`). Saved account details update the browser session immediately. Password changes use one new-password field with an optional visibility toggle and the existing 8–72 UTF-8 byte validation. Email and account role remain read-only. These features use the existing backend endpoints and Student ID migration.

The shared web workspace sidebar uses the existing EVSU campus photo beneath a dark maroon overlay. This applies to student, adviser, department head and administrator navigation, including the responsive menu.


## Contextual AI grammar validation

The shared grammar panel shows the backend's `validating` stage and reviewed/total findings. After LanguageTool, the backend reviews each finding in its full paragraph and filters high-confidence false positives. The completed report message explains the review result or that original findings were retained because AI validation was unavailable. Existing ignore/restore controls apply to remaining findings. AI credentials stay on the backend; rerun Check/Recheck after backend configuration changes.

Public QR verification displays saved department, program, adviser and research year when available. Missing metadata fields are hidden instead of showing repeated placeholder messages.


## Adviser account approval

Adviser registration calls the shared `POST /api/auth/register` endpoint with `role: adviser` and a department (no program). The existing success screen explains email verification followed by Department Head approval. Sign-in displays the backend's pending/rejected messages, including any rejection reason. Heads load verified pending requests from `GET /api/head/adviser-requests`, approve or reject with an optional reason, and remove advisers with `DELETE /api/head/advisers/:id`. Actions disable while busy, show server errors (including removal conflicts), and refresh requests/workload. Request notifications open `/head/advisers`. Admin user management shows pending/rejected status separately from Active/Inactive. Run the backend adviser account migration before using the feature; the existing layout and student registration flow are retained.


## Session-aware online presence

Web uses the existing login JWT to heartbeat every minute, with an immediate check-in after login/restoration and when the page becomes visible. Each login has its own server-side presence session; logout revokes this browser's token while other web/mobile logins remain online. Browser tabs sharing the saved token synchronize login/logout using storage events. Closing a tab does not send a global offline event. Missing heartbeats time out after two minutes, and JWT expiry ends presence even without logout. Pending requests are cancelled during cleanup; late errors from old tokens cannot clear a newer login. Account activation (is_active) retains its administrative meaning. The existing adviser status indicator now includes mobile heartbeats through the shared backend query. Run the backend presence migration before deployment. Tests: `node --test tests/presence.test.cjs`.

### Optional email verification

The Department Head's Pending adviser accounts dialog uses the header Close button; the duplicate footer Close button has been removed.

Registration verification links are sent for every newly self-registered or admin-created account. Every sign-in and protected API request requires email verification, regardless of account role or activation status. Users can request a fresh link from the sign-in flow. Editing an existing account preserves its current verification status.

Web and mobile each use `src/config/auth.ts` with `SEND_SIGN_IN_VERIFICATION=true` to email a six-digit sign-in code after password validation. Restart/rebuild the app after changing this setting. Password recovery still requires its reset link/code. Adviser account approval remains required.

### Automatic logout switch

Web and mobile each configure `AUTO_LOGOUT_ENABLED` in `src/config/auth.ts` (currently `false`). `true` creates sessions expiring after one hour; `false` creates persistent sessions without time-based expiry. Restart/rebuild the apps and restart the updated backend, then sign out and sign in again: existing tokens keep their original expiry. Both password and sign-in-code login send `auto_logout` to the backend. Omitting it preserves the one-hour default. Manual logout revokes the stored session, and revoked/inactive/unapproved sessions remain blocked with either setting. Presence stores persistent sessions using a year-9999 expiration sentinel; JWT signature and stored session checks remain required.

## Administrator mobile layouts

Admin tables share `AdminTable`: cells wrap compound values together, and screens up to 767px show labelled record cards with wrapping actions. Filters use two columns on small tablets and one column up to 420px. Admin buttons provide 44px touch targets on mobile. Admin dialogs keep headers and footer actions visible while their contents scroll within the viewport; forms use one column. These rules live in `components/admin/admin-pages.css` and retain the existing desktop tables, EVSU theme, routes, and API behavior.

Repository access labels use Institutional for signed-in PDF access. The Department Head repository still lists only that head's department, while eligible metadata and abstracts are publicly discoverable. Student and adviser repository descriptions distinguish public metadata from institutional PDFs.

The web Department Head Advisers page uses a responsive table with photo/initials, name, online status, pending reviews, revision requests and Remove. Clicking a row or adviser name opens the same details dialog.

On small screens, the web login uses a compact 48px brand header, 26px logo and smaller sign-in heading. An accessible back arrow on the opposite side of the brand header returns directly to the public homepage.

Public Browse Research and Advanced Search fields sit directly on the page without an enclosing card border, background, or padding. Their responsive field grids and search behavior are preserved.

Student Submit Manuscript displays Research year as the current single calendar year instead of a fixed academic-year range. This display remains read-only.

Student Submit Manuscript reuses the shared StudentPage header, EVSU controls and compact divided form panel. Page-scoped styles align upload, author and academic fields, keyword controls and responsive actions with the Student interface; submission APIs and validation remain unchanged.

All signed-in web roles share DashboardLayout and RoleSidebar. Role navigation configuration supplies optional Workspace, Insights and Account group labels without changing destinations. The shared shell uses a subtle campus backdrop, cream active navigation, an independently scrolling menu with a separate sign-out footer, and a route-aware header with a profile link. Desktop navigation stays visible; tablet navigation retains its menu toggle and supports Escape to close. Shared refinements live in layouts/dashboard-layout.css and do not affect the Expo application.

The shared sidebar uses spacing variables for its outer gutter, navigation text inset, section-label inset and item gap. Navigation links and Sign out share the same sizing, border and padding rules, including active states, while branding and group labels use their own alignment rail.

The shared web header is 68px across roles and uses the same horizontal gutter as page content. Existing Breadcrumbs provides compact route context, clickable parents and descriptive detail labels; repeated shared breadcrumbs in page content are visually suppressed within the dashboard shell. Profile identity truncates within its available width with full values available on hover; narrow screens use the existing avatar profile link.

Student content refinements are scoped through StudentLayout's student-interface class and components/student/student-refinements.css. Dashboard actions prioritize revisions and earlier recorded deadlines without changing API data; deadlines appear beside each action. Manuscript cards expose draft/revision guidance, and revision notices remain available across detail tabs. Student-only styles refine mobile filters, repository title truncation, profile information groups, submission feedback, and unread notifications without altering other roles or the mobile application.

Adviser, Department Head and Administrator content share components/workspace/staff-refinements.css through staff-interface layout classes. The styles align dashboard summaries, tables, mobile filters, review forms, repository cards, profiles and unread notifications with Student presentation. Pending reviews and administrative issues use data-driven attention styling; Admin dashboard alerts link to the existing QR verification route. Adviser review tables opt into DataTable's mobileLabels prop for labelled mobile rows. Existing role navigation, APIs and permission checks are preserved.

Adviser join codes contain six uppercase letters and digits (for example, `A1B2C3`). Existing longer codes remain accepted; advisers can regenerate to get the shorter format.

Students who enter a valid active adviser join code are assigned immediately, without adviser approval. Same-department and active-account checks still apply. Existing pending requests can be completed by entering a valid code again; legacy request review remains available.

Adviser join-request approval controls have been removed. Advisers manage their join code and view students who join immediately.

Faculty registration: `/register` links to `/register/faculty` (Adviser or Department Head choice). `/register/adviser` and `/register/head` share the registration form and submit the respective `adviser` or `department_head` role. Both require email verification. Advisers also require Department Head approval; Department Heads can sign in as soon as their email is verified.

Admin user management uses compact icon buttons for Edit, Activate/Deactivate, and Delete, with hover titles and accessible labels. Delete uses the shared danger button and confirmation dialog. Successful deletion refreshes the accounts list and totals. Self-deletion and accounts with linked records are rejected by the API; deactivate linked accounts instead.

Repository Management uses clickable record-derived summary filters, a five-column responsive manuscript list, primary department/status/year filters, secondary QR filtering, and local pagination (default 7; options 5, 7, 10, 25, 50). Approved records display as Published only when the API reports repository eligibility. The existing list API returns the full collection; server pagination is not available.

User Management, QR Verification, and Activity Logs share AdminSummaryFilters and AdminListPagination. Summary totals come from API records; selected cards filter the list. All three default to 7 rows with 5/7/10/25/50 options, record ranges, and numbered navigation. Search, filters, sort, and page-size changes reset to page 1. User Management combines department/program and creation/last-seen information while retaining account actions. QR Verification combines manuscript metadata and QR identifiers, with department and record-type filters. Activity Logs combines user/role, retains read-only detail viewing, and moves the date range into More Filters. Pagination remains local because the existing endpoints return complete collections. Regression coverage is in tests/adminListPages.test.cjs.

The administrator manuscript-details dialog stays within the viewport on desktop and mobile, with a fixed header/action area and a scrollable body. It groups title/status/authors and academic details, preserves the complete abstract, displays keyword chips and historical downloads, and uses expandable provenance, version history, and approval history sections. Historical source information and prior approval evidence remain accessible. Regression coverage is in tests/repositoryRecordModal.test.cjs.

Other administrator dialogs share admin-modal-layout.css for viewport limits, fixed headers/footers, internal scrolling and compact spacing. Add/Edit User groups personal information, account access and academic unit. Import/correction keeps its three-step flow with a structured final review and expandable abstract. Log details groups event identity, actor/timestamp metadata and full event details. QR verification places record metadata beside the downloadable QR on desktop and stacks it on mobile. Confirmation dialogs retain Cancel and confirm actions with a single header close icon; the legacy manuscript dialog also uses expandable history.

All four admin record lists now use the same compact pagination footer with one rows-per-page dropdown. Action-column headers and buttons share centered alignment; user icon actions retain a fixed compact size.

Activity Logs retains the rows-per-page dropdown and record range, with Previous/numbered/Next navigation hidden as requested. Other admin lists keep their navigation buttons.

Primary administrator actions use leading Lucide icons: Users for Manage Users, UserPlus for Add User, and FileUp for Import Existing Manuscript. Icons are hidden from assistive technology while visible text names the action.

Department-head web pages reuse the administrator spacing, table controls, centered actions and compact dialog styling. Manuscripts and departmental repository records use a five-column list (Research Title with authors/year, Academic Unit, Status, Submitted/Date Added, Actions). Head list requests keep server-side filtering/pagination, default to 7 rows, and offer 5/7/10/25/50; filter or size changes reset page 1. Approved records retain their approval status. Advisers use a searchable, sortable compact table with presence filtering and preserved detail/removal dialogs. Dashboard, Analytics, Notifications, Enrollment and Profile share the head/admin presentation shell; review permissions and enrollment actions remain intact.

Reports was removed from the department-head navigation menu. Its existing route, exports and API remain available. Regression coverage for the shared UI and navigation is in tests/headAdminPresentation.test.cjs.

Head Enrollment Management now uses admin search/select controls, responsive labelled tables and the shared pagination footer (its existing API supports 5, 10 and 20 rows). Research Repository includes primary program/status/research-year filters and an academic-year More Filters disclosure. Analytics uses the same filter controls and responsive admin workload table while retaining charts, domain editing and server-derived metrics.

Head table actions use compact icon buttons with accessible names and native hover titles, centered beneath the Actions header on desktop and grouped centrally on mobile.

Analytics constrains chart and workload content to its cards; expanded date filters stay in the filter card's normal flow to avoid page-level horizontal overflow.

Dashboard scrolling regression: after building, run `node --test tests/dashboardScroll.browser.cjs` with Chrome available (or CHROME_PATH set). It checks desktop, tablet and phone widths for a single content scrollbar and reachable table rows. The shared content panel contains absolutely positioned accessible table captions.

Head Dashboard attention items show authors, adviser, submission date and a concise workflow badge alongside the manuscript title, using existing API metadata and preserving the details link.

Head manuscript review details use Overview, Similarity Check and Grammar Check tabs. Analysis tools load on first opening their tab and retain mounted results while switching. Tabs reset for a different manuscript/version and support arrow keys, Home and End. The review actions, manuscript information, review history and version history stay visible alongside every tab. Existing finalized-manuscript restrictions and approval actions remain intact.

Department Analytics includes a header Export Data action and a section-selection modal. It downloads a UTF-8 CSV of selected overview, yearly/program/domain/status totals, adviser workload and repository usage from the currently loaded authenticated response. Exports include department/filter scope and generation time, preserve unavailable metrics as blanks, and escape spreadsheet formulas in text. No additional API or database changes are required.

Adviser pages reuse the head/admin presentation components. Manuscript Reviews and My Advisees use responsive tables with search, program filters, compact row-size controls and 7-row default pagination. Review History retains complete read-only decision timelines and uses the shared pagination footer. The adviser repository retains its authenticated institution-wide API and uses server-side filters/pagination with a compact five-column table. Dashboard summaries use the same card treatment without clickable filters. Adviser manuscript details use Overview, Similarity Check and Grammar Check tabs with persistent review actions, metadata and history; adviser approval still forwards to the head. Notifications, profile and join-code dialogs follow the shared responsive shell and compact modal styles. No adviser Analytics route or head permissions are introduced.

Adviser presentation checks: `node --test tests/adviserPresentation.test.cjs tests/adviserDashboard.test.cjs tests/adviserAdvisees.test.cjs tests/adviserHistory.test.cjs tests/notifications.test.cjs` covers filtering/pagination, server repository queries, persistent detail sections and approval forwarding. The browser scroll regression also exercises the adviser shell.

The adviser Join Code modal shows the current code, Copy Code and Revoke Code, with Generate Code available only when no code exists. Expiration controls and regeneration are omitted; existing backend code validity rules remain unchanged.

Adviser and head decision cards share the same first-position styling in manuscript details, keeping Approve/Request revisions above manuscript information at desktop and mobile widths.

Student pages now share the head/adviser management presentation through StudentLayout: compact dashboard cards, responsive manuscript/repository tables, labeled search/status/sort controls, centered icon actions, and the shared pagination footer (7 rows by default; 5, 7, 10, 25, 50 selectable). List filtering, sorting and pagination continue to use authenticated server requests. Student notification page sizes use the existing notification endpoint; existing adviser defaults are preserved.

Student manuscript details retain Overview, Grammar Check and Revisions deep links. Manuscript information, progress, abstract/keywords, review history and version history stay visible outside hidden tab panels. Only authorized draft editing and eligible resubmission actions appear; student pages never expose faculty approval actions. Profile groups and submission/adviser/duplicate dialogs use compact, viewport-bounded layouts. Revision Requests and Versions routes now reuse actual manuscript records instead of sample revision entries or a placeholder.

Student management interaction checks: `node --test tests/studentManagement.test.cjs tests/studentPresentation.test.cjs`. The older manuscript-detail/research/notification suites contain baseline failures predating this presentation update; do not treat a focused pass as a full-suite pass.

Repository detail pages for students, advisers and department heads share RepositoryRecordContent and RepositoryPdfPreview: title/author/year/program/adviser metadata, an automatically loaded embedded PDF with Download PDF, and abstract/keywords plus APA citation beside the document. On narrow screens the document and information stack. Missing-file, loading, permission-error and retry states are supported. The existing private PDF cache owns cancellation and object-URL cleanup. Head repository previews use the authenticated head endpoint and exact version ID; student/adviser routes retain their existing institutional endpoint. Head-only review/version history remains available in a disclosure below the citation.

Repository preview checks: `node --test tests/repositoryPreview.test.cjs tests/headService.test.cjs`.

Student manuscript details now reuse the automatic embedded private PDF preview in Overview, displaying the filename and Download PDF like the adviser view. The loader remains the authenticated student manuscript endpoint and keeps existing version/cache handling; repository filename display remains hidden.

Student profiles display identity fields as read-only and omit Edit information. Profile-photo editing and password/security controls remain available; faculty account editing is unchanged. Check with `node --test tests/studentProfilePermissions.test.cjs`.

## Administrator Analytics & Reports

`/admin/analytics-reports` is one Administrator-only page and sidebar entry. It combines institution-wide statistics, department/program output, status distribution, monthly/yearly submission trends, department approval comparisons and report generation. No mobile interface or existing mobile endpoint is changed.

The page uses `adminAnalyticsService`, shared types in `types/adminAnalytics.ts`, and the `AnalyticsFilters`, `AnalyticsChart`, `DepartmentPerformanceTable` and `AdminReportModal` components. The existing administrator page, summary, section, modal and pagination components provide consistent styling. Filters update one abortable aggregate API request; stale requests are cancelled. Department search, numeric/string sorting, pagination and configurable page sizes operate on the aggregate department rows. Chart hover, focus and touch expose exact values; department chart selection opens program details. Loading skeletons, zero-output departments, error/retry states and responsive desktop/tablet layouts are supported.

Filters: department, program, recorded academic year, enrollment semester, manuscript status and inclusive submission date range. Program choices depend on department, and semesters depend on academic year. Reset clears the analytical filters. Account dates refer to account creation; academic periods restrict students by recorded enrollment. Staff counts remain departmental because the schema has no staff-to-program relationship. Status restricts manuscript metrics only. The page's Data definitions and scope disclosure explains these rules and missing metadata.

Generate Report opens an in-page dialog initialized from the current filters. Six report types offer PDF or CSV: institution, department, program, student/adviser statistics, status and academic period. The server generates a private, administrator-owned snapshot. PDF preview, accessible tables, print and download use that same snapshot, with an EVSU header, generation timestamp, selected filters, summary and detailed tables. Changing report filters invalidates the preview. Snapshots expire after 10 minutes; regenerate after expiry. No report files are persisted or publicly exposed.

Checks:

```sh
npm run build
npm run lint
node --test tests/adminAnalytics.test.cjs tests/adminListPages.test.cjs tests/headAdminPresentation.test.cjs
```

For browser interaction and responsive QA, build first, set `PLAYWRIGHT_MODULE` to an installed `@playwright/test` package (or have it on the Node module path), and run `node --test tests/adminAnalytics.browser.cjs`. It uses an isolated API fixture, installed Chrome, and viewports of 1440, 1024 and 768 pixels; screenshots and report exports go to ignored `client/coverage/admin-analytics-qa/`. Backend MySQL tests verify the query results separately. No new production dependencies, environment variables or frontend migrations are required; deploy the client build together with the backend API changes.

The Administrator Analytics & Reports layout follows the other administrator pages: four primary manuscript summary cards, a compact institutional totals row, common filters with semester/date controls under More Filters, research activity charts, a searchable department performance section, and a grouped comparison row. All nine metrics, chart interactions, department details and report actions remain available. The report dialog continues to display its full filter grid.
