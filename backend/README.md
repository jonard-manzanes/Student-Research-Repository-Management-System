# Research Repository Backend

## Enrollment verification and rollout

Department Heads manage official fourth-year lists through `/head/enrollment` in the web client. Registration remains open; email verification is still mandatory. Enrollment matches normalized verified email plus department and first/last names; accents, punctuation, case and whitespace are ignored. When both middle names/initials are present, their initials must agree. Significant name or department differences remain pending and are flagged for review. Correct official names in Enrollment Management; account department/program corrections use the existing administrator workflow. Program selection must still belong to the registered department.

Run from `backend/`:

```powershell
npm.cmd run migrate:enrollment
npm.cmd start
```

`scripts/migrateEnrollment.js` also runs automatically before server startup. It is additive and repeatable: it adds `departments.enrollment_enforced` (default **0**), creates `enrollment_batches`, `enrollment_records`, and `enrollment_student_state`, and adds email delivery/claim timestamps to the existing `notifications` table. Batches reference their department and uploader; records reference their batch. A unique `(batch_id,email)` key rejects duplicate imports into a batch, an email index supports authentication matching, and department indexes scope management. The existing unique user-email constraint continues preventing duplicate accounts. No accounts, manuscripts, authorship, memberships, assignments or research histories are removed or rewritten.

Prepare each department independently: import lists, review pending/mismatched students and confirm dates, then use **Review and enable enrollment checks**. The screen reports pending and restricted counts and explains the impact before its explicit enable action. A batch is required first. Enabling is one-way in the web interface and audited; no department is automatically enabled by migration, import or the background worker. Existing students retain their previous authentication behavior until their department is enabled. Students without a department are restricted once any department enables checks; assign their department/program before rollout. An emergency rollback can be performed by an authorized database operator setting only the affected department's `enrollment_enforced` back to `0`; enrollment history remains intact. Do not enable unprepared departments.

Enrollment states are calculated from current database records rather than cached account flags. Once enabled, password login, sign-in-code issuance/completion, and every authenticated backend request require an applicable, effective, unrevoked enrollment. Login returns 403 with `ENROLLMENT_PENDING`, `ENROLLMENT_UPCOMING`, `ENROLLMENT_EXPIRED`, or `ENROLLMENT_REVOKED` and never issues a token on failure. Protected requests return 401 with the same code/message and revoke the stored session, allowing the web client to clear authentication and redirect to login with the restriction message. The existing heartbeat also catches idle/background sessions on their next heartbeat or browser resume. Nonstudent roles retain their existing permissions. All other email, activation and approval checks still apply; uploading enrollment never activates a deactivated account. Account creation by administrators follows the same gates.

Dates are `DATE` values interpreted as UTC calendar days. Start and expiration are inclusive. Expiration is enforced on each request without relying on a worker. Fixed periods are 3, 4, 5, 6, 8 or 12 calendar months, clamped to the destination month's last day; custom ranges are supported. Individual nullable dates override batch dates, allowing exceptions. Changing batch dates preserves these exceptions. At least one matching, effective, unrevoked record grants access across overlapping batches; a student-level restriction overrides every batch. Old batches remain available for history.

Imports accept one `.xlsx` or `.csv` file up to 2 MB and 5,000 students. The template has exactly `First Name`, `Middle Name`, `Last Name`, `Institutional Email Address`; only middle name is optional. The authenticated head's department is always used. Student ID, program, department and year level are not spreadsheet fields. Preview reports row errors and duplicates; confirmation revalidates every record and commits the complete batch transactionally, or imports nothing. Automatically created Excel email links are accepted in the email column only when the `mailto:` target matches the visible address (case and surrounding whitespace are ignored); links are never followed. Formulas, other links, rich text, unexpected columns, invalid headers and excessive expanded workbook content are rejected. Institutional email uses the existing `REQUIRE_EVSU_EMAIL` policy. Preview files remain in memory; they are not publicly stored. Import JSON is limited to 4 MB. Management responses use `Cache-Control: no-store`.

Every endpoint below requires a verified, active, authorized Department Head Bearer token with an assigned department. Resource IDs must be positive integers and must belong to that department. Missing/invalid tokens return 401; wrong roles/unassigned heads 403; inaccessible records 404; invalid inputs 400; duplicate batch/email 409; unexpected database failures 500. Success is `{ "success": true, "data": ... }`; failure is `{ "success": false, "message": "..." }`. Management mutations are recorded in `activity_logs` in the same transaction.

| Method | Endpoint | Parameters / body | Success data |
|---|---|---|---|
| GET | `/api/head/enrollment` | Optional `search`, `status` (`pending`, `verified`, `upcoming`, `expired`, `revoked`), `registration` (`Registered`, `Not Registered`), `academic_year`, `semester`, `batch_id`, `page`, `pageSize` (5, 10, 20) | `enforced`, five `summary` counts, `items`, `batches`, `pagination` |
| GET | `/api/head/enrollment/template` | None | XLSX download with four columns |
| POST | `/api/head/enrollment/preview` | Multipart `file` | `records`, `errors` containing row/message, `total`; row validation errors are returned in the preview data |
| POST | `/api/head/enrollment/batches` | JSON `name` (1–150 chars), `academic_year` (1–20), `semester` (1–30), `start_date`, `months` (3/4/5/6/8/12 or `custom`), `expiration_date` when custom, `records` | `id`, `imported` count |
| PATCH | `/api/head/enrollment/batches/:id` | JSON `start_date`, `expiration_date` or supported `months` | `id`, `start`, `end` |
| POST | `/api/head/enrollment/records` | JSON `batch_id`, `first_name`, optional `middle_name`, `last_name`, `email` | `batchId`, `added` |
| PATCH | `/api/head/enrollment/records/:id` | Any name/email fields, boolean `revoked`, optional `start_date`/`expiration_date` (null restores inheritance) | `id`, `revoked` |
| PATCH | `/api/head/enrollment/students/:id/restriction` | JSON boolean `restricted`; student must belong to this department | `id`, `restricted` |
| POST | `/api/head/enrollment/enforcement` | JSON `{ "enabled": true }`; requires a prepared batch | `enabled` |

For example, confirmation posts `{ "name": "Fourth-year eligibility", "academic_year": "2026-2027", "semester": "Second semester", "start_date": "2026-12-08", "months": 6, "records": [{ "first_name": "Juan", "middle_name": "", "last_name": "Cruz", "email": "juan@evsu.edu.ph" }] }` to `/api/head/enrollment/batches`. It returns `{ "success": true, "data": { "id": 1, "imported": 1 } }` (the ID depends on the database). Account activation is not part of this response.

After email verification, a student without verified enrollment receives: “Your account has been successfully registered and your email has been verified. However, your enrollment has not yet been verified. Please contact your department head to confirm your eligibility.” The account is preserved. Importing or correcting enrollment automatically changes eligibility without re-registration or another email verification.

`enrollmentNotificationService` reconciles verified student accounts after management changes/email verification and at startup/hourly. It reuses in-app `notifications` and the existing email provider for verification, renewal/restoration, revocation, expiration and the seven-day expiration warning. A locked per-student status/date key prevents duplicate notices for unchanged states. Request handlers queue notifications without waiting for mail providers. The delivery worker drains up to 100 queued emails at startup and every minute; email claims prevent concurrent delivery and failed sends remain queued for retry. Delivery is at-least-once if a process fails after provider acceptance but before saving its delivery timestamp. Configure the existing email provider for real delivery; development mode follows the existing terminal-log behavior. Notification timing does not control access enforcement.

Enrollment tests use a uniquely named disposable MySQL schema copied from the configured database, never its records. They require the same schema/create-database privileges as existing integration tests. Run `node --test tests/enrollment.test.js tests/emailVerification.test.js tests/loginCode.test.js`. Coverage includes unlisted registration/verification, later matching, pre-enrollment registration, impersonation/duplicate email, mismatches, upcoming/expired access, stored-session revocation, extensions, multiple batches, record/student restrictions, department isolation, inactive and administrator-created accounts, real shared-manuscript access, reminders, email retries, audit logs, preview validation and API authorization. Full-suite baseline failures are tracked separately from enrollment checks; see the implementation report in the final response for actual counts.

Verification on December 8, 2026: the 29 enrollment integration tests plus 22 existing email-verification/sign-in-code tests passed (51/51). The complete backend suite, run as `node --test --test-timeout=60000 tests/*.test.js`, finished with 336 passing and 57 failing out of 393; every remaining failure name also occurred in the unchanged source baseline. The web suite finished with 238 passing and 34 failing out of 272; all 34 failure names match its unchanged baseline. The nine new enrollment web tests and five existing presence/session tests passed (14/14). ESLint and the TypeScript/Vite production build passed; Vite retains its large-bundle advisory. These results do not represent a fully passing repository-wide suite or manual browser visual testing.

Changed backend files: `scripts/migrateEnrollment.js`; `src/controllers/enrollmentController.js`; `src/routes/enrollmentRoutes.js`; `src/services/enrollmentEligibilityService.js`, `enrollmentImportService.js`, `enrollmentManagementService.js`, `enrollmentNotificationService.js`; authentication integration in `src/controllers/authController.js`, `src/middleware/authMiddleware.js`, `src/services/emailVerificationService.js`; startup and CLI registration in `src/server.js`, `package.json`; `tests/enrollment.test.js` and the new dependency stubs in `tests/emailVerification.test.js`, `tests/loginCode.test.js`; and this README. The web changes are described in `client/README.md`. No mobile source changes are part of this implementation.

## Verification email domain

Email verification and password-reset links use `PUBLIC_APP_ORIGIN` from the backend environment. For this deployment set `PUBLIC_APP_ORIGIN=https://j-techautomation.online` and restart the backend process (also update any service-level environment override). The public domain must serve the web frontend and support direct navigation to `/verify-email` and `/reset-password` through its SPA fallback. The API domain `api.j-techautomation.online` is separate. Request a new verification email after restarting; previously sent links retain their original hostname. Local development can use `http://localhost:5173`.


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


## Edit account information

Students may also supply `student_number` (up to 50 letters, numbers, spaces or hyphens; blank clears it). It is returned in the safe user response and displayed as Student ID. Other roles cannot edit it. This is separate from the internal `users.id`. The additive, idempotent `scripts/migrateStudentNumber.js` migration runs before the server starts; restart the backend to initialize existing installations.

The additive, idempotent `scripts/migrateMiddleInitial.js` migration adds nullable `users.middle_initial` and runs automatically before the server starts.

`PATCH /api/auth/me` accepts authenticated JSON `{ "first_name": "First", "last_name": "Last" }` and returns the updated safe user in `data`. Both trimmed names are required and limited to 100 characters each. All roles may edit their own active account; email, role and supplied account IDs are ignored. Responses: 200 success, 400 invalid names, 401 unauthenticated, 403 unavailable/inactive account, 500 database failure. Student ID storage is initialized by the migration described above.

## Signed-in password changes

`PATCH /api/auth/me/password` requires a Bearer token and JSON `{ "password": "new password" }`. All signed-in roles may update their own active account. The password must contain 8â€“72 UTF-8 bytes, an uppercase letter, a lowercase letter, a number, and a special character; it is stored as a bcrypt hash with 12 salt rounds. The same strength policy applies to registration and password resets. Account IDs in the body are ignored. Returns 200 on success, 400 for invalid passwords, 401 for missing/invalid authentication, 403 for unavailable/inactive accounts, and 500 for persistence failures. No schema changes are required. Existing sessions remain valid.

## Grammar repeated terms and manuscript ignore preferences

Grammar reports group repeated **spelling** findings by NFC-normalized term and exact LanguageTool rule ID. Case is preserved (`MediRemind` and `MEDIREMIND` remain distinct). Frequency alone never suppresses findings. Final AI validation can remove high-confidence contextual false positives before grouping; remaining findings can be explicitly ignored. Group data contains total, visible and ignored occurrence counts and finding IDs. Grammar/punctuation rules are not grouped as spelling terms.

The additive, idempotent `scripts/migrateGrammarIgnores.js` creates `grammar_ignore_preferences`, with manuscript/version foreign keys, binary term/rule collation and creator/time metadata. Server startup runs this migration before listening; it can also be run from `backend/` using `node scripts/migrateGrammarIgnores.js`. Existing analyses, manuscripts, versions and PDF files are preserved. Preferences are durable in MySQL even though grammar analysis results remain a bounded in-memory cache.

| Method | Endpoint | Request | Access |
|---|---|---|---|
| POST | `/api/grammar/manuscripts/:id/ignores` | JSON `{ "findingId": "selected finding ID", "scope": "occurrence" or "term", "versionId": 123, "contentHash": "64-character lowercase SHA-256" }` | Active authorized student owner/member, assigned adviser in review/revision status, or assigned department head |
| DELETE | `/api/grammar/manuscripts/:id/ignores/:preferenceId` | No body; preference ID is a 64-character lowercase hex identifier | Same manuscript access check |

Both endpoints recheck current manuscript access, never accept arbitrary terms/rules from the client, and return HTTP 200 `{ "success": true, "data": <updated grammar report> }`. Invalid selection/scope/identifier gives 400, missing authentication 401, wrong role 403, inaccessible manuscript/finding 404, stale version/hash or expired/noncompleted report 409, unexpected persistence failures 500. Deletion is idempotent and scoped to the authorized manuscript; it cannot delete another manuscript's preference. Ignore-all is rejected for nonspelling or multiword findings. Source findings come from the raw cached report, so ignoring cannot mutate or erase analysis evidence.

Term preferences apply to the same manuscript across current/future versions, only when the exact-case normalized term **and spelling rule** match. Individual ignores additionally require the exact saved version ID, PDF hash, finding ID and rule; they do not move to a different PDF. Saved preferences are reapplied on every completed report read and after reruns, independent of the analysis cache. Updated reports expose visible `findings`, `ignoredFindings` (with applied preference IDs), recalculated visible `counts`, `rawCounts`, `termGroups`, and applicable `ignorePreferences`. Restoring a term preference makes its occurrences visible again unless a separate occurrence preference still applies. Choices are shared by authorized manuscript participants and attributed to the initiating user.

Files: migration script; `src/models/grammarIgnoreModel.js`; `src/services/grammarIgnoreService.js`; updates to grammar controller/routes and server startup; `tests/grammarIgnores.test.js` plus grammar integration mock updates. `node --test tests/grammarIgnores.test.js tests/grammarIntegration.test.js` verifies grouping without automatic acceptance, exact-case/rule isolation, Unicode normalization, version/hash isolation, restore/counts, stale/forged requests, authorization and parameterized/idempotent persistence. Database and HTTP boundaries are mocked in these tests.

## Phase 3: Layout-aware PDF grammar checking

Progress reports include the actual stage (`queued`, `downloading`, `opening_pdf`, `extracting`, `preparing`, `checking`, `validating`, then `completed`/`failed`). PDF loading has a 30-second overall timeout covering both the storage request and its body stream; expiry aborts the request/destroys the stream and produces a retryable failure, so an unresponsive download cannot indefinitely occupy the grammar queue at zero extracted pages.

Phase 3 files: `src/controllers/grammarController.js`, `src/models/grammarModel.js`, `src/routes/grammarRoutes.js`, `src/services/grammarService.js`, `src/services/languageToolService.js`, `src/services/grammarPreprocessingService.js`, `src/services/grammarFindingService.js`, and shared `src/services/pdfDocumentService.js`; registrations/configuration in `src/server.js` and `.env.example`; Phase 1 reader reuse in `src/services/pdfMetadataService.js`; tests in `tests/grammarIntegration.test.js`, `tests/grammarPreprocessing.test.js`, `tests/grammarFindings.test.js`.

Set backend `LANGUAGETOOL_URL=http://localhost:8081` for the existing local LanguageTool 6.6 HTTP server. The application does not install or start LanguageTool. Deployment must set this variable to a private server URL reachable **from the Node backend**; `localhost` refers to the backend host/container, not the student's browser. LanguageTool works without AI credentials; the final AI validation stage uses `OPENAI_API_KEY` and `OPENAI_MODEL`. No Python or new package is required. The additive grammar cache migration runs during backend startup. Restart the backend after changing configuration.

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/grammar/manuscripts/:id` | Read the current saved PDF version's cached job/results; does not start analysis | Authenticated active student owner/member, assigned adviser for adviser-review/revision status, or assigned department head |
| POST | `/api/grammar/manuscripts/:id` | Queue/reuse a grammar check for the current saved PDF version | Same access; independent five-request/ten-minute user limit |

`id` must be a positive safe integer. POST accepts `?recheck=true` to rerun a cached report; there is no request body. Clients cannot supply an arbitrary PDF URL, text, version or LanguageTool host. Every request rechecks account and manuscript access before exposing cached results. The existing private R2 storage service streams the authorized version's PDF, bounded to 50 MB. HTTP 202 indicates `queued`/`processing`; HTTP 200 indicates `idle`, `completed` or `failed`, wrapped in `{ "success": true, "data": ... }`. Missing file/access gives 404, invalid identifier 400, invalid authentication 401, wrong role 403, full queue/rate limit 429, unexpected database failure 500. Error responses use `{ "success": false, "message": "..." }`. A processing failure is a retryable `failed` job with a safe explanation and no partial findings; it never affects approval/submission.

Report data includes `manuscriptId`, `versionId`, `version`, PDF `contentHash`, `status`, extraction/batch progress, `pagesChecked`, `totalPages`, `counts` (total/spelling/grammar/punctuation/style), `findings`, `skipped` regions, `languageToolVersion`, and completion time. Each finding carries original checked text, source-token text, context, replacements/nullable correction, explanation, rule/category/severity, actual PDF page(s), paragraph offset/length and source spans with item bounding boxes, original per-page text offsets and font information. Coordinates use PDF user space (bottom-left origin); they identify original text-item regions, not invented glyph positions. Insertion findings use their mapped adjacent source item. A match crossing paragraph boundaries or without a trustworthy source span is discarded. Missing replacements retain the rule explanation. PDF bytes are never sent to LanguageTool or changed. Processing bytes may be stored in the private backend PDF cache.

### Extraction and layout pipeline

`pdfDocumentService` is shared with Phase 1 metadata extraction. It reuses raw per-page PDF.js text/styles/font weights and drawing/image bounds by PDF SHA-256 (ten-minute expiry; approximately 32 MB serialized-data budget). Phase 1 selection/detection rules and outputs remain unchanged. Operator lists are reduced to geometry; image pixel data is not retained. Grammar checks analyze all pages, yield between pages, and preserve source spans through whitespace reconstruction. Unusually complex pages (>6,000 text items or >100,000 source characters) are skipped conservatively rather than producing unreliable findings.

`grammarPreprocessingService` detects baseline groups, repeated aligned fragmented columns and small grid bounds for tables; separates prose columns; identifies repeated margin headers/footers, page numbers, TOC rows, references, bibliography signatures, code, equations and isolated symbols. Short selectable labels overlapping reliable image/drawing regions are excluded; simple proximity does not exclude adjacent prose. Complete captions, including supported multiline captions, remain eligible; short figure/table labels are skipped. Classification reasons/confidence are returned for inspection. Reliable classifications typically score 0.9â€“0.99; uncertain figures/incomplete/complex fragments are skipped with lower confidence and cannot contribute speculative findings. This is heuristic layout analysis, not OCR or a guarantee of semantic segmentation for every PDF.

Paragraphs are joined using normal baseline spacing, indentation and local exclusion boundaries. Boundaries in a table/figure do not split neighboring prose in another horizontal lane. Cross-page continuations keep each source span's original page. Line-end soft hyphens are repaired; visible hyphens are removed only when the intact word also appears in the document. Uncertain visible hyphen joins retain the hyphen and suppress only intersecting spelling findings. Inline URLs/emails are masked with equal-length whitespace before checking, preserving offsets. Whitespace-only replacements, duplicate matches and bracket findings at uncertain extraction boundaries are filtered; ordinary spelling/grammar corrections remain eligible. Fonts never enter LanguageTool's text request.

### Batching, cache and limits

`grammarService` retains the existing serial queue (four waiting jobs, one running per process; configurable overall processing limit `GRAMMAR_JOB_TIMEOUT_SECONDS`, default 7200 seconds) and paragraph-preserving 8,000-character batches, timeouts and retries. Complete reports now persist in MySQL `grammar_analysis_cache`; legacy `grammar_analyses` records remain untouched because they lack checksum/pipeline provenance. The additive idempotent `scripts/migrateGrammarCache.js` runs before listening, after the existing manuscript hash migration. It creates a version foreign key, unique cache key, checksum, checker/settings metadata, status, score, full JSON report and analysis timestamp. GET reads this durable report without R2 retrieval, extraction or LanguageTool requests. The cache identity includes version ID, immutable stored R2 URL, available document SHA-256, checker version and pipeline settings. Older versions without a recorded hash use their immutable R2 identity; the downloaded SHA-256 is saved in the report. Existing hash backfill remains available.

POST normally reuses completed reports. Explicit `POST /api/grammar/manuscripts/:id?recheck=true` intentionally replaces the report, reusing valid cached PDF bytes. It has the same authentication, resource access and rate limit as the existing POST; no request body is required. Response format/status codes remain unchanged (202 queued/processing, 200 completed/failed; existing 400/401/403/404/429 and sanitized 500 errors). The existing UI button becomes Recheck Grammar after completion. Reopening only reads status. Successful uploads/submissions and revision commits schedule a separate analysis when LanguageTool is configured; scheduling failures do not roll back uploads and manual checking remains available. No approval decision depends on grammar.

MySQL named locks on dedicated pooled connections serialize each analysis key across backend processes, including manual refreshes. A concurrent request receives processing status. Locks release after report persistence or connection termination. After worker interruption, GET marks an abandoned queued report failed without starting work; explicit retry can resume. In-process progress is available while working; other processes read the persisted queued status until completion. Reports survive restarts. A completed report contains all findings, replacements, page mappings, skipped regions, counts and timestamps. `grammarScore` is a descriptive 0?100 score computed as max(0, round(100 ? (1 ? findings / eligible prose words))); it is not a validated linguistic assessment or approval criterion.

`pdfCacheService` stores processing PDFs outside public routes, using version/immutable URL/checksum-derived filenames, atomic writes, checksum verification when available, and same-process single-flight downloads. The analysis lock prevents duplicate downloads for identical checks across processes. Defaults: `PDF_CACHE_DIR=backend/.cache/processing-pdfs`, `PDF_CACHE_TTL_SECONDS=86400`, `PDF_CACHE_MAX_BYTES=536870912`. Cleanup runs on access/write and every minute, deleting expired and oldest over-budget files; abandoned temporary writes are removed after one hour. Configure positive limits and a dedicated private directory owned by the backend service account; on Windows restrict its inherited ACL to that account/administrators. Never mount it as static web content. `GRAMMAR_CHECKER_VERSION=6.6` must track the deployed LanguageTool version; change it when upgrading. Pipeline changes require bumping the pipeline identifier in `grammarCacheModel`. PDF preview continues through its existing authorized R2 streaming endpoints and is independent of grammar reports.

### Verification

From `backend/`, run:

```powershell
node --test tests/grammarPreprocessing.test.js tests/grammarFindings.test.js tests/grammarIntegration.test.js tests/pdfMetadata.test.js tests/abstractParagraphs.test.js
```

Fixtures cover genuine errors, justified/double-spaced and multiline prose, inline bold/italic, page-spanning paragraphs, bordered/borderless/multipage tables, images/captions, selectable diagram/chart labels, equations, code, references/inline citations, multicolumn prose, prose beside figures/tables, 400 pages, cache/version isolation, authorization, offline/retry behavior, duplicates and missing replacements. Transport tests mock LanguageTool; they do not claim linguistic accuracy from a live server. For a live smoke test, start the existing LanguageTool server, configure the environment, start Node, save/submit a PDF containing â€œThis are a clear grammar error in a complete research sentence,â€ then click Check grammar in student Manuscript Details or adviser review. Verify its page and suggestion; stop LanguageTool and use a different PDF version to verify nonblocking failure (an unchanged cached version intentionally does not call the server).

## Adviser: AI summary of the saved abstract

| Method | Endpoint | Authentication |
|---|---|---|
| POST | /api/adviser/manuscripts/:id/abstract-summary | Bearer token; adviser assigned to the reviewable manuscript |

No request body or query parameters. `id` is a positive safe integer. The existing adviser review model enforces assignment and `under_adviser_review`/`revision_required` status before any AI call or cached result. The service reads the saved abstract only (maximum 20,000 characters); it never sends PDF content, title, authors or reviewer information to AI and never modifies manuscript metadata or review decisions.

HTTP 200: `{ "success": true, "data": { "summary": "Concise AI-generated summary of the saved abstract." } }`. The prompt requests 2â€“4 sentences, normally 40â€“100 words, at most 120 words and no more words than the input. Missing methods/findings must not be invented. Output is validated as nonempty plain text with bounded length. Errors use `{ "success": false, "message": "..." }`: 400 invalid identifier; 401 invalid/missing token; 403 wrong role; 404 manuscript not assigned/reviewable; 422 missing/oversized abstract; 429 local/provider throttling; 502 invalid AI response; 503 missing configuration or provider failure/timeout; 500 unexpected database failure.

Uses the existing backend `OPENAI_API_KEY`, `OPENAI_MODEL` and `openaiSuggestionService` transport (30-second timeout, strict JSON schema, up to 500 completion tokens). Successful results are cached for ten minutes, at most 100 entries per process, scoped by adviser/manuscript/version/abstract hash. Authorization is checked on every request. An independent limiter permits five requests per adviser per ten minutes and one concurrent request; local 429 responses include `Retry-After`. No dependencies, environment variables or migrations are added.

### Department head: AI summary of the saved abstract

| Method | Endpoint | Authentication |
|---|---|---|
| POST | /api/head/manuscripts/:id/abstract-summary | Bearer token; active department head with an assigned department, assigned to the manuscript |

Same request, prompt, validation, response and error format as the adviser endpoint above, using the same service. Access mirrors the grammar check for heads: the manuscript must be a non-draft manuscript in the head's department (404 otherwise) and `department_head_id` must be the requesting head (403 otherwise). Any manuscript status is allowed, so the summary stays available after final approval. Results share the ten-minute cache, scoped by head/manuscript/version/abstract hash, and use an independent "head abstract summary" limiter (five requests per head per ten minutes).

Run `node --test tests/adviserAbstractSummary.test.js` for role/assignment checks, saved-abstract-only AI input, result validation, cache invalidation, rate limiting and provider/configuration/database errors. Tests mock AI responses and database access; no live AI request is required.

## Phase 1: Original PDF metadata extraction

| Method | Endpoint | Authentication |
|---|---|---|
| POST | /api/manuscripts/extract-metadata | Bearer token; active student |

Multipart body: `pdf` (required, one PDF, maximum 50 MB). No path/query parameters. The existing memory upload middleware is reused; signature and size are checked again by the service. No database metadata or storage object is written. The only database operation checks that the account is an active student. This endpoint never uses AI for detection or title capitalization; AI is an optional, validated fallback only for ambiguous abstract paragraph breaks (see below).

Success is HTTP 200 `{ "success": true, "data": { "status": "complete", "title": "Detected title", "abstract": "Original PDF paragraphs", "titlePage": 1, "abstractPage": 5, "titleConfidence": 0.95, "abstractConfidence": 0.97, "extractionMethod": { "title": "font-layout", "abstract": "bookmark" }, "warnings": [] } }`. Pages are physical PDF page numbers, starting at one; confidence values are heuristic scores from 0 to 1, not calibrated probabilities. Abstract method is `bookmark`, `heading-layout`, or `text-pattern`. Missing fields and their page/method are `null`, with confidence `0`. Status is `complete`, `partial`, `not_found`, `no_text`, or `invalid_pdf`; all extraction failures provide manual-entry warnings. A corrupt/encrypted PDF with a valid signature returns HTTP 200 with `invalid_pdf`, without exposing parser details. Image-only PDFs return `no_text`; OCR is not implemented.

Errors use `{ "success": false, "message": "..." }`: 400 missing, invalid-signature, oversized or disallowed upload; 401 missing/invalid authentication; 403 wrong role/inactive student; 429 per-student limit (five attempts per ten minutes, one request at a time, with `Retry-After`); 500 unexpected account/database error. Extraction uses an independent instance of the existing limiter and does not consume AI feature budgets.

`src/services/pdfMetadataService.js` uses the installed `pdfjs-dist` within Node. It analyzes the first ten pages using font weight, font size, line baselines, centering, multiline groups and cover markers. It rejects institutional/degree/date/author blocks and printed TOCs. Abstract outline destinations are resolved first; candidates must contain source prose. Standalone headings/layout and inline labels are fallbacks. Remaining pages use text-only searches, building layout only for abstract candidates. Abstract text continues across pages until a section heading, skips margin/page-number text, and joins broken lines into paragraphs. Only whitespace is reconstructed; no rewriting, summarization or author extraction occurs. Ambiguous layouts can require manual entry. A ten-page/20,000-character abstract safety bound rejects oversized candidates instead of returning truncated text. Results are checked against the extracted source lines after whitespace normalization.

Per-request opening-page data is reused; later noncandidate pages are released immediately. Final metadata is cached by SHA-256 for ten minutes, at most 50 entries per process, returning isolated copies. Cache data is transient and never official manuscript metadata. Multi-instance deployments need a shared limit/cache if cross-instance reuse is required. Existing summary/keyword PDF services are unchanged.

Abstract whitespace formatting is isolated in `src/utils/abstractParagraphs.js`. It joins consecutive source lines using the observed baseline spacing on each page, so double-spaced manuscripts do not gain a blank line after every line. Larger-than-usual gaps and first-line indentation preserve paragraph breaks; page breaks alone do not add paragraphs. Repeated whitespace is collapsed without changing words or punctuation. Title/abstract detection and source selection are unchanged. Run `node --test tests/abstractParagraphs.test.js tests/pdfMetadata.test.js` to check formatting and extraction regressions.

#### Title capitalization and abstract formatting (Submit Manuscript and Import Existing Manuscript)

After a successful extraction, `src/services/pdfMetadataFormattingService.js` formats the returned fields for the student endpoint (synchronous and `respond-async` jobs) and the admin historical import endpoint (`POST /api/admin/repository/historical/extract-metadata`). Only response fields are formatted; the uploaded PDF and stored manuscript file are never modified. Both forms fill Title/Abstract only while a field is empty or still equals the previous extraction, so student edits are never overwritten.

- **Title (never AI):** `src/utils/titleCase.js` applies deterministic academic Title Case. First, last and subtitle-opening words (after `:`, `?`, `!` or a dash) and major words are capitalized; minor words stay lowercase. Terms in the exception dictionary `src/config/titleCaseTerms.js` (`TERMS`, plus minor words and `UPPERCASE_ONLY_TERMS` such as `IT` that only apply when written in uppercase) are matched case-insensitively, including multi-word entries like `React Native`, and restored to their canonical spelling. Unknown mixed-case words (`eLearning`), alphanumeric terms (`5G`) and, in mixed-case titles, uppercase acronyms are kept. In all-caps titles only Roman numerals and vowel-less words (`LSTM`) stay uppercase; other unknown acronyms cannot be detected and must be corrected manually. The result is rejected unless it differs from the input only in letter case. When capitalization changes, a warning asks the student to check acronyms and names. Extend the dictionary to cover new project names and terms.
- **Abstract:** `cleanAbstractText` in `src/utils/abstractParagraphs.js` removes stray spaces before punctuation and inside brackets, collapses repeated whitespace and blank lines, and rejoins paragraphs split mid-sentence (previous paragraph lacks sentence-final punctuation, or the next starts lowercase). Only whitespace changes; otherwise the extracted text is kept. When the layout remains ambiguous (more than six paragraphs, fragments under 12 words, or one block over 400 words) and `OPENAI_API_KEY`/`OPENAI_MODEL` are configured, AI may choose paragraph breaks for abstracts up to 8,000 characters (20-second timeout, 4,000 completion tokens). Its output is accepted only if, after whitespace normalization, it equals the deterministic text exactly and every paragraph but the last ends at a sentence boundary; any failure, timeout or missing configuration silently keeps the deterministic result. Extraction still works without AI credentials.

The success payload gains `"formatting": { "title": "title-case" | "unchanged" | null, "abstract": "deterministic" | "ai-assisted" | null }` (`null` when the field was not found). Run `node --test tests/titleCase.test.js tests/pdfMetadataFormatting.test.js`.

Run `node --test tests/pdfMetadata.test.js` in `backend/`. Generated real PDFs cover bookmarks (including no printed heading), no bookmarks, printed TOC, multiline titles, late abstracts, multipage abstracts, missing abstracts, image-only/scanned fallback, tables/images/diagrams, 400-page manuscripts with/without bookmarks, corrupt/oversized inputs, cache isolation and authenticated upload restrictions. For regression checks also run `node --test tests/keywordSuggestions.test.js tests/abstractSuggestions.test.js`. No migration, new package, Python process or AI key is needed for extraction.

## FR-12.1: AI-Assisted Abstract Summary Suggestions

| Method | Endpoint | Authentication |
|---|---|---|
| POST | /api/manuscripts/abstract-suggestions | Bearer token; active student |

Content-Type: `multipart/form-data`. No path/query parameters. Body: `title` (required string, maximum 500 characters), `abstract` (optional string, maximum 10,000 characters), `manuscriptId` (optional positive safe integer for an owned editable draft), and `pdf` (one valid PDF, maximum 50 MB). A new manuscript needs an uploaded PDF. An owned draft with a saved file can omit `pdf`; the existing private R2 service streams its current PDF only after ownership validation. Supplying a replacement PDF still checks draft ownership.

HTTP 200 response: `{ "success": true, "data": { "summary": "Suggested academic abstract text...", "incomplete": false } }`. Summary text is normalized plain prose, normally 150â€“250 words. If evidence is incomplete or findings/conclusions are absent from the available content, `incomplete: true` permits 20â€“250 words rather than fabricated material. The frontend labels all results as suggestions, and separately labels incomplete evidence. Generating suggestions makes no database writes, uploads no file to R2, and never changes manuscript review status.

Errors use `{ "success": false, "message": "..." }`: 400 invalid metadata, missing/invalid/oversized file; 401 missing/invalid token; 403 wrong role/inactive student; 404 draft not owned/editable; 422 unreadable/encrypted/scanned or insufficient meaningful PDF text; 429 student request limit or OpenAI throttling; 502 invalid JSON/schema/word count, refusal or incomplete AI response; 503 missing OpenAI configuration or provider failure/timeout; 500 unexpected database/storage failure. Provider details, credentials and manuscript content are not included in error messages or application logs.

The existing `OPENAI_API_KEY` and `OPENAI_MODEL` backend environment variables configure both suggestion features through `openaiSuggestionService`. Summary generation uses strict JSON structured output, a 30-second API timeout and maximum 2,000 completion tokens. No new environment variables, runtime dependencies or database migrations are required for FR-12.1.

PDF.js extraction now shares cached per-page text and final excerpts between keyword/summary requests for the same file hash, with ten-minute expiry and at most 100 files. Summary extraction samples at most 12 pages: opening pages, evenly spaced body pages and final pages. Long-page excerpts retain both opening and ending text. At most 16,000 extracted characters, 500 title characters and 4,000 existing-abstract characters reach OpenAI. Keyword extraction retains its existing first-20-pages behavior. Sampling may omit research sections, so the AI is instructed to use only the supplied evidence and the student must review the result.

Summary requests have a separate per-process student budget of five attempts per ten minutes and one concurrent request, using the existing limiter factory. `Retry-After` accompanies local 429 responses. Multi-instance deployments need a shared rate-limit store. Suggestions remain transient: Use Summary populates the existing Abstract field; replacing nonempty text requires inline confirmation; Dismiss leaves the abstract unchanged. Only saving/submitting the final edited form persists `manuscripts.abstract` through the existing APIs.

Verification: `node --test tests/abstractSuggestions.test.js tests/keywordSuggestions.test.js` covers real PDF extraction, bounded long-manuscript excerpts, active-student/draft authorization, invalid/empty/oversized uploads, incomplete content, JSON validation, provider errors, repeat/concurrent requests and the existing abstract save contract. OpenAI, storage and database boundaries are mocked in these tests.

## FR-12.2: AI-Suggested Research Keywords

| Method | Endpoint | Authentication |
|---|---|---|
| POST | /api/manuscripts/keyword-suggestions | Bearer token; active student |

Multipart body: `title` (string, max 500 characters), optional `abstract` (max 10,000 characters), optional positive `manuscriptId` (an owned editable draft), and `pdf` (one PDF, max 50 MB). A new manuscript requires a PDF; an owned draft can reuse its current private R2 PDF. No path/query parameters. Uploaded files must have a valid PDF signature and parse successfully. Suggestions do not upload files to R2, change metadata, or save manuscripts.

Success: HTTP 200 `{ "success": true, "data": { "keywords": ["machine learning", "random forest", "crop disease detection", "image classification", "precision agriculture"] } }`. Errors use `{ "success": false, "message": "..." }`: 400 invalid input/missing file; 401 missing/invalid token; 403 wrong role/inactive student; 404 draft not owned/editable; 422 unreadable, encrypted, scanned or insufficient-text PDF; 429 repeated requests/provider throttling; 502 malformed/refused/incomplete AI response; 503 missing configuration/provider failure/timeout; 500 database/storage failure.

Configure backend-only `OPENAI_API_KEY` and `OPENAI_MODEL` using a model supporting Chat Completions structured outputs. The service uses the configured model, a 30-second API timeout, at most 1,200 completion tokens, title/abstract bounds of 500/4,000 characters sent to AI, and at most 16,000 PDF text characters from the first 20 pages. PDF.js extracts text without OCR; extracted text is cached by content hash for ten minutes (100 entries). Responses are normalized and validated to contain 5â€“8 distinct short phrases. Students explicitly apply suggestions and save using existing keyword metadata; no schema changes are needed.

PDF.js requires Node.js 22.13+ or 24+. Install the backend dependencies before starting the API.

The per-process student limit is five attempts per ten minutes with one concurrent request. Multi-instance deployments should share a rate-limit store. Keyword tests use mocked AI/storage/database boundaries; no paid API request is required.

## Revision deadline extensions

| Method | Endpoint | Authentication |
|---|---|---|
| POST | /api/adviser/manuscripts/:id/extend-deadline | Bearer; responsible active adviser |
| POST | /api/head/manuscripts/:id/extend-deadline | Bearer; responsible active department head |

`:id` is a positive safe manuscript ID. No query parameters. JSON body: `{ "revisionId": 123, "currentVersion": 2, "dueDate": "2026-12-20" }`. IDs/version must be positive integers. The date must be a real YYYY-MM-DD calendar date strictly after today in Asia/Manila and after the existing deadline. Only the assigned active reviewer who requested the latest active pending/overdue revision on the current manuscript version can extend it. Head requests retain the existing same-department and prior adviser-approval checks. Completed, approved, resolved, reassigned or stale-version requests cannot be extended.

Success is 200: `{ "success": true, "message": "Revision deadline extended.", "data": { "revisionId": 123, "due_date": "2026-12-20", "current_version": 2 } }`. Errors: 400 malformed IDs/date or deadline not later/future; 401 missing/invalid token; 403 wrong role, inactive/unassigned reviewer or no eligible active request; 409 stale request/version; 500 sanitized database failure. Updating the existing deadline, resetting overdue to pending, notifying the submitting student and recording `revision_deadline_extended` with old/new dates are one transaction. Review stage, versions, remarks, review history and original submission date are retained. Extensions and resubmissions lock manuscript then request to prevent races. No schema migration is required.

Adviser details now permit assigned `revision_required` manuscripts as well as manuscripts under adviser review (including current PDF access); approval/revision decision endpoints still require `under_adviser_review`. Adviser details/history and head details return `activeRevision` only when an eligible extension exists. Student detail returns `permissions.canResubmit: false` after expiry, with the active revision ID retained. Student revision upload checks expiry before and after storage upload; a deadline crossed during upload triggers rollback/object cleanup. Initial submissions are unaffected.

Node.js/Express 5 API using mysql2 parameterized queries, JWT bearer authentication, bcrypt password hashing, Multer PDF uploads, and private Cloudflare R2 storage.

## Installation and environment

Run `npm install` in `backend/`. Copy `.env.example` to `.env` and configure:

| Variable | Purpose |
|---|---|
| PORT | HTTP port; defaults to 5000 |
| DB_HOST, DB_PORT | MySQL host and port; port defaults to 3306 |
| DB_USER, DB_PASSWORD, DB_NAME | MySQL credentials and existing database |
| JWT_SECRET | Secret for one-hour signed access tokens |
| ADVISER_CODE_SECRET | Optional stable secret for AES-GCM join-code encryption; falls back to JWT_SECRET. Keep it private and stable across restarts. |
| R2_ACCOUNT_ID, R2_ENDPOINT | R2 account identifier and S3 endpoint |
| R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME | Private object storage credentials and bucket |
| PUBLIC_APP_ORIGIN | Public web frontend origin; also used to build password reset (`<origin>/reset-password?token=â€¦`) and email verification (`<origin>/verify-email?token=â€¦`) links |
| SMTP_HOST, SMTP_PORT, SMTP_SECURE | Emergency SMTP fallback for all application emails after Resend and Brevo. Port defaults to 587; SMTP_SECURE defaults to true only on port 465 |
| SMTP_USER, SMTP_PASSWORD | Optional SMTP credentials (e.g. a Gmail app password) |
| SMTP_FROM | SMTP sender including an email address. See Multi-provider email delivery below for API senders and development fallback behavior |

Use `npm run dev` for nodemon or `npm start` for the server. There is no backend build or lint script.

## Database configuration

The existing schema is recorded in `research_repository_system`. It is a SQL dump containing DROP statements: do not import it into a database containing records you want to preserve.

Tables: users, departments, programs, manuscripts, manuscript_members, manuscript_versions, reviews, revision_requests, notifications, activity_logs, similarity_reports, adviser_join_codes, adviser_join_requests, student_adviser_assignments, adviser_join_rate_limits, password_reset_tokens, email_verification_tokens, login_codes. `users.email_verified_at` records email verification.

Run `npm run migrate:adviser-assignments` before starting this version. The additive, idempotent migration creates join-code, request, assignment-history and persistent rate-limit tables with foreign keys and unique generated keys for one active code per adviser, one pending request per student and one active assignment per student. It does not infer approved assignments from old manuscripts or change existing records. Students with historical manuscripts still need a code-based adviser assignment or Department Head assignment for new submissions. Manuscript academic metadata comes from the lead student's current program and department; it is not a manuscript-specific historical snapshot.

## Folder structure

- `src/server.js`: middleware, API prefixes, error handler, server startup.
- `src/routes/`: auth, manuscript, and adviser endpoint registration.
- `src/controllers/`: HTTP requests/responses and existing mutation controllers.
- `src/services/studentManuscriptService.js`: student aggregation and presentation permissions.
- `src/services/adviserDashboardService.js`: authenticated adviser dashboard snapshot and queue presentation.
- `src/models/adviserDashboardModel.js`: active-adviser checks and scoped dashboard aggregates.
- `src/models/studentManuscriptModel.js`: authorized SQL reads and consistent read transactions.
- `src/models/`: existing users, submissions, and adviser workflows.
- `src/validators/studentManuscriptValidation.js`: student list query and ID validation.
- `src/middleware/`: verified bearer tokens and role checks.
- `src/db/database.js`: MySQL connection pool.
- `src/services/r2Service.js`: private PDF storage and retrieval.
- `tests/`: integration tests.

## Authentication, roles, and ownership

### Create development accounts

From `backend/`, run `npm run seed:users` (PowerShell can use `npm.cmd run seed:users`). The command reads `backend/.env` and inserts these active users into the configured existing database:

| Email | Role |
|---|---|
| leyven.delima@evsu.edu.ph | admin |
| angelica.butad@evsu.edu.ph | department_head |
| jonard.manzanes@evsu.edu.ph | admin |
| aira.cabase@evsu.edu.ph | adviser |

Each account uses its configured password, stored as a bcrypt hash with 12 salt rounds. Re-running skips existing emails without changing their passwords, roles or data. Inserts run in a transaction and roll back on failure. The script does not create tables or assign department/program records; those assignments are required for department-scoped workflows and should be configured separately. This command is intended for development accounts.

Run `npm run seed:academics` to create/update Education Department (Teacher Education), Engineering Department, Computer Studies Department and Technology Department (Industrial Technology & Hospitality), with the 13 configured programs. This seeder only changes academic departments and programs; it does not require demo accounts or modify user assignments. It runs in a transaction and reuses departments by name and programs by department/code on repeat runs. Existing Education and Industrial Technology department names and legacy program codes are updated in place.

Send `Authorization: Bearer <token>` on private endpoints. JWT identity, not a client-supplied student ID, determines access. Tokens expire after one hour.

New student GET endpoints require role `student` and a currently active database account. A student can read a manuscript when they are its lead owner (`manuscripts.student_id`) or a member (`manuscript_members.student_id`). Missing and unauthorized manuscript IDs both return 404. Membership grants read access; only the lead owner can edit or submit a draft, and only while status is `draft`.

Existing adviser endpoints require role `adviser`, assignment to that adviser, and status `under_adviser_review`. Public registration accepts students and department-scoped advisers; advisers must receive Department Head approval and, when registration verification is enabled, verify their email. Database roles include `student`, `adviser`, `department_head`, and `admin`. Adviser account approval is enforced during login and protected adviser requests.

## API overview

Submission validation: `GET /api/manuscripts/options` returns the student's `adviserAssignment` status alongside existing academic options. Author 1 must match the authenticated student; duplicate or inactive/nonstudent coauthors are rejected. Program and department always come from the student's registered profile. The server derives adviser ownership from the student's active approved assignment and ignores client-supplied adviser IDs. New submissions require an active same-department adviser; drafts can be saved without one. A coauthor with a different active adviser assignment causes a 409 conflict directing students to the Department Head. Different programs within the same department are permitted. Existing manuscripts and revision review stages retain their recorded reviewers.

| Method | Full path | Description | Auth / role |
|---|---|---|---|
| GET | / | API health message | Public |
| GET | /api/test-db | Existing database connectivity check | Public |
| POST | /api/auth/register | Register student or adviser | Public |
| POST | /api/auth/login | Sign in | Public |
| POST | /api/auth/login/code | Mobile sign-in step 1: check password, email a 6-digit code | Public |
| POST | /api/auth/login/verify-code | Mobile sign-in step 2: exchange the code for a session token | Public |
| POST | /api/auth/forgot-password | Email a password reset link | Public |
| POST | /api/auth/reset-password | Set a new password with a reset token | Public (reset token) |
| POST | /api/auth/forgot-password/code | Mobile reset step 1: email a 6-digit reset code | Public |
| POST | /api/auth/reset-password/code | Mobile reset step 2: set a new password with the code | Public (reset code) |
| POST | /api/auth/verify-email | Verify a newly registered account's email | Public (verification token) |
| POST | /api/auth/resend-verification | Email a new verification link | Public |
| GET | /api/auth/me | Current active user | Bearer; any existing role |
| GET | /api/manuscripts/options | Students, departments, programs, advisers, current student | Bearer; active student |
| GET | /api/adviser-assignments/student | Own assignment/request status | Bearer; active student |
| POST | /api/adviser-assignments/student/requests | Join adviser immediately by code | Bearer; active student; rate-limited |
| GET | /api/adviser-assignments/adviser | Own active code, pending requests, own department_name and active department_heads (id, name, online) | Bearer; active adviser |
| POST | /api/adviser-assignments/adviser/code | Generate own code | Bearer; active adviser |
| POST | /api/adviser-assignments/adviser/code/regenerate | Replace own code | Bearer; active adviser |
| DELETE | /api/adviser-assignments/adviser/code | Revoke own code | Bearer; active adviser |
| POST | /api/adviser-assignments/adviser/requests/:id/:decision | Approve or reject own pending request | Bearer; active adviser |
| GET | /api/adviser-assignments/head | Department advisers, students and pending requests | Bearer; active department head |
| GET | /api/adviser-assignments/head/students/:studentId | Current assignment and active manuscripts | Bearer; own department head |
| PUT | /api/adviser-assignments/head/students/:studentId | Assign, reassign or remove a student assignment | Bearer; own department head |
| POST | /api/manuscripts/drafts | Create or update an owned draft | Bearer; student |
| DELETE | /api/manuscripts/drafts/:id | Permanently remove an owned, unsubmitted draft and its stored PDF | Bearer; student |
| POST | /api/manuscripts/:id/revisions | Resubmit a manuscript awaiting revision before its deadline | Bearer; active student / owner or research member |
| POST | /api/manuscripts | Initial submission or submission of an owned draft | Bearer; student |
| GET | /api/manuscripts | Paginated authorized student manuscripts | Bearer; active student |
| GET | /api/manuscripts/dashboard | Student counts, required actions, recent manuscripts and updates | Bearer; active student |
| GET | /api/manuscripts/:id | Authorized details, members, reviews, revisions, versions | Bearer; active student |
| GET | /api/manuscripts/:id/file | Download authorized current PDF | Bearer; active student |
| GET | /api/adviser/advisees | Distinct assigned student authors and their scoped manuscripts | Bearer; active adviser |
| GET | /api/adviser/dashboard | Adviser statistics, full assigned review queue, recently approved manuscripts and recent activity | Bearer; active adviser |
| GET | /api/adviser/reviews | Paginated own completed review events | Bearer; active adviser |
| GET | /api/adviser/reviews/:id | Read-only historical review details | Bearer; active adviser / own review |
| GET | /api/adviser/reviews/:id/file | Exact reviewed-version PDF under existing access rules | Bearer; active adviser / existing manuscript PDF permissions |
| GET | /api/adviser/manuscripts | Assigned review queue | Bearer; adviser |
| GET | /api/adviser/manuscripts/:id | Assigned manuscript details | Bearer; adviser |
| GET | /api/adviser/manuscripts/:id/file | Assigned current PDF | Bearer; adviser |
| POST | /api/adviser/manuscripts/:id/approve | Approve and forward to department head | Bearer; adviser |
| POST | /api/adviser/manuscripts/:id/request-revision | Request adviser revisions | Bearer; adviser |

JSON success responses use `{ "success": true, "data": ... }`, with a message where applicable. Errors use `{ "success": false, "message": "..." }`. GET endpoints have no request body. Existing GET endpoints have no query parameters unless documented below. All `:id` student read parameters must be positive safe decimal integers.

## Student listing: GET /api/manuscripts

| Query parameter | Default | Validation / meaning |
|---|---|---|
| search | empty | Title substring; string of at most 200 characters. %, _ and ! are treated literally |
| status | all | all, draft, review, revision, approved, archived, rejected |
| sort | updated | updated, newest, oldest, title |
| page | 1 | Positive decimal integer, at most 1,000,000 |
| pageSize | 10 | Positive decimal integer, at most 50 |

Example: `GET /api/manuscripts?search=climate&status=review&sort=title&page=1&pageSize=10`.

Illustrative response (values come from the database):
```json
{
  "success": true,
  "data": {
    "items": [{
      "id": 12, "student_id": 3, "title": "Climate research",
      "status": "under_adviser_review", "current_version": 1,
      "submitted_at": "2026-10-08T02:00:00.000Z",
      "created_at": "2026-10-08T02:00:00.000Z",
      "updated_at": "2026-10-08T02:00:00.000Z",
      "adviser_name": "Example Adviser", "adviser_id": 5,
      "department_name": "Example Department", "department_id": 1,
      "program_name": "Example Program", "program_id": 1,
      "file_name": "research.pdf", "permissions": { "canEditDraft": false }
    }],
    "pagination": { "page": 1, "pageSize": 10, "total": 1, "totalPages": 1 }
  }
}
```

Out-of-range pages clamp to the last available page; an empty dataset returns page 1, total 0, totalPages 0. Stable secondary sorting uses manuscript ID. No private storage URL is returned.

## Student dashboard: GET /api/manuscripts/dashboard

No path/query parameters or body. Response `data` contains:

- `summary`: total, submitted, drafts, pendingReviews, requiringRevision, approved, archived, rejected.
- `requiredActions`: up to 10 draft/revision manuscripts, with id, title, status, student_id, remarks, due_date, reviewer_role, permissions.
- `recentManuscripts`: up to five recently updated authorized manuscripts with the listing fields.
- `updates`: up to eight real notifications, manuscript activity logs, submission timestamps, and completed review records. Fields: event_id, manuscript_id, title, description, created_at, is_read. Non-notification events have null is_read. Events are not marked read by fetching them.

Dashboard example:
```json
{
  "success": true,
  "data": {
    "summary": { "total": 0, "submitted": 0, "drafts": 0, "pendingReviews": 0, "requiringRevision": 0, "approved": 0, "archived": 0, "rejected": 0 },
    "requiredActions": [], "recentManuscripts": [], "updates": []
  }
}
```

Counts and list use the same owner/member predicate without duplicate memberships. Each dashboard/list/detail read uses a repeatable-read transaction. Submitted means all non-draft manuscripts. Review comprises submitted, under_adviser_review, adviser_approved, under_department_head_review. Revision comprises revision_required and department_head_revision_required. Approved and archived remain separate categories.

## Student details and PDF

`GET /api/manuscripts/:id` returns listing fields plus abstract, keywords, approved_at, archived_at, members, versions, reviews, and revisions.

- Members: id, first_name, last_name, is_lead.
- Versions: id, version_number, file_name, status, change_summary, created_at.
- Reviews: id, reviewer_id, reviewer_role, reviewer_name, decision, remarks, reviewed_at, created_at, version_number.
- Revisions: id, manuscript_version_id, requested_by, reviewer_name, reviewer_role, remarks, due_date, status, created_at. Due dates are YYYY-MM-DD calendar strings.

The detail response uses the same `{ "success": true, "data": ... }` envelope as the listing example. Its data is a single manuscript object containing all listing fields plus the fields and arrays above; empty related tables return empty arrays, and missing optional metadata returns null.

`GET /api/manuscripts/:id/file` streams the current private R2 object with application/pdf, attachment filename, and private/no-store caching. It has no query or request body. Storage is accessed only after checking manuscript authorization.

Student read errors: 400 invalid query/ID; 401 missing, invalid or expired token; 403 wrong role or inactive student; 404 unavailable/unauthorized manuscript or missing PDF; 500 unexpected database/storage error.

## Existing submission and draft endpoints

`POST /api/manuscripts/drafts` and `POST /api/manuscripts` accept multipart/form-data:

- title: required, up to 500 characters, with a nonempty normalized title.
- abstract: optional.
- keywords: JSON string array or comma-separated text.
- authorIds: JSON array of positive active student IDs; submission requires at least one author. Owner is always included.
- departmentId, programId: optional profile consistency checks. The server derives both IDs from the authenticated active student row locked in the transaction; supplied mismatches return 400. Both assignments must exist and the program must belong to the assigned department for drafts and submissions. Missing/inconsistent assignments direct the student to contact the administrator. Saving never modifies academic profile assignments.
- adviserId: ignored for ownership. The server uses the submitting student's approved active assignment. Submissions without a usable assignment or with conflicting coauthor assignments return 409. Drafts without an assignment save a null adviser.
- manuscriptId: optional owned draft ID. Providing it updates that draft rather than creating a second manuscript.
- acknowledgePossibleDuplicate: optional multipart string `true`, only to confirm a possible-title warning; it never bypasses confirmed duplicates.
- pdf: at most one PDF, max 50 MB, `.pdf` extension and `%PDF-` signature. Required for new submissions. A saved draft may be submitted without uploading the PDF again only if version 1 already has a saved file.

Saving without a new file retains the saved PDF. Submission still performs owner/status checks inside its existing transaction. Example response:
```json
{ "success": true, "message": "Draft saved successfully.", "data": { "manuscriptId": 12, "fileName": null, "fileUrl": null } }
```
Creation returns 201; updating an existing draft returns 200. Existing upload responses may include storage URLs; the new read endpoints do not. Errors: 400 validation/upload failure, 401 token failure, 403 nonstudent, 404 draft absent/not owned/not editable, 409 assignment/conflicting-coauthor or duplicate conflict, 503 duplicate-check lock timeout, 500 database/storage failure. Missing approval is checked before uploading to storage and repeated in the save transaction. New objects are cleaned up if saving fails.

`GET /api/manuscripts/options` returns `{ success: true, data: { student, students, departments, programs, advisers, adviserAssignment } }`. No request parameters/body. Errors: 401, 403, 500.

## Existing adviser endpoints and workflow

Queue/detail GETs return `{ success: true, data }`. Detail includes current manuscript metadata, members, versions, similarityReports, reviews; file GET streams application/pdf. IDs must be positive integers. Errors: 400 invalid ID, 401 token failure, 403 nonadviser, 404 not assigned/currently reviewable or missing file, 500 database/storage error.

Approve POST accepts optional JSON `{ "remarks": "Ready for department review." }`. Approval remarks must be text, are trimmed, and may contain up to 10000 characters; omitted or blank remarks are allowed. Invalid remarks return 400. Remarks are stored in the approval review and included in existing feedback/history responses. Request-revision POST requires JSON `{ "remarks": "Clarify methodology.", "dueDate": "2026-12-01" }`: remarks must be nonblank; dueDate must be a real YYYY-MM-DD date that is not in the past. Success returns `{ success: true, message }`. In addition to common errors, 409 reports an already reviewed version, missing current version, or missing department head when forwarding.

Initial submission enters under_adviser_review. Adviser approval forwards to under_department_head_review. Adviser revision requests record reviews, revision_requests, notifications, and activity_logs. Student revision resubmission uses POST /api/manuscripts/:id/revisions as documented below. Department-head decisions use the registered /api/head/manuscripts/:id/approve and /request-revision endpoints documented below.

## Authentication endpoints

Register JSON: department_id (required positive integer ID), program_id (required for students and must belong to the department; omitted for advisers), first_name, last_name (nonblank, max 100 chars), optional middle_initial (max 10 chars), valid email ending in @evsu.edu.ph (max 254 chars), password (8â€“72 UTF-8 bytes), optional role restricted to student or adviser (defaults to student). Advisers are pending until email verification and Department Head approval; students are approved without an approval step. Returns 201 with success, message ("Account created. Check your EVSU email for a link to verify your account before signing in."), data.user; 400 invalid body or non-EVSU email, 409 duplicate email, 500 server error. The account is created unverified and a verification link is emailed (see Email verification); if creating the link fails the account still exists and the student can resend from sign-in.

Login JSON: valid email ending in @evsu.edu.ph and nonempty password. Returns success, message, data.user and data.token; 400 invalid input or non-EVSU email, 401 invalid credentials, 403 inactive account, 403 `{ "success": false, "code": "EMAIL_NOT_VERIFIED", "message": "Verify your email before signing in. Check your inbox for the verification link." }` when the password is correct but the email is unverified, 500 server error. Both endpoints trim email whitespace and accept the EVSU domain case-insensitively; subdomains and lookalike domains are rejected. Existing accounts with other email domains cannot log in.

### Mobile sign-in code (two-step login)

The mobile app signs in with an emailed one-time code instead of `POST /api/auth/login`, which the web client keeps using unchanged.

`POST /api/auth/login/code` (public) JSON: same body and validation as login (`{ "email": "student@evsu.edu.ph", "password": "..." }`). It runs the same password, inactive and `EMAIL_NOT_VERIFIED` checks with the same error responses (400/401/403). On success it emails a random 6-digit code (valid 10 minutes) and returns 200, with no session token:

```json
{ "success": true, "message": "We sent a 6-digit sign-in code to your email.",
  "data": { "challenge_token": "<64 lowercase hex>", "expires_in_minutes": 10 } }
```

Each request retires the user's earlier unused codes. More than 5 codes per account in 15 minutes returns 429 `Too many codes requested. Wait a few minutes and try again.` The email is sent before responding; a delivery failure returns 500. Outside production, login codes are printed to the backend terminal even when an email provider is configured; without any provider the existing terminal fallback is used. Production does not print login codes.

`POST /api/auth/login/verify-code` (public) JSON: `{ "challenge_token": "<64 lowercase hex>", "code": "123456" }`. A correct code is consumed and the response matches login: 200 `{ "success": true, "message": "Login successful", "data": { "user": {...}, "token": "<JWT>" } }`. Errors: 400 malformed challenge or code (`Enter the 6-digit code from your email.`); 400 wrong code (`Incorrect code. N attempts left.`), and after 5 wrong codes the challenge stops working (`Too many incorrect codes. Request a new one.`); 400 unknown, used or expired challenge, or an account deactivated since the code was sent (`This code has expired or is no longer valid. Request a new one.`); 500 sanitized server error.

### Mobile password reset code

The mobile app resets passwords in-app with an emailed code, so recovery does not depend on the web front end. The link-based `forgot-password` / `reset-password` endpoints above remain for the web.

`POST /api/auth/forgot-password/code` (public) JSON: `{ "email": "student@evsu.edu.ph" }` (same validation as forgot-password). Always returns 200 with a challenge, whether or not the account exists:

```json
{ "success": true, "message": "If an account exists for that email, a 6-digit reset code has been sent.",
  "data": { "challenge_token": "<64 lowercase hex>", "expires_in_minutes": 10 } }
```

Only active accounts get an email. Unknown, inactive and rate-limited accounts (more than 5 reset codes in 15 minutes) silently get a decoy challenge that matches no code, and the email is sent after responding, so neither the response nor its timing reveals whether an account exists. Each new code retires the account's earlier unused reset codes. Errors: 400 missing/non-EVSU email; 500 sanitized database error.

`POST /api/auth/reset-password/code` (public) JSON: `{ "challenge_token": "<64 lowercase hex>", "code": "123456", "password": "newPassword123" }` (password 8â€“72 UTF-8 bytes). In one transaction a correct code is consumed, the bcrypt hash of the new password is stored, the email is marked verified, and outstanding reset links are retired. Returns 200 `{ "success": true, "message": "Your password has been reset. You can now sign in." }`. Errors: 400 malformed challenge/code or invalid password; 400 wrong, expired or exhausted code (same messages and 5-attempt limit as `login/verify-code`); 500 sanitized database error. Existing JWTs stay valid until their normal one-hour expiry.

The `login_codes` table (id, user_id â†’ users.id ON DELETE CASCADE, purpose `login` or `password_reset`, unique challenge_hash, code_hash, attempts, expires_at, used_at, created_at) stores only the SHA-256 of the challenge token and the SHA-256 of `challenge:code`, so stored rows cannot be turned back into a usable code. It is created by the additive, idempotent `npm run migrate:login-codes`, which also runs at server start.

### Password reset

`POST /api/auth/forgot-password` JSON: `{ "email": "student@evsu.edu.ph" }` (valid EVSU email, max 254 chars, trimmed and lowercased). Always returns 200 `{ "success": true, "message": "If an account exists for that email, a password reset link has been sent." }` so responses never reveal whether an account exists. For an active account it retires earlier unused links, stores the SHA-256 hash of a new random 256-bit token in `password_reset_tokens` (expires in 30 minutes, single use) and emails `PUBLIC_APP_ORIGIN/reset-password?token=<64 hex>`. Unknown and inactive accounts, and accounts that already requested 3 links in the last 15 minutes, silently get no email. Email is sent after responding; delivery failures are logged. Errors: 400 missing/non-EVSU email; 500 sanitized database error or missing/invalid PUBLIC_APP_ORIGIN.

`POST /api/auth/reset-password` JSON: `{ "token": "<64 lowercase hex>", "password": "newPassword123" }` (password 8â€“72 UTF-8 bytes). In one transaction it locks the unused, unexpired token of an active user, stores the bcrypt hash of the new password, and marks that and every other outstanding token of the user as used. Returns 200 `{ "success": true, "message": "Your password has been reset. You can now sign in." }`. Errors: 400 malformed/unknown/used/expired token (`This reset link is invalid or has expired. Request a new one.`) or invalid password; 500 sanitized database error. Existing JWTs stay valid until their normal one-hour expiry.

The `password_reset_tokens` table (id, user_id â†’ users.id ON DELETE CASCADE, unique token_hash, expires_at, used_at, created_at) is created by the additive, idempotent `npm run migrate:password-resets`, which also runs automatically at server start. A successful reset also marks an unverified email as verified, since the user proved access to the inbox.

### Email verification

Self-registered accounts (`POST /api/auth/register`) are created with `email_verified_at = NULL` and receive an email with `PUBLIC_APP_ORIGIN/verify-email?token=<64 hex>` (valid 24 hours, single use; only its SHA-256 hash is stored). They cannot sign in until verified. Accounts created by administrators or seed scripts, and every account that existed before this migration, are treated as verified.

`POST /api/auth/verify-email` JSON: `{ "token": "<64 lowercase hex>" }`. In one transaction it locks the unused, unexpired token, sets `email_verified_at` and retires the user's other outstanding verification tokens. Returns 200 `{ "success": true, "message": "Your email has been verified. You can now sign in." }`. Errors: 400 malformed/unknown/used/expired token (`This verification link is invalid or has expired. Request a new one.`); 500 sanitized database error.

`POST /api/auth/resend-verification` JSON: `{ "email": "student@evsu.edu.ph" }`. Always returns 200 `{ "success": true, "message": "If that account still needs verification, a new verification link has been sent." }`. Only active, unverified accounts get an email (older links are retired), at most 3 per 15 minutes. Errors: 400 missing/non-EVSU email; 500 sanitized database error.

The `email_verified_at` column (`DATETIME NULL DEFAULT CURRENT_TIMESTAMP`, so existing rows are back-filled as verified) and the `email_verification_tokens` table (same shape as `password_reset_tokens`) are created by the additive, idempotent `npm run migrate:email-verification`, which also runs at server start.

Current-user GET: no body/parameters. Returns success, message, data.user; 401 missing/invalid/inactive session or 500 server error. Safe user fields: id, first_name, last_name, email, role, is_active, created_at, updated_at.

Health GET returns a message. The existing database check returns success/data with SELECT 1, or a 500 database connection error.

## Adviser join codes and student assignments

Run `npm run migrate:adviser-assignments` against the configured database before using these endpoints. The migration has no backfill and leaves historical manuscripts/review decisions intact. No new npm dependency is used: generation, hashing and authenticated encryption use `node:crypto`. New codes contain six random uppercase letters and digits. Existing `ADV-` codes remain accepted until revoked or expired; regenerate an existing code to use the shorter format. A unique SHA-256 hash supports lookup; AES-256-GCM ciphertext allows only the authenticated adviser to retrieve their current code. Never log or publish raw codes. Set a stable `ADVISER_CODE_SECRET` for deployment; if omitted, encryption derives from `JWT_SECRET`. Changing the encryption secret makes old ciphertext unreadable, so revoke/regenerate affected codes through the adviser mutation endpoints after a key change.

All endpoints below are under `/api/adviser-assignments`, require a bearer token and verify the actor's current active database role. Responses use `{ success: true, data }`, `Cache-Control: no-store`. Client-supplied actor IDs, roles and departments never determine scope. Common failures: 400 malformed input, 401 missing/invalid/expired token, 403 wrong/inactive role or department, 404 unavailable request, 409 stale/duplicate/conflicting state, 429 too many join attempts, 500 sanitized database/configuration failures.

| Endpoint | Request | Successful data / behavior |
|---|---|---|
| `GET /student` | No parameters/body | `{ status, assignment, request, canSubmit }`; status is assigned, pending, rejected or unassigned. An inactive/moved adviser leaves an existing assignment visible but `canSubmit: false`. |
| `POST /student/requests` | `{ "code": "A1B2C3" }` | 201 with updated student status. Assigns the student immediately without adviser approval. Trimmed/case-normalized code must be active/unexpired; same department required; different programs allowed. Already assigned students receive 409. An existing pending request is cancelled when the code join succeeds. |
| `GET /adviser` | No parameters/body | `{ code: { id, code, expires_at } \| null, pendingRequests: [...] }` for the authenticated adviser only. Requests include student/adviser IDs/names, program/department names and created_at. |
| `POST /adviser/code` | Optional `{ "expiresOn": "YYYY-MM-DD" }` | 201 `{ id, code, expires_at }`; existing active code returns 409. Missing/empty expiry means no expiration. Expiry includes the end of the selected Philippine calendar day and is stored/compared in UTC. |
| `POST /adviser/code/regenerate` | Same optional expiry | 201 new code; previous code immediately revoked in the same transaction. |
| `DELETE /adviser/code` | No body | `{ revoked: boolean }`; safe to repeat. |
| `POST /adviser/requests/:id/:decision` | Positive request ID; decision `approve` or `reject`; empty JSON body | `{ id, status }`. Only the request's adviser may review a pending request. Approval verifies current department/active roles and creates the approved assignment atomically. Replays return 409 and produce no duplicate notifications. |
| `GET /head` | No parameters/body | `{ advisers, students, pendingRequests }` within the Head's department. Students include assignment_id/adviser_id/adviser_name or null. No code is exposed. |
| `GET /head/students/:studentId` | Positive student ID | `{ student, assignment, activeManuscripts }`, own department only. |
| `PUT /head/students/:studentId` | `{ adviserId: number \| null, expectedAssignmentId: number \| null, reason: string, reviewHandling?: "retain-existing", acknowledgedManuscriptIds?: number[] }` | Updated student status. Null adviserId removes the assignment. Reason must have 5â€“1,000 characters. expectedAssignmentId must match current state. Active manuscripts require explicit retain-existing handling and acknowledgment of every currently active manuscript ID. |

Head conflict response example:
```json
{ "success": false, "message": "Review and explicitly retain the existing manuscript reviewers before changing this assignment.", "data": { "activeManuscripts": [{ "id": 44, "title": "Existing Research", "adviser_id": 11, "status": "under_adviser_review" }] } }
```

Reassignment closes the previous assignment history row and creates a new row (or removes it), cancels an outstanding pending request, records actor/reason/old and new adviser/retained manuscript IDs in activity_logs, and notifies the student and affected advisers. Existing manuscript adviser_id, department_head_id, review stages, versions, decisions, revision requests and deadlines are not rewritten. The new assignment controls future initial submissions; existing resubmissions still go to their recorded responsible reviewer. Coauthors with a different active assignment block new submission with 409; unassigned coauthors remain allowed under existing membership rules.

Join attempts are limited to ten per authenticated student per ten-minute UTC window in `adviser_join_rate_limits`, including malformed/invalid codes. The limit persists across restarts and server instances; rejection returns 429 with `Retry-After: 600`. Database-generated unique keys and user/request locks protect concurrent joins and approvals; transient deadlocks are retried up to three attempts. Notifications and activity records are committed with successful state transitions so retries cannot duplicate them. Revoking/regenerating codes blocks new joins but does not silently cancel already pending requests.

Verification: `node --test tests/adviserAssignments.test.js` uses a uniquely named disposable MySQL database and real concurrent connections. It covers code lifecycle, different programs/departments, pending/approved/rejected states, ownership/role checks, simultaneous requests/approvals, notification deduplication, forged adviser IDs, missing approval, coauthor conflicts, Head reassignment/removal, stale acknowledgment, retained review/version records, persistent rate limits and sanitized database errors. The configured application's records are not used as test fixtures.

Backend file map for this feature:

- Created: `scripts/migrateAdviserAssignments.js`, `src/routes/adviserAssignmentRoutes.js`, `src/controllers/adviserAssignmentController.js`, `src/models/adviserAssignmentModel.js`, `src/validators/adviserAssignmentValidation.js`, `src/middleware/adviserJoinRateLimit.js`, `src/services/adviserAssignmentService.js`, `src/services/adviserAssignmentTransaction.js`, `src/services/adviserJoinCodeService.js`, `tests/adviserAssignments.test.js`.
- Modified: `src/server.js`, `src/controllers/manuscriptController.js`, `src/models/manuscriptModel.js`, `src/models/adviserDashboardModel.js`, `src/services/adviserAdviseeService.js`, `tests/studentManuscripts.test.js`, `tests/headWorkspace.test.js`, `package.json`, `.env.example`, `README.md`.
- Frontend file map and page integration details are in `../client/README.md`.

## File uploads and error handling

Multer uses memory storage, one PDF, 50 MB limit. Stored objects remain private. Existing upload and review mutations use database transactions. Unexpected new read errors reach the centralized server handler and do not expose database details in responses.

## Testing

Run `npm test` in backend. Install both backend and client dependencies first: the end-to-end test compiles the actual frontend service with the client's TypeScript dependency.

Tests need MySQL connectivity and permission to create/drop an isolated test database. They copy the existing table definitions into a uniquely named `rrms_student_test_<random>` database, populate fixtures there, and remove only that test database afterward. Existing records and schemas are untouched. JWTs are signed with a test-process secret; R2 is stubbed to avoid live object writes. Tests cover parameter validation, authentication, roles, membership/ownership, counts, filtering, sorting, pagination, private PDFs, empty datasets, draft editing/submission, read refresh, errors, existing adviser listing, and the frontend API service.

## Troubleshooting

- 401: sign in again; confirm JWT_SECRET is configured.
- 403: check role/account activity; co-authors cannot mutate the owner's drafts.
- 404: manuscript is absent, unauthorized, no longer a draft, or has no PDF.
- Database failure: check DB configuration, the existing schema, and MySQL availability.
- Test setup failure: the database user needs CREATE/DROP DATABASE permissions for the disposable test database.
- PDF failure: check R2 variables and the stored private object; no upload credentials are returned to the client.

## Adviser dashboard: GET /api/adviser/dashboard

Requires a valid bearer token with role adviser and a currently active adviser database account. Identity always comes from the verified token; supplied adviserId parameters do not change scope. No path parameters, query parameters or request body are required. Successful responses use private, no-store caching and the existing JSON envelope.

`data.summary` contains numeric pendingReviews, revisionRequests, revisionManuscripts, approvedManuscripts and assignedStudents. Counts and queue are read in one repeatable-read transaction:

- pendingReviews: manuscripts whose current adviser_id matches the signed-in adviser and whose status is under_adviser_review. This is exactly the existing reviewable queue/detail/action definition.
- revisionRequests: pending or overdue adviser-role request records issued by this adviser (requested_by) on manuscripts still assigned to them. Submitted/resolved requests, department-head requests and requests on reassigned manuscripts are excluded. This is a count of active requests, not distinct manuscripts.
- revisionManuscripts: manuscripts currently assigned to this adviser whose status is revision_required or department_head_revision_required.
- approvedManuscripts: distinct manuscript IDs with an approved adviser-role review decision by this adviser. Repeated approved versions count once. Recorded historical approvals remain counted even after forwarding, archival or reassignment; other reviewers' approvals do not count.
- assignedStudents: distinct active student users who are lead authors or manuscript members of any manuscript currently assigned to this adviser, across all manuscript statuses. The schema has no separate student/adviser assignment table; duplicate membership and lead-author appearances count once.

`data.manuscripts` is the full existing assigned under_adviser_review queue, sorted by the current review date then manuscript ID, oldest first. Fields: id, title, student_id, student_name, program_name, department_name, current_version, submitted_at, status, version_created_at, review_date, review_date_kind. No private file_url is returned. Latest version is the manuscript current_version pointer joined to manuscript_versions. Version 1 uses the recorded manuscript submitted_at and kind submitted; later versions use their recorded created_at and kind uploaded. The schema has no per-version resubmission timestamp, so uploads are labelled accurately rather than presented as submissions. Missing dates remain null. The reused GET /api/adviser/manuscripts query now also supplies version_created_at without removing or renaming existing fields or changing its order.

`data.recentlyApproved` lists up to 3 manuscripts still assigned to this adviser with status adviser_approved, under_department_head_review, approved or archived and an approved adviser-role review, newest approval first. Fields: id, title, status, current_version, student_name, approved_at (latest adviser approval time).

`data.recentActivity` lists up to 3 of the newest events on this adviser's manuscripts: submissions (kind submitted, actor_name is the lead student) and review decisions (kind approved, revision_required or rejected, actor_name is the reviewer). Fields: id, manuscript_id, title, kind, actor_name, occurred_at. Events without a date are omitted.

Empty-account response:
```json
{ "success": true, "data": { "summary": { "pendingReviews": 0, "revisionRequests": 0, "revisionManuscripts": 0, "approvedManuscripts": 0, "assignedStudents": 0 }, "manuscripts": [], "recentlyApproved": [], "recentActivity": [] } }
```

Errors: 401 missing/invalid/expired bearer token; 403 wrong role, inactive/missing adviser; 500 unexpected database errors through the existing central handler. Error example: `{ "success": false, "message": "An active adviser account is required." }`. No schema or existing review-action permissions changed.

Database integration tests exercise distinct approvals across versions, lead/member deduplication, inactive students, other-adviser requests/approvals/queue rows, reassignment, inactive adviser accounts, empty dashboards, cache headers, request identity and sanitized failures. Tests use the existing isolated database harness. Live verification uses only read-only queries against existing records.

Verification: all 15 backend database integration tests and all 46 client tests passed, alongside frontend build and lint. Independent read-only queries against the configured database matched every statistic and the pending queue for the active adviser: pendingReviews 1, revisionRequests 1, approvedManuscripts 1, assignedStudents 2. Existing database records were not modified; fixture writes were confined to the disposable test database. Browser visual checks remain unavailable.

## My Advisees: GET /api/adviser/advisees

Requires a valid adviser bearer token and an active adviser database account. No path/query parameters or request body. The signed token determines adviser identity; supplied adviserId parameters do not change scope. Responses use the existing success/data envelope with private, no-store caching.

`data` contains total (distinct students) and students. Each student has id, name, program_name, department_name, is_assigned and manuscripts. Current assignments include students without manuscripts (`manuscripts: []`). Historical manuscript authors remain accessible for existing review responsibilities and have `is_assigned: false` when no current assignment exists. Each manuscript has id, title, status, latest_version (nullable), author_role (lead or member), submitted_at (nullable), and adviser_approved_at (nullable; latest adviser approval review time). Program/department belong to that student; group authors are not assigned the lead author's program. No private file URLs or unrelated student fields are returned.

The service merges current approved assignments with active student lead/member associations on manuscripts whose adviser_id matches the authenticated adviser. EXISTS and identity grouping avoid duplicate students/manuscripts. Active-adviser validation and both reads share a repeatable-read transaction. Adviser Dashboard Assigned Students counts the same union. Assignment changes do not rewrite historical manuscript ownership.

Empty response: `{ "success": true, "data": { "total": 0, "students": [] } }`. Missing academic fields are null; manuscripts are arrays. Errors: 401 missing/invalid/expired token; 403 wrong role or missing/inactive adviser; 500 unexpected database failure through the central sanitized handler. Example error: `{ "success": false, "message": "An active adviser account is required." }`. Decision mutations retain their under_adviser_review restriction. Assigned revision_required manuscript details/current PDFs are also readable for deadline management.

Implementation uses adviserAdviseeModel for the association query and adviserAdviseeService for grouping, reusing dashboard snapshot/account checks. Tests verify group membership, multiple manuscripts, distinct students, inactive accounts, other-adviser associations, empty rosters, cache headers and database failures. Independent read-only live queries matched 2 legitimately assigned students and 2 manuscript associations for the active adviser.

## Adviser Review History

GET /api/adviser/reviews requires an active adviser account and the verified bearer identity. Query parameters: search (title, lead student or member-name substring, max 200 characters; SQL wildcard characters are literal), decision (all, approved, revision_required; default all), sort (newest or oldest; default newest), page (positive integer, default 1, max 1000000) and pageSize (1â€“50, default 10). No request body. Reads use a repeatable-read snapshot. Stable ordering uses COALESCE(reviewed_at, created_at) then review ID. Out-of-range pages clamp to the last page.

Response data is items plus pagination (page, pageSize, total, totalPages). Each item contains id (review ID), reviewed_version_id, manuscript_id (nullable), title (nullable), student_name (nullable), version_number (nullable), review_date, decision, remarks, file_name, version_created_at and can_access_pdf. Decision and version come from the review event and its version reference, never the current manuscript status. Supported completed adviser decisions are approved and revision_required; pending reviews are excluded. Separate versions and review IDs remain separate events. Left joins preserve own historical decisions even if manuscript/student/version metadata is missing; missing fields are null rather than fabricated. Names and titles are current associated metadata, as the schema has no historical snapshots of those fields.

GET /api/adviser/reviews/:id requires a positive safe integer review ID and the signed-in adviser as reviewer_id with reviewer_role adviser. It returns one item plus revisions: id, due_date (YYYY-MM-DD or null), status. Revision requests match reviewer, reviewed version, exact feedback and recorded review/request timestamp. Ambiguous or missing links are not assigned another version's deadline. Feedback is the stored review remarks. No additional comment table exists. Missing or another adviser's review returns 404.

GET /api/adviser/reviews/:id/file returns the actual reviewed PDF as an authenticated attachment with private, no-store caching only when existing PDF rules permit it: the manuscript must still be assigned to this adviser, under_adviser_review, and its current version must equal the reviewed version. Inaccessible old versions never fall back to the newest file. Ownership and access are rechecked before R2 access. No private file_url is returned in JSON. Storage failures use existing error handling.

All history routes are GET-only: past decisions cannot be edited here. Existing live review mutation endpoints remain unchanged. Common errors are 400 invalid query/review ID, 401 missing/invalid/expired token, 403 nonadviser/inactive adviser, 404 unavailable review or forbidden/missing PDF, and 500 unexpected sanitized failures. Example empty response: `{ "success": true, "data": { "items": [], "pagination": { "page": 1, "pageSize": 10, "total": 0, "totalPages": 0 } } }`.

Implementation separates history validators, model, service, controller and child routes under the existing adviser router; snapshot/account checks and R2 retrieval are reused. No schema changes or writes to existing history are introduced. Verification: frontend build and lint, 56 client tests and 20 database integration tests passed. Independent read-only live verification matched two completed review events for the active adviser; one had a missing manuscript relationship and remains visible with unavailable metadata and no PDF access. Fixture corruption tests are restricted to the disposable test database.

## Student revision resubmission

`POST /api/manuscripts/:id/revisions` creates a new version for an active revision request.

Authentication: bearer token; role student and active database account. The submitting student and every student listed in manuscript_members can resubmit an eligible revision. Path `:id` must be a positive safe decimal integer. There are no query parameters. Content-Type: multipart/form-data.

| Field | Validation |
|---|---|
| pdf | Required; one PDF with .pdf filename (at most 255 characters), %PDF- file signature, nonzero size and maximum 50 MB |
| revisionId | Required positive safe decimal integer; must identify the eligible current-version request |
| currentVersion | Required positive safe decimal integer; must match the manuscript pointer |
| response | Optional text, at most 10,000 characters; trimmed and stored as the new version's change_summary |

Success: HTTP 201, for example:

```json
{
  "success": true,
  "message": "Revision submitted successfully.",
  "data": { "manuscriptId": 12, "current_version": 2, "status": "under_adviser_review" }
}
```

Errors: 400 invalid input/PDF or upload limits; 401 missing/invalid/expired session; 403 wrong role or inactive student; 404 absent manuscript or non-owner; 409 no eligible request, stale version/request, missing active assigned reviewer, or missing prior adviser approval for a head request; 500 database/storage failure. Unexpected errors use the existing centralized handler and do not expose private storage or SQL details.

Eligibility requires revision_required (adviser) or department_head_revision_required (head), a pending/overdue request referencing the current version and the corresponding assigned active reviewer. Department-head requests also require a recorded prior approval from the assigned adviser. Expired deadlines prohibit resubmission and return 409 with "The revision deadline has passed. Please contact your reviewer to request an extension." Deadlines remain valid through the end of the stored day in Asia/Manila; legacy requests without a deadline retain eligibility. An overdue request with an extended, future deadline becomes eligible again. GET /api/manuscripts/:id now adds permissions.canResubmit (false after expiry) and permissions.revisionRequestId (active request ID, retained after expiry so the UI can explain the restriction), plus revision manuscript_version_id, requested_by and reviewer_name, and review reviewer_id.

The service locks the owned manuscript row before eligibility checks, upload and database mutation. Concurrent/repeated requests therefore create exactly one new version. New PDFs use unique private R2 object keys. A new manuscript_versions row gets MAX(version_number)+1, the actual uploader and optional response; earlier PDFs, reviews, members and the original submitted_at remain unchanged. Current-version active requests become resolved with resolved_at; every request and its feedback is retained. The manuscript pointer and status return to under_adviser_review or directly to under_department_head_review for head requests. No synthetic adviser approval is added to the new version.

Reviewer notifications and student activity records are created in the same transaction. Upload failures leave database state unchanged; database failures roll back changes and attempt deletion of the newly uploaded R2 object. Cleanup failures are logged for reconciliation. R2 credentials need DeleteObject permission for rollback cleanup. No schema changes or existing production record modifications are required.

Verification uses the existing disposable MySQL database and mocked R2 storage, covering adviser/head routing, overdue requests, preserved versions/feedback, subsequent revision cycles, dashboard refresh, role/owner/member protection, invalid PDFs, stale request/version protection, upload/database failure rollback, object cleanup and two simultaneous requests. Live R2 uploads require separately configured storage verification.

Revision verification: all 27 backend MySQL integration tests and all 60 client tests passed, along with frontend production build and ESLint. Existing database records were untouched; only the isolated fixture database received test writes. Browser interaction and live R2 uploads were not verified.

## Department Head integration

The registered /api/head routes use the existing JWT and role middleware. Every database operation verifies the current active Department Head account and its assigned department. Department ownership follows the submitting student's current users.department_id, consistent with the existing manuscript academic-data model. Student drafts are excluded from department reads, counts, reports and PDFs. All new responses use private, no-store caching. No tables, migrations, existing records, roles or Student/Adviser API contracts are replaced.

| Method | Full API path | Purpose |
|---|---|---|
| GET | /api/head/profile | Authenticated account and assigned department |
| GET | /api/head/dashboard | Department statistics, attention queue, adviser workload, recent activity and unread count |
| GET | /api/head/manuscripts | Paginated departmental manuscript records |
| GET | /api/head/manuscripts/:id | Members, metadata, versions, feedback, revisions, similarity metadata and review permission |
| GET | /api/head/manuscripts/:id/file | Current or exact historical version PDF |
| POST | /api/head/manuscripts/:id/abstract-summary | AI summary of the saved abstract (assigned head) |
| POST | /api/head/manuscripts/:id/approve | Record final approval of the current version |
| POST | /api/head/manuscripts/:id/request-revision | Record head feedback/deadline and return to the student |
| GET | /api/head/repository | Private approved/archived research with completed approval evidence |
| GET | /api/head/repository/:id | Read-only department research details |
| GET | /api/head/repository/:id/file | Authorized current or historical research PDF |
| GET | /api/head/analytics | Department research distributions, review metrics, adviser workload and repository usage |
| PATCH | /api/head/analytics/manuscripts/:id/domain | Record verified research-domain metadata for a submitted department manuscript |
| GET | /api/head/reports | Department research reporting aggregates |
| GET | /api/head/reports/export/pdf | Generate a filtered PDF report |
| GET | /api/head/reports/export/xlsx | Generate a filtered Excel workbook |
| GET | /api/head/notifications | Own accessible notifications, pagination and unread count |
| PATCH | /api/head/notifications/:id/read | Idempotently mark one own notification read |
| PATCH | /api/head/notifications/read-all | Idempotently mark all own accessible unread notifications read |

All paths require Bearer authentication and role department_head. Non-existent, inactive, wrong-role or department-unassigned database accounts cannot retrieve departmental data. IDs must be positive safe decimal integers. A supplied departmentId/headId never overrides authenticated scope. GETs and read-state PATCHes have no request body; the domain PATCH accepts the JSON body described below. Common errors are 400 invalid parameters, 401 token failure, 403 wrong role/inactive/unassigned account, 404 unauthorized or missing manuscript/notification/PDF, 409 invalid or stale review transitions and 500 unexpected sanitized database/storage/export errors.

### Lists, search, filters and details

GET /api/head/manuscripts accepts search (literal title substring, max 200 characters), status (all or a non-draft workflow status), programId (positive department-owned program ID), academicYear (consecutive YYYY-YYYY), from/to (valid YYYY-MM-DD inclusive submission-date range), year (1900â€“9999), page (default 1, max 1000000) and pageSize (default 10, max 50). Invalid types, repeated array parameters, unsupported status values and reversed/invalid date ranges return 400. SQL wildcard characters %, _ and ! are literal in search. Page numbers beyond the result range clamp to the last page. Sorting is stable by updated_at DESC, id DESC.

Response data contains items, pagination (page, pageSize, total, totalPages) and filters (scoped programs, observed statuses, recorded academicYears and research years). Members are fetched once for the page rather than per manuscript; the submitting student is included once when absent from membership. Listing includes manuscript metadata, latest filename and canReview permission. Details include stored-order members, actual version uploader names, version-specific review decisions, all revision requests and similarity report metadata. Private file_url, report storage URLs, unrelated user email addresses and credentials are omitted.

The existing student detail model accepts internal optional uploader/member-order switches for head reads; its default Student response remains unchanged. PDF endpoints accept optional versionId referencing an exact manuscript_versions.id belonging to the requested authorized manuscript. Without it they serve current_version. They recheck department access before R2 retrieval; historical files are never substituted with the latest file. Repository PDFs additionally require repository eligibility. Responses are authenticated attachments; no public storage URLs are issued.

### Dashboard and analytics definitions

Dashboard data contains department, summary, attention, adviserWorkload, activity and unreadCount. Each dashboard adviserWorkload row also has has_photo (load it from GET /api/head/advisers/:id/photo) and online (shared web/mobile presence); analytics and report workload rows do not include these fields. summary has:
- totalManuscripts: all department non-draft manuscripts, including rejected/approved/archived records.
- activeManuscripts: non-draft manuscripts excluding approved, archived and rejected.
- pendingFinalReviews: department manuscripts with status under_department_head_review.
- approvedManuscripts: current status approved; archivedManuscripts remains separate.
- revisionRequests: manuscripts with revision_required or department_head_revision_required.

The attention queue contains up to five pending final reviews and five head revision manuscripts. This is department oversight data; only the individually assigned head can decide a manuscript. Workload lists active department advisers, their scoped manuscript totals, pending adviser reviews and adviser-stage revision counts; capacity or a qualitative Moderate/High label is not inferred. Recent activity contains up to eight real manuscript activity_logs entries. Read counts use the same own-user/access predicate as notifications.

GET /api/head/analytics accepts the manuscript filter parameters above except pagination. The Analytics UI sends programId, academicYear, from and to. It returns department, summary, filters, byProgram, byYear (original submission year), byDepartment, byStatus, byKeyword, submissionTrend, approvalTrend, overview, byDomain, unclassified, adviserWorkload and usage. The legacy fields remain available for compatibility. Counts use a consistent read snapshot and a one-row-per-manuscript cohort; reviews, authors and versions cannot multiply totals. Every department program is represented, including zero counts. Invalid or missing program associations have an explicit label and never expose another department's program. Keyword groups remain keyword metadata, not domain classifications.

Analytics missingMetrics is empty; Reports retain their existing unsupported-metadata notices. Academic attribution reflects the lead student's current program/department; historical organizational snapshots are not available. No semester field exists, so semesters are not inferred.

#### Analytics setup and formulas (FR-10.1â€“FR-10.4)

Run `npm run migrate:analytics` before starting the updated server. The idempotent migration adds nullable `manuscripts.research_domain` (VARCHAR(150)) and an `activity_logs` composite index for usage lookup. It leaves existing records unclassified, adds no historical usage and changes no review/resubmission behavior. No dependencies or environment variables are added. Integration fixtures apply the migration only in their disposable test database.

`overview` contains totalManuscripts, approvalRate, revisionRate, averageReviewHours and timedReviews. Rates are numeric percentages or null when the denominator is zero. The denominator is all unique non-draft manuscripts matching the submission cohort, including pending and rejected records. Approval requires at least one recorded final department-head approval. Revision requires at least one revision decision or revision-request record, including requests resolved before final approval. Current status is a separate distribution; the UI merges submitted/under_adviser_review, adviser_approved/under_department_head_review and approved/archived, while displaying rejected records separately.

Review timing uses reviewed_at, never a guessed decision time. The actionable timestamp is submitted_at for version-one adviser reviews, version created_at for later adviser reviews, the same-version adviser approval for initial head review, or the upload time of a version immediately following a head-stage revision request. Missing starts, missing decision timestamps and negative durations are excluded, with timedReviews explaining the sample size. The mean weights recorded decisions, not manuscripts; it measures elapsed turnaround, not working hours.

Analytics adviserWorkload includes all advisers currently associated with the department, including inactive historical reviewers, and contains id, name, totalManuscripts (currently assigned unique manuscripts), pendingReviews (currently submitted/under_adviser_review), completedReviews (unique cohort manuscripts with a non-pending decision by this adviser), revisionRequests (unique cohort manuscripts returned for revision by this adviser) and nullable averageReviewHours. Revision requests count as completed decisions, with no performance penalty. Historical reviews are attributed to their actual reviewer even after reassignment. Other-department advisers are excluded.

All manuscript and review sections use from/to as an inclusive original-submission date range. Reviews include every decision for the selected cohort, irrespective of decision date. Usage intersects that same cohort with access-event dates in the same range; program and academic year apply to all sections. Missing academic years remain missing. Department scope is derived solely from the authenticated active Head; another department's program filter returns 400.

`byDomain` groups only recorded research_domain, using Not recorded for null/blank values. `unclassified` contains up to 50 matching manuscript IDs/titles for explicit metadata entry. `PATCH /api/head/analytics/manuscripts/:id/domain` requires an active authenticated department_head with an assigned department, a positive manuscript id and JSON `{ "researchDomain": "Energy systems" }`. Text must be at most 150 characters; blank text clears the field. The manuscript must be non-draft and in the Head's department. Success: `{ "success": true, "data": { "id": 12, "research_domain": "Energy systems" } }`. Errors: 400 invalid ID/body, 401 token failure, 403 role/account/department failure, 404 missing/draft/other-department manuscript, 500 sanitized database failure. No query parameters are used. Metadata updates retain workflow status, version, submission and updated_at timestamps. Titles and keywords are never classified automatically.

`usage` contains views, downloads, mostViewed, mostDownloaded and byMonth. Top lists contain at most five {id,label,count} records, ordered by count then manuscript id. Monthly rows contain {label: YYYY-MM, views, downloads}. Existing `activity_logs` stores repository_view and repository_download events. Successful authorized detail requests from the Head department repository and student/adviser institutional repository count as views, at most one per signed-in user/manuscript in a rolling 30-minute window. A manuscript-row lock deduplicates concurrent requests and frontend refreshes. List requests and private workflow detail/file requests do not count. An attachment transfer counts as a download only after its HTTP 200 response finishes; storage failures, stream errors and disconnected transfers do not count. This measures served PDF transfers, including preview fetches through the same attachment endpoint; repeated downloads served from the frontend's blob cache do not create additional server events. There are no anonymous/public repository API events or fabricated historical counts. Download tracking failures are logged without corrupting an already completed PDF response.

The new Analytics integration checks cover distinct counts with multiple versions/members, historical revision and final approval rates, exact actionable turnaround including head resubmission and invalid timestamps, program/academic-year/date intersection, empty cohorts, database failures, domain authorization/validation, concurrent view deduplication and successful/failed/aborted download tracking. The browser API envelope remains `{success:true,data:...}` with private/no-store caching.

### Final review and student revision return

POST /api/head/manuscripts/:id/approve requires JSON currentVersion (positive integer). Optional remarks is text up to 10000 characters; it is saved on the department head review (visible in student review history) and appended as "Remarks: â€¦" to the student's approval notification and to a new approval notification for the assigned adviser. POST /request-revision also requires nonblank remarks and a real dueDate in YYYY-MM-DD that is not before the current UTC calendar day.

Example request:
```json
{ "currentVersion": 2, "remarks": "Clarify the final analysis.", "dueDate": "2099-12-01" }
```

Success uses the existing envelope, for example:
```json
{ "success": true, "data": { "manuscriptId": 12, "current_version": 2, "status": "department_head_revision_required" } }
```

Only the assigned active head in the manuscript's department may decide under_department_head_review. Existing adviser approval from the assigned adviser must be recorded on this or an earlier version. The manuscript row is locked before checking the current version, workflow status and any prior completed head decision. Separate versions remain separate events. Concurrent requests cannot create duplicate decisions or notifications.

Approval inserts a new head review event, updates the current version status and manuscript status to approved, records approved_at, resolves any active current-version requests, and writes student/head notifications plus activity atomically. Revision inserts the head decision and a linked pending revision_requests record, sets manuscript status department_head_revision_required and current version status revision_required, notifies the lead student/head, and records activity. Multi-table failures roll back the entire decision.

Student resubmission continues to use POST /api/manuscripts/:id/revisions. It creates a new version, resolves requests and returns head-stage revisions directly to under_department_head_review without a new adviser decision. Its requester must still be the active assigned head in the student's department. Existing adviser forwarding now selects an active head from the student's department even if a stale cross-department head ID was stored. Forwarding and resubmission notifications already exist and remain transactional; no duplicate notification generator is added.

### Department Research Repository

GET /api/head/repository lists eligible research from the signed-in head's department using manuscripts, manuscript_versions, members and review records. This department scope describes the head's view, not an exclusive audience for the research. Eligible metadata and abstracts are available through the public catalog; signed-in students and advisers can browse eligible research across departments. PDFs require authorized institutional access. Eligibility requires current status approved or archived, a recorded approval by the assigned head on the current version and recorded approval by the assigned adviser on this or an earlier version. Pending reviews, revisions, rejected manuscripts, drafts and unverified legacy approval statuses are excluded.

Repository search matches title, lead/member author names or keywords. Other filters and pagination follow the list endpoint; status supports only all, approved and archived. research_year is the year of approved_at, falling back to archived_at then submitted_at. It is not labelled publication year. Details return repositoryAccess Institutional and publicationStatus null because publication metadata is not recorded. Repository details are read-only. The general approved dashboard count can exceed eligible repository records when legacy status rows lack review evidence.

### Reports and exports

The Reports workspace implements SRS FR-11.1â€“FR-11.3 using the existing authenticated report and export endpoints. Five UI types are supported: output, accreditation, workload, review and usage. Legacy all/status/approved/program API types remain accepted. Every endpoint requires a Bearer JWT and an active department_head with an assigned department; department scope always follows that account and the lead student's current department. No new database migration, workflow change, application dependency or environment variable is required. The Analytics migration must already have supplied research_domain.

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| GET | /api/head/reports | Generate a database snapshot or retrieve a page of its preview | Active assigned Department Head |
| GET | /api/head/reports/export/pdf | Export all rows of a selected generated snapshot as an institutional PDF | Same Head and current department scope |
| GET | /api/head/reports/export/xlsx | Export all rows of a selected generated snapshot as XLSX | Same Head and current department scope |

These GETs have no request body or path identifiers. Query parameters: type (defaults to accreditation); period (all/current_year/previous_year/custom, default all); programId (positive department-owned program ID); academicYear (consecutive YYYY-YYYY); from/to (valid inclusive YYYY-MM-DD submission dates); page (positive integer, default 1, maximum 1000000); pageSize (1â€“50, default 25); optional reportId (32 lowercase hex characters) to paginate/export an existing report. Legacy search/status/year filters remain supported under the existing validation rules. Current/previous calendar-year periods resolve in Asia/Manila on the server and reject conflicting custom dates. Custom period requires both dates. There is no semester field or selectable foreign department. Usage additionally intersects access-event dates with the same date range.

Without reportId, a GET generates a consistent MySQL read snapshot. With reportId, it reads that same snapshot and verifies its owning Head, current department and original filter values. If an included manuscript no longer belongs to the authorized cohort, the report must be regenerated. Snapshots expire after 15 minutes, are held in process memory and are capped at three per Head and fifty globally; server restarts or eviction require regeneration. Newly inserted records and title/review/count changes do not silently change a generated export. Preview pagination never limits exported records. All returned scope/summary/distribution fields remain compatible with the previous report response; items and detailTable hold only the current preview page.

Success uses `{ "success": true, "data": { "reportId": "<32 lowercase hex characters>", "reportType": "output", "reportTitle": "Research Output Report", "periodLabel": "2026-01-01 to 2026-12-31", "department": { "id": 1, "name": "Assigned department" }, "generatedAt": "<ISO timestamp>", "appliedFilters": {}, "metrics": [], "detailTable": { "title": "Supporting manuscripts", "columns": [], "rows": [] }, "secondaryTables": [], "items": [], "pagination": { "page": 1, "pageSize": 25, "total": 0, "totalPages": 0 } } }`. The example shows response structure, not placeholder report records. Table columns contain key, label, width and format; rows contain id and cells with real string/number/null values. Legacy summary, filters, approvedByProgram and Analytics-derived fields are also returned.

Output/accreditation summaries include total non-draft manuscripts and current approved plus archived manuscripts, distributions by department program, original submission year, recorded academic year and recorded domain, and the full supporting manuscript list (title, deduplicated authors, adviser, program, submission date, current status, academic year and domain). Accreditation includes Eastern Visayas State University, Ormoc Campus, department, reporting period and generation date. No compliance scores, signatures or approval statements are inferred. Missing metadata remains Not recorded.

Workload reuses Analytics' unique assigned/pending/completed/revision counts and nullable actionable-review elapsed hours for department-associated advisers. Review reports use actual current stage/status, the number of revision_requests rows, latest non-pending review decision and final approval date only for currently approved/archived manuscripts. Usage reports contain only manuscripts with recorded views/downloads in scope, counts/totals and the five most accessed manuscripts (views plus downloads, tied by id); historical usage is not reconstructed. Calendar date fields are selected as YYYY-MM-DD in SQL to avoid timezone shifts.

PDFKit exports landscape A4 documents with an EVSU heading, campus/department, report title, period, selected program/academic year, generation timestamp, relevant statistics and complete tables. Wrapped cell text, repeated table headers, split oversized rows and Page X of Y footers support long titles and multi-page output. ExcelJS exports Report scope, Summary, applicable distribution sheets and a complete detail sheet, with frozen headers, filter rows, wrapped text, readable widths, real numeric cells and Excel date cells. Text is always stored as text, including formula-like manuscript titles. Responses use authenticated attachments and private/no-store caching; content types are application/pdf and the standard XLSX MIME type.

Errors use `{success:false,message:...}`: 400 invalid type/period/date/filter/identifier; 401 JWT failure; 403 wrong role, inactive/unassigned Head or changed Head department; 409 changed snapshot filters or manuscript cohort; 410 expired, missing, evicted or another Head's report; 500 sanitized database/export failure. Unsupported export format returns 400. Exporting with reportId and the exact original parameters guarantees preview/export consistency; callers without reportId may still export a freshly generated dataset for backward compatibility.

Verification covers all five types against isolated MySQL fixtures, unique authors/manuscripts, exact calendar dates, custom/program/academic-year filters, presets, invalid and empty queries, pagination versus complete exports, cached-data consistency after source edits, cross-Head/cross-department restrictions and sanitized SQL failures. XLSX files are loaded back and compared with preview statistics and full row totals. Long-title PDF fixtures are rendered with a temporary PDF.js/canvas QA tool and checked for repeated institutional/table headers, page counts and text outside page boundaries. Application runtime dependencies remain PDFKit and ExcelJS.

### Notifications

GET /api/head/notifications accepts state (all/unread/read), page and pageSize with the same pagination bounds. Response data includes items (id, event_id, manuscript_id, title, description, type, is_read, created_at), pagination and unreadCount. Notification ownership is always notifications.user_id = authenticated head. Notices referencing manuscripts outside the current department or student drafts are hidden, including stale old notifications; null-manuscript personal notices remain visible.

PATCH /api/head/notifications/:id/read and /read-all update only owned accessible unread rows. Marking a read notification again returns updated 0. Responses contain updated and unreadCount. Reading the list does not mark records read. Forwarding, head-requested resubmission, final approval and head revision decisions produce transactional event notifications. Repeat or concurrent workflow requests cannot generate the same event twice.

### Verification and remaining metadata gaps

Tests use a separate randomly named rrms_head_test database cloned from the configured schema; fixture writes are isolated and that disposable database alone is removed afterward. Existing source records and schemas are preserved. The integration suite verifies the complete submission/adviser/head/revision/new-version/final-approval workflow, department and reviewer assignment isolation, real aggregates, SQL search/filter/pagination, private repository eligibility, historical PDF selection, notification state mutations, concurrent approval deduplication, full rollback and actual frontend service requests. XLSX files are loaded back through ExcelJS; PDF signatures and EOF markers are verified. R2 is stubbed in integration tests to avoid live object writes.

Earlier workspace verification matched the active head's department dashboard: 1 active manuscript, 1 pending final review and 0 approved manuscripts. That original workspace implementation required no migration. The Analytics extension now adds nullable domain metadata and a usage index through migrate:analytics, while public publication policy, a controlled domain taxonomy, adviser capacity and accreditation-compliance evidence remain unsupported.

Final verification: all 38 backend tests and 73 client tests passed; the client production build and lint checks passed. Browser visual verification was unavailable because no browser session was provided. Live R2 PDF delivery was not exercised; authenticated file authorization and exact-version selection were verified with stubbed storage.

## Student institutional research repository

Active signed-in students and advisers may browse approved/archived research across departments under the explicitly authorized institutional access policy. This is not public publication. Eligibility reuses repositoryEligibility: status is approved/archived, the assigned department head approved the current version, and the assigned adviser approved a version no later than the current one. The Head repository keeps its existing department restriction. Student manuscript ownership endpoints are unchanged. No database migration, production record write or new dependency is required.

| Method | Endpoint | Description | Authentication / role |
|---|---|---|---|
| GET | /api/student/repository | SQL-backed searchable repository with totals, pagination and filter options | Bearer JWT; active student or adviser |
| GET | /api/student/repository/:id | Read-only metadata, authors and current approved version information | Bearer JWT; active student or adviser; eligible manuscript |
| GET | /api/student/repository/:id/file | Stream current eligible manuscript PDF from private R2 | Bearer JWT; active student or adviser; eligible manuscript |

List query parameters: search (optional string, max 200 characters), program and department (optional exact name strings, max 200), year (optional integer 1900ï¿½9999), access (empty or Institutional), domain (must be empty, since the database has no separate taxonomy), page (positive integer, default 1, max 1000000), pageSize (positive integer 1ï¿½50, default 20). Each whitespace-separated search term must match title, keywords, abstract, lead/member name, program or department. SQL LIKE special characters are escaped. Filters intersect and choices are derived from the complete eligible collection, independent of the current page/search. Results sort by manuscript updated_at then ID descending; pages beyond the result range are clamped. Research year is YEAR(COALESCE(approved_at, archived_at)), not a publication year.

Detail and file path id must be a positive integer. No request body is used. Unknown/private/ineligible manuscripts return 404. The file route accepts no version selector and streams only the current approved version, rechecking eligibility before storage access. Responses use Cache-Control: private, no-store; storage URLs are never returned.

List response shape: `{ "success": true, "data": { "items": [], "pagination": { "page": 1, "pageSize": 20, "total": 0, "totalPages": 0 }, "filters": { "program": [], "department": [], "year": [], "domain": [], "access": [] } } }`. Eligible rows contain string id, title, abstract, keywords array, manuscript_status, current_version, approved_at, archived_at, year, program, department, adviser, file_name, version_created_at, status (Restricted), domain (null), authors (names), and members (id, first_name, last_name, is_lead). Missing academic/file metadata is nullable. The manuscript lead is retained even when missing from manuscript_members; identities are deduplicated. Detail returns the same record inside `{ "success": true, "data": record }`; file returns application/pdf with an encoded attachment filename. Private review remarks, emails and similarity reports are not exposed.

Errors: 400 invalid filters/ID; 401 missing or invalid JWT; 403 wrong role or inactive/missing student account; 404 unavailable research/PDF; 500 unexpected database/storage failure, sanitized by the existing global error handler. Error response format is `{ "success": false, "message": "..." }`.

Implementation follows studentRepositoryRoutes ? studentRepositoryController ? studentRepositoryService ? studentRepositoryModel, using the existing MySQL repeatable-read snapshot helper and R2 object loader. Test fixtures live only in the disposable integration database; the suite verifies cross-department access, membership, real filter/count/page results, incomplete review exclusion, unauthenticated/wrong-role/inactive rejection, SQL failures and actual frontend service calls. R2 is stubbed in tests. Live read-only verification returned one eligible research record, two members and HTTP 200 application/pdf from the authenticated R2 file endpoint. All 41 backend tests and 85 client tests passed; client build and lint passed. Browser visual verification was not performed.

Adviser repository access uses these same three institutional endpoints and eligibility checks. Other roles and inactive accounts remain rejected on every read. Student manuscript ownership endpoints remain student-only.

## Student and Adviser Notifications

Bearer-authenticated students and advisers use GET /api/notifications?state=all|unread|read&page=1&pageSize=10, PATCH /api/notifications/read-all and PATCH /api/notifications/:id/read. Read responses return items (id, event_id, manuscript_id, title, description, created_at, is_read, manuscript_title), unreadCount and pagination. Mutations return {success:true,data:{updated:number}} and are idempotent. State, positive IDs and pagination are validated (pageSize up to 50). Only active accounts may access notifications addressed to their user ID; manuscript notifications also require current student authorship/membership or adviser assignment. Account notices require only recipient ownership. Wrong roles/inactive accounts return 403, invalid input 400, unavailable/other-user notices 404. Reads and mutations run in transactions and do not change the schema or existing Head endpoints. Only stored notification rows are shown, rather than inferred dashboard activity.

Adviser assignment toast (students only): each active student_adviser_assignments row has one notification linked by notifications.adviser_assignment_id (unique). POST /api/notifications/adviser-assignment-toast/claim returns null, or {id, claimToken, title, adviserName, department} for the current assignment's notice when it has not been displayed. A claim is leased for 60 seconds and claims are serialized per student, so simultaneous logins receive it at most once. After showing the toast, PATCH /api/notifications/:id/displayed with {claimToken} sets displayed_at and returns {updated}; it does not change is_read. Invalid tokens return 400 and unknown claims 404. A new assignment (approval or Department Head reassignment) creates a new notice, so it is shown once again. Schema: npm run migrate:assignment-notifications (also run on server start) adds adviser_assignment_id, displayed_at, toast_claim_token and toast_claim_until.

## Profile photos

Run `npm run migrate:profile-photos` once to add the nullable `users.profile_photo_key` and `users.profile_photo_updated_at` columns (additive and idempotent). Photos use the existing Cloudflare R2 bucket and `R2_*` variables, stored as private objects under `profile-photos/<userId>/<uuid>.<ext>`.

- `GET /api/profile/photo` streams the signed-in user's photo (`404` when none) with `Cache-Control: private, no-store`.
- `PUT /api/profile/photo` accepts one multipart `photo` field up to 2 MB. JPEG, PNG and WebP are detected from file signatures, not names or MIME types. The previous object is deleted after the database points at the new one.
- `DELETE /api/profile/photo` clears the key and deletes the object.

All three require a valid token and an active account; users can only read or change their own photo. Covered by `tests/profilePhotos.test.js`.

## Online presence

`users.is_active` continues to mean account activation/administrative access. Login, logout and heartbeats never change it. Online status is derived from the shared MySQL `user_presence_sessions` table: an active, approved account is online while at least one unrevoked session has an unexpired JWT and a heartbeat within the last 120 seconds. No stored boolean or periodic offline-status update is needed, so expired/disconnected sessions become offline even when every app is closed.

Run `npm run migrate:presence` in `backend/` using the existing MySQL environment configuration, or restart the server (the migration runs before listening). This additive, repeatable migration retains the legacy nullable `users.last_seen_at` column, but no longer uses it to decide presence. It adds `user_presence_sessions`: token_hash (SHA-256 primary key; raw JWTs are never stored), user_id (FK users.id), UTC expires_at, UTC last_seen_at and nullable revoked_at, with user/status/time and expiry indexes. Existing account activation and approval values are preserved.

Successful `POST /api/auth/login` and `POST /api/auth/login/verify-code` issue distinct one-hour JWTs with random jti values and open their presence session before responding. Requesting a login code creates no session. Managed JWTs are checked against their stored session on authenticated API requests; a revoked/expired session cannot access protected routes or revive itself through an in-flight heartbeat. Existing JWTs without jti may join presence at their first authenticated heartbeat without forcing a sign-in at deployment. Their original authentication semantics remain until expiry; offline creates a tombstone so they cannot resume presence after logout.

| Method | Endpoint | Request | Access / result |
|---|---|---|---|
| POST | /api/presence/heartbeat | No body, path or query parameters | Bearer JWT, all account roles; refresh only the caller's token session |
| POST | /api/presence/offline | No body, path or query parameters | Bearer JWT, all account roles; revoke only the caller's token session |
| GET | /api/presence/me | No body, path or query parameters | Bearer JWT, all account roles; read caller's aggregate presence without renewing it |

All responses set `Cache-Control: private, no-store`. Success (200): `{"success":true,"data":{"online":true,"activeSessions":2}}`. Logging out of web while mobile is present returns online true and activeSessions 1. Logging out of the last present session returns online false and activeSessions 0. Session/user IDs and expiry values supplied by a caller are ignored; identity and expiry always come from the verified JWT. Errors: 401 missing/invalid/expired/revoked token, missing token expiry, or heartbeat for an unavailable account; existing adviser approval/account guards can return 403; 500 sanitized database error. Repeating logout with a managed token returns 401 because it has already been revoked; it never affects other sessions.

Web and mobile send heartbeats every 60 seconds. Repeat heartbeats for the same token write a newer timestamp at most once per 30 seconds. Browser tabs sharing localStorage share the same token/session; storage events synchronize logout, and closing one tab only stops its loop, allowing other tabs/devices to keep the user online. Web resumes on visibility changes; mobile checks in on foreground resume and pauses while inactive/backgrounded. App closure, force-close, lost connectivity and failed logout delivery lapse after the 120-second timeout. JWT expiry overrides even a fresh heartbeat immediately. Backgrounded or browser-suspended clients can therefore show offline while their login remains restorable; a valid foreground heartbeat brings them online again.

The existing `assignment.adviser_online` field now uses the same aggregate session query, so mobile activity updates the web adviser indicator. `GET /api/presence/me` and the mobile presence API expose the same state for the current user. Existing access-status labels and UI layout are retained. Server cleanup runs hourly and deletes at most 500 rows whose JWTs expired over a day ago; logout tombstones survive token expiry, preventing heartbeat/logout races from recreating a session.

Tests: `node --test tests/presence.test.js tests/adviserAssignments.test.js tests/loginCode.test.js tests/emailVerification.test.js` exercises real MySQL disposable fixtures, password/code login, simultaneous sessions, independent logout, token expiry, stale heartbeats, reconnection, authorization, SQL errors, UTC timestamps, migration idempotence and bounded cleanup. Web lifecycle checks are in `client/tests/presence.test.cjs`; mobile lifecycle/context checks run with `npm run test:presence` from mobile. These simulate browser/app lifecycle events; they do not replace physical device or browser interaction testing.


## Public discovery catalog

The final-approved manuscript metadata catalog is now public under the authorized discovery policy. Earlier references to approval granting no public access are superseded for card metadata. Full PDFs and existing institutional and department repository routes retain their authentication requirements.

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | /api/public/repository | Database-backed research cards | None |

No path parameters, query parameters or body are used. Returns { success: true, data: [...] }, with only id, title, authors (every member, lead first, or a historical record's original authors), adviser (display name only, from the assigned adviser or a historical record's adviser name; null when not recorded), year, department, program, abstract, keywords, historical and addedAt. Student submissions require approved/archived status, assigned head approval of the current version and assigned adviser approval of that or an earlier version. Historical imports require archived status (legacy repository_verified is also supported) and publication authorization/date. Like student manuscripts, only metadata is public; PDFs require institutional sign-in. Institutional-only imports are excluded. Files, storage URLs, member IDs, reviewer remarks, similarity reports and emails are excluded. Cache-Control is no-store; database failures return sanitized 500 responses. Empty catalogs return an empty array. Queries share a repeatable-read snapshot. No schema change or production-record write is needed. QR verification supports persisted student approval identifiers and historical provenance identifiers.

### Student academic profile

Public registration now requires numeric positive integer department_id and program_id, in addition to the existing name/email/password fields. The program must belong to the selected department; invalid selections return 400. Registration persists both IDs in the existing users columns; no schema change is needed.

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | /api/auth/academic-options | Department and program choices | Public |
| PATCH | /api/auth/me/academic | Update own student department/program | Bearer token; active student |

GET has no body or parameters and returns {success:true,data:{departments:[{id,name}],programs:[{id,department_id,name,code}]}}. PATCH has no query/path parameters and accepts {"department_id":1,"program_id":2}; validates positive integer IDs and program ownership; returns {success:true,message:"Academic information updated."}. Missing/invalid authentication returns 401; inactive/non-student accounts return 403; invalid IDs or mismatched selections return 400; database errors return sanitized 500. Updates use a transaction and affect only the authenticated account. Adviser assignments are retained and their existing department compatibility checks still apply.

## Automatic QR generation on final Department Head approval

POST /api/head/manuscripts/:id/approve retains Bearer authentication, active Department Head/department/assignment checks, positive manuscript ID, and JSON {"currentVersion":2,"remarks":"optional"}. No query parameters. Only an awaiting current version with recorded adviser approval may be approved. Final approval now calls manuscriptVerificationService.generateForApprovedVersion in the same transaction as the exact-version Head review, approved status, approval timestamp and notifications. Revision requests and adviser approvals do not create QR records.

A successful response adds data.verification: {manuscript_version_id,verification_id,verification_url} to the existing {manuscriptId,current_version,status} result. The URL is PUBLIC_APP_ORIGIN + /verify?code=UUID. The existing qrcode library produces an SVG stored in manuscript_verifications.qr_svg; no PDF is embedded, rewritten, uploaded or replaced. The version foreign key, version primary key and unique UUID keep the record associated with one approved version. The service reuses an existing version record; replaying the approval endpoint still returns the existing 409 workflow conflict. Concurrent approvals retain the manuscript row lock.

Configure PUBLIC_APP_ORIGIN as the frontend HTTP(S) origin (for local Vite development: http://localhost:5173; use the actual externally reachable origin in deployment). Credentials, paths, queries and fragments are rejected. A missing/invalid origin returns 503 and rolls back approval. QR encoding/database errors return the existing sanitized 500 and roll back review, statuses, notifications and verification together. Existing 401/403/404/409 approval errors remain unchanged. There is no success response if the QR transaction fails.

Run npm run migrate:manuscript-verifications; it also runs before the server starts listening. The idempotent migration creates the table when absent, adds nullable qr_svg to existing tables, and makes the legacy qr_object_key, verified_pdf_object_key and placement columns nullable. Existing rows, identifiers, keys, constraints and PDFs are preserved. This step does not backfill previously approved manuscripts.

Automatic generation and persistence are connected to the public verification API. Student QR viewing is available from manuscript details; Department Head QR visibility and dashboard generation states remain separate outstanding work.

Validation: node --test tests/manuscriptVerification.test.js tests/headWorkspace.test.js. Unit cases cover generation, version eligibility, record reuse, invalid configuration and encoding/database failures. MySQL integration cases use a disposable database and cover exact revised-version association, independent-connection persistence, parallel approvals, migration repetition, role/assignment/stale-version restrictions and rollback on encoder, configuration and later-write failures. No real manuscripts are approved by these tests.

## Public student QR verification

### Background final approval

Mobile opts into background processing on the existing `POST /api/head/manuscripts/:id/approve` endpoint with `Prefer: respond-async`. Bearer authentication, the active Department Head account, department scope, assigned Head, exact `currentVersion`, required adviser approval and optional remarks validation still apply. The request durably saves a unique job for that manuscript version and returns HTTP 202 `{ "success": true, "data": { "jobId": 1, "status": "queued", "current_version": 1 } }`, with `Preference-Applied: respond-async` and private/no-store headers. A duplicate queued/processing request returns its existing job; completed requests return HTTP 200 with `status: "completed"`. Failed jobs may be explicitly retried using the same job ID. Requests without this header retain synchronous behavior, including existing web clients. Revision requests retain their existing workflow; queued final approval prevents competing decisions.

The idempotent `scripts/migrateApprovalJobs.js` migration creates `manuscript_approval_jobs` (unique version, Head, remarks, queue state, safe failure message and timestamps). It runs before server startup; it can also be run using `npm run migrate:approval-jobs`. The database queue is polled every two seconds, one job at a time per backend process, with database row claims supporting multiple instances. Queued work survives restart. A processing claim abandoned by a crashed process is recoverable after ten minutes. The existing approval transaction rechecks permissions/version/review evidence and commits job completion together with the verified PDF reference, review, manuscript approval and notifications. PDF editing/rendering runs in a worker thread with a three-minute processing limit; downloads, upload and readback are bounded separately. Closing the mobile app does not cancel the job. The backend must remain running to process queued work.

The existing Head list/detail GET endpoints add `approval_processing` for the current version and disable `permissions.canReview` while queued/processing. No new status endpoint is needed: existing foreground polling reads these fields and the final approved/revision status. Manuscript status remains under final review until its approved PDF has passed validation and storage verification. Success uses the existing approval notifications; failure rolls back approval and creates a `Manuscript approval needs attention` notification for the requesting Head. Initial authorization/validation failures return existing 400/401/403/404/409 errors; queue/database failures use sanitized 500 responses. Failed processing never publishes an incomplete approved PDF.

Restart the backend and reload/update mobile together to enable background approval. Coverage in `tests/headWorkspace.test.js` includes durable acknowledgements before generation, concurrent-request deduplication, acknowledgement while the manuscript row is locked, access restrictions, completion/checksum persistence, rollback/failure notifications, explicit retry and stale-claim recovery. The PDF tests additionally exercise the worker-thread output and storage readback checks.

Final Department Head approval now creates a separate QR-embedded approved PDF in the same approval transaction. The existing unique `/verify?code=UUID` URL and saved QR SVG are reused. The first page receives a 112 pt QR (four-module quiet zone, error correction M) at the visual bottom-right, with `Scan to Verify Manuscript` below it. Page rotation and crop-box coordinates are respected; original page sizes, content streams, images and resolution are retained. The original uploaded object and `manuscript_versions.document_sha256` remain the source of record. A missing legacy source hash is populated from the original bytes, never from the approved copy.

The additive, idempotent `migrate:manuscript-verifications` migration (also run before startup) adds nullable `manuscript_verifications.verified_pdf_sha256`; the existing `verified_pdf_object_key` and `placement='cover'` store the approved artifact identity. Install dependencies with `npm ci` and restart the backend. `pdf-lib` edits PDFs; required `@napi-rs/canvas` and existing PDF.js render only the placement area for collision checks. No client configuration or app rebuild is required: web and mobile already use the authenticated file endpoints. `PUBLIC_APP_ORIGIN` must identify the publicly reachable web frontend serving `/verify`, with no login requirement.

Approval fails with HTTP 422 when the bottom-right area contains visible text, images, drawings, annotations or signatures, the page is too small, the PDF cannot be processed safely, or a checksum fails. Reserve a blank 118 x 132 pt area, 15 pt from the front page's bottom and right edges. Content is never moved, shrunk, or covered to make space. The renderer checks the area before writing; QR generation does not rasterize the manuscript. An unreadable/encrypted PDF must be replaced before approval. Storage/SQL failures roll back approval, review, QR metadata and notifications. Uploaded approved bytes are read back and hashed before the transaction commits. Unreferenced private artifact objects can remain after a failed transaction; they are never selected for delivery. They may be removed by storage maintenance after confirming there is no database reference.

Authorized student manuscript, institutional repository, Department Head and administrator PDF endpoints select the saved approved copy after their existing access checks. Administrator downloads select the current version. ETags use the approved object's identity and checksum, so cached original previews are invalidated after approval. Approved downloads are fully read, size-limited, and SHA-256 checked before response streaming. Draft/pending/rejected/revision states keep their original PDF paths; historical imports retain their existing provenance flow. Original PDFs remain available to existing analysis and preservation services. Legacy approvals without an embedded artifact are not automatically rewritten or backfilled.

The manuscript row lock and existing final-decision conflict prevent concurrent/retried approvals from producing duplicate overlays. Existing completed artifact records are reused; generation always starts from the original object. Verification metadata remains anonymous and does not disclose PDF storage locations. The verification page confirms the recorded approval/version; it does not authenticate arbitrary copies presented outside this repository.

Validation: `node --test tests/approvedPdf.test.js tests/manuscriptVerification.test.js` covers decoding QR data from rendered output, page sizes/text, rotation, content collisions, invalid PDFs, source/approved checksums, storage failures, approved delivery and verification reuse. `tests/headWorkspace.test.js` additionally covers real disposable-database approval/revision/concurrency, rollback and approved file/ETag delivery through the shared web/mobile endpoints. Its existing catalog, verification metadata/provenance and registration assertions currently have four unrelated failures; do not interpret the complete suite as passing.

GET /api/repository/verify/:code now uses publicVerificationController -> publicVerificationService -> publicVerificationModel. It remains anonymous, uses Cache-Control: no-store, accepts no body or query parameters, and validates the path code as a UUID (case-insensitive). The URL encoded at approval, /verify?code=UUID on the frontend, calls this endpoint without a token.

Student results require an existing manuscript_verifications row bound to the current approved manuscript version, approved/archived student manuscript status, a non-null manuscript approval date, an approved review by the assigned Department Head on that exact version with a recorded review date, and the existing assigned-adviser approval evidence. This follows the existing final-approved public metadata policy. Authors and approval metadata are read within one repeatable-read snapshot. The approval date returned is the matching Head review timestamp.

Success: {success:true,data:{source_type:"student_submission",title,authors:["Author name"],verification_id,approval_status:"approved",approved_at,version_number,verification_scope:"Department Head approval of the identified manuscript version."}}. No internal author/manuscript IDs, emails, remarks, analysis reports, QR SVG, PDF or storage keys/URLs are exposed. Missing, malformed, stale, unapproved or withdrawn records return 404 with Verification record not found.; unexpected database errors return the existing sanitized 500. An archive can still verify while its current approved version and review evidence remain valid. Unknown student codes fall back to the existing authorized/verified/published historical provenance lookup; its response remains unchanged and explicitly disclaims academic approval.

Tests: node --test tests/headWorkspace.test.js tests/manuscriptVerification.test.js. Disposable-database tests exercise anonymous verification of a generated revised-version QR, metadata allowlisting, uppercase/unknown/malformed codes, archived records, stale versions, rejected/pending states, missing approval timestamps or Head decisions, historical publication permission, and sanitized database failures. No application data is changed by these tests. Previously approved manuscripts without verification records are not backfilled.

## Student View QR Code

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | /api/manuscripts/:id/qr | Retrieve the persisted current approved-version QR | Bearer; active student who submitted or is a manuscript member |

Path id must be a positive safe manuscript integer. No query parameters or request body. The existing student role middleware and active-account check apply; manuscript ownership/membership is enforced in SQL within a repeatable-read snapshot. Requires a stored nonempty QR SVG, approved current version, approved/archived manuscript status, a recorded approval date, exact-version approval by the assigned Department Head with a review timestamp, and the existing adviser approval evidence.

Success: {success:true,data:{verification_id,verification_url,qr_svg,version_number}}. Cache-Control: private, no-store. Missing/expired token returns 401, wrong role or inactive account 403, malformed ID 400, unavailable/unapproved/stale/missing-record or unrelated manuscript 404, and unexpected database failure a sanitized 500. No file keys, original PDF, email addresses or private reviews are returned. This read never generates or replaces a QR record and does not backfill legacy approvals.

Student manuscript details expose View QR Code for approved/archived manuscripts. Loading the modal requests the saved SVG and public verification URL; missing legacy records show an unavailable message rather than a false pending/success state. The service follows studentManuscriptController -> studentManuscriptService -> studentManuscriptModel. Tests in headWorkspace.test.js cover the submitting student and coauthor, unauthorized/anonymous/inactive roles, unrelated students, invalid and stale manuscripts, missing records, saved-image reuse and sanitized SQL errors.

## Duplicate manuscript submission prevention

The existing POST /api/manuscripts final-submission endpoint now validates duplicates before uploading a PDF or writing manuscript/member records. Bearer authentication, active-student, primary-author identity, academic assignments and adviser/coauthor checks remain required. POST /api/manuscripts/drafts may retain matching work-in-progress; duplicate checks run again when a draft is finally submitted. A saved draft without a replacement PDF uses its stored version-1 SHA-256 fingerprint and checks for concurrent file changes.

Rules:
- Exact byte-identical PDF in any version of a previously submitted student manuscript or verified historical import: confirmed duplicate, even if the submitted title or author list differs.
- Equal normalized title plus at least one overlapping student account ID (including the existing owner and stored manuscript members): confirmed duplicate even when PDF bytes have changed. Names and adviser identity never grant membership or establish author overlap.
- Title normalization uses Unicode NFKC, lowercase, apostrophe removal, punctuation/symbol-to-space conversion, collapsed whitespace and trim. Existing titles are normalized at lookup, so legacy titles need no data rewrite.
- Equal title with distinct authors, or titles with at least four distinct words each and a token Jaccard overlap of at least 0.8: possible duplicate. No semantic/topic-only match is a confirmed duplicate. A student can explicitly confirm independent work by retrying with acknowledgePossibleDuplicate=true. All backend checks are repeated; confirmed matches remain blocked.
- Other title/group overlap alone does not block legitimate new research.

Confirmed response: HTTP 409 {success:false,code:"MANUSCRIPT_ALREADY_SUBMITTED",title:"Manuscript Already Submitted",message:"A manuscript with this title and matching authors has already been submitted by a member of your research group. Please check with your co-authors before submitting again."}. Exact-file matches without matching title/team use a truthful exact-PDF message instead. existingManuscriptId is included only if the authenticated student is already the owner or an actual member. Otherwise a generic accessMessage suggests requesting access from the owner/adviser. No stored title, author list, names, private file URL or unauthorized manuscript identifier is returned. No membership is ever added to an existing manuscript.

Possible response: HTTP 409 {success:false,code:"POSSIBLE_DUPLICATE_MANUSCRIPT",title:"Possible Duplicate Manuscript",message:"A manuscript with a similar title already exists. Please confirm that your research has not been submitted by another group member."}. It contains no matching manuscript details.

Database: run npm run migrate:duplicate-manuscripts, then npm run backfill:manuscript-hashes. The idempotent migration adds nullable indexed manuscript_versions.document_sha256 (no unique constraint: legitimate revisions may repeat bytes); the migration also runs before server startup. The backfill streams existing version PDFs from the configured private storage, writes their SHA-256 metadata, never modifies PDF files, reports failures, and can be rerun. Complete the backfill on upgraded deployments for exact-file coverage of older PDFs. Titles/authors of legacy submissions are checked immediately. New draft/submission/revision uploads store their fingerprints automatically.

Concurrency: sorted MySQL named locks derived from the database plus normalized title/hash are acquired before starting the save transaction and are held through final validation, upload and commit. Identical PDFs with different titles and modified PDFs with the same normalized title serialize safely. Existing sorted author-row locks remain. A 10-second lock acquisition timeout returns 503 with a retry message. Locks are released before returning the connection. Rejected duplicates never upload; subsequent storage/SQL failures roll back writes and attempt deletion of the new unique storage key (including uncertain upload failures). Existing draft PDFs remain intact on rejection.

The existing POST /api/manuscripts/:id/revisions workflow is exempt from new-submission duplicate blocking; its ownership/deadline/request/version checks remain in place. It stores the revised PDF hash, so that revision cannot later be reused as a separate new submission. No approval or QR generation behavior is changed.

Implementation: manuscriptDuplicateService and utils/manuscriptDuplicates, called inside manuscriptModel.saveManuscript before its deferred upload callback. The controller returns structured conflicts; the client retains form values and uses the existing modal design for the confirmed or possible warning.

Validation: node --test tests/duplicateManuscripts.test.js tests/studentManuscripts.test.js tests/headWorkspace.test.js tests/adviserAssignments.test.js tests/keywordSuggestions.test.js tests/abstractSuggestions.test.js (105 passed). Covers initial submit, exact bytes, modified PDF plus normalized title/team, legitimate groups/topics, duplicate retry/acknowledgment, same-title and same-file concurrency, draft promotion, unauthorized/inactive accounts, PDF validation, SQL rollback/object cleanup, legacy hashing and legitimate revision resubmission. Integration writes use disposable databases and mocked storage. No real manuscript was submitted or approved.

## Administrator Dashboard API

### Digital Preservation

| Method | Endpoint | Description | Auth / roles |
|---|---|---|---|
| GET | `/api/admin/preservation` | Eligible repository PDF versions and recorded PDF backups | Bearer JWT, active `admin` / `administrator` |
| POST | `/api/admin/preservation/records/:id/verify` | Stream the stored PDF and record SHA-256 comparison | Same |
| POST | `/api/admin/preservation/records/:id/archive` | Mark a verified current approved student manuscript archived | Same |
| POST | `/api/admin/preservation/backups` | Copy eligible PDF versions to private R2 backup objects and verify copies | Same |

No body or query parameters are required. Record `:id` is a positive safe-integer **version ID**. GET returns `{success:true,data:{records,backups}}`; records include string `id`, manuscript/version IDs, title/file name, source/manuscript status, archive/check dates, nullable measured byte size, integrity status and `can_archive`. Backup records include UUID `id`, status, start/completion timestamps, copied count/bytes and nullable sanitized error. Storage references, manifest keys and checksum values are not returned. All versions of manuscripts meeting the shared repository access predicate are included. Storage totals cover measured source PDFs only, not the entire bucket, evidence, other files or backup objects.

Verify returns `{success:true,data:{status}}`: `Verified`, `Failed` (mismatch), `Unavailable` (storage read failure), or `Baseline recorded`. Newer PDFs use their upload checksum; historical originals use the historical upload checksum. Legacy PDFs lacking either first record a baseline without claiming verification; a later check compares it. Checks are tied to the version and file-reference hash so replaced references invalidate old results. Archive requires a current, approved student version with `Verified` status; it updates manuscript status/archive timestamp and preserves PDF/version history. Historical imports keep their repository-verification status. Integrity and archive actions are audited transactionally.

Backup returns `{success:true,data:{id}}` only after all source PDFs are copied, read back and checksum-verified, and a JSON manifest is uploaded under `preservation-backups/<uuid>/` in the existing private R2 bucket. It checks available source baselines and records progress/count/bytes. This is an on-demand **repository PDF backup**, not a MySQL/database backup, independent storage replica, evidence backup, retention scheduler or restore tool. A per-database advisory lock prevents concurrent backups; interruption is reported as In Progress until the next run marks it failed after acquiring the lock. Failed runs may retain partial copies; no original is deleted. Requests run synchronously, so large repositories require an appropriate proxy request timeout. The manifest records version/manuscript IDs, titles, file names, backup keys, byte sizes and hashes; it is not publicly served.

Responses: 200 success; 400 malformed record IDs; 401 invalid/missing JWT; 403 wrong role/inactive account; 404 ineligible/missing version; 409 archival precondition, concurrent backup or empty source list; 502 backup storage/checksum failure; 500 database failure. Verify failures are persisted as statuses in a 200 response for display, rather than represented as successful verification.

Additive migration `scripts/migrateDigitalPreservation.js` creates `preservation_checks` (per-version checksum, reference, size, status, actor/time) and `preservation_backups` (run history, actor, counts/size, private manifest reference). It runs during server initialization and can also be run with `node scripts/migrateDigitalPreservation.js`. Uses existing MySQL/R2 settings, no new dependencies or secrets. Test: `node --test tests/digitalPreservation.test.js`.

### Administrator Activity Logs

| Method | Endpoint | Description | Auth / roles |
|---|---|---|---|
| GET | `/api/admin/activity-logs` | Read stored audit events, newest timestamp and ID first | Bearer JWT; active `admin` or `administrator` database account |

No body, query parameters or path parameters. Returns 200 `{success:true,data:{logs:[]}}` with all stored events for client search/filter/pagination. Entries contain string `id`, nullable `timestamp`, nullable string `userId`, `userName`, normalized current account `role` (`admin` maps to `administrator`, unavailable actors to `system`), `action`, nullable string `targetId` (manuscript), `targetLabel`, `details`, and `result:null`. Deleted/unlinked actors and manuscripts do not remove audit entries from the result. Descriptions are returned as stored text. A missing manuscript target is labeled unrecorded; outcome and historical role snapshots are not stored and are not inferred. Reads use a consistent snapshot and `Cache-Control: no-store`. Errors: 401 missing/invalid token, 403 wrong role or inactive/missing administrator, 500 database failure. No update/delete endpoints, schema changes, dependencies or environment variables are added.

Implementation: `adminActivityLogModel.js`, `adminActivityLogController.js` and the existing admin router. Test with `node --test tests/adminActivityLogs.test.js`.

### Administrator Repository Management

The repository API also supplies QR Verification Management: `approved_at` is the stored manuscript approval timestamp; `historical_qr_available` indicates a nonempty historical SVG; `student_qr_eligible` requires an approval timestamp and a current approved version with a dated Department Head approval by the assigned head. These flags complement `repository_eligible` and current-version `student_verification_id` without exposing storage references or SVG contents. QR Management uses the existing list and public verification endpoints; no generation/approval mutations are added.

Historical import metadata accepts omitted/empty `sourceInformation` and `approvalEvidence`. The import form no longer collects those two text fields; existing values remain supported. Verification does not require source text, but still requires the original PDF, approval evidence (stored text or evidence PDF), publication authorization, explicit provenance/permission confirmation and verification notes.

The administrator list now uses the existing `GET /api/admin/repository` endpoint for stored student submissions and historical imports. All `/api/admin/repository` routes accept JWT roles `admin` and `administrator` and independently require an active administrator database account. Existing historical creation, metadata correction, PDF/evidence upload/download, provenance verification and QR download operations retain their validation and audit behavior.

| Method | Endpoint | Description | Auth / roles |
|---|---|---|---|
| GET | `/api/admin/repository/:id/details` | Stored metadata, version summaries and review history for one record | Bearer JWT; active `admin` or `administrator` |

`:id` must identify a positive safe-integer manuscript ID. No query parameters or body are used. Success is 200 `{success:true,data:{...record,versions,reviews}}`. `versions` contains `version_number`, nullable `change_summary`, nullable `created_at`, ordered newest version first. `reviews` contains `id`, `reviewer_role`, `decision`, nullable `remarks`, nullable `reviewed_at`, `version_number`, nullable `reviewer_name`, ordered newest first. Errors: 400 invalid ID, 401 missing/invalid token, 403 wrong role/inactive account, 404 unknown manuscript, 500 database failure. File storage keys and password hashes are not exposed.

List and detail records now also include nullable `submitted_at`, nullable `academic_year`, numeric/boolean `repository_eligible` from the shared repository access predicate, and nullable `student_verification_id` for a nonempty current-version QR. `file_name` references the current version. Student author lists include the submitting owner and members once each. Historical author and academic metadata remain sourced from the import. The frontend treats missing metadata as unrecorded, derives charts/filter options and counts from returned records, and does not treat every approved manuscript as published. No new migrations or configuration are required.

Focused verification: `node --test tests/adminRepository.test.js tests/adminDashboard.test.js tests/adminUsers.test.js`. Covers safe lists, current-version QR/eligibility queries, detail histories, missing IDs, administrator role aliases, inactive accounts and rollback/database errors.

### Administrator User Management

| Method | Endpoint | Description | Auth / roles |
|---|---|---|---|
| GET | `/api/admin/users` | All safe account records and department/program choices | Bearer JWT; active `admin` or `administrator` |
| POST | `/api/admin/users` | Create an account with a hashed initial password | Same |
| PATCH | `/api/admin/users/:id` | Update account fields, role, status, or password | Same |
| DELETE | `/api/admin/users/:id` | Delete an account without linked records; self-deletion blocked | Same |

GET has no body/query/path parameters and returns `{success:true,data:{users,departments,programs}}`. Users have `id`, `firstName`, nullable `middleInitial`, `lastName`, `email`, normalized `role`, nullable `departmentId`/`programId`, `status` (`Active`/`Inactive`), and `createdAt`. IDs are strings. Password hashes are never returned. All records are returned for existing client search/filter/pagination and role summaries.

POST/PATCH accept JSON: `firstName`, optional nullable `middleInitial` (up to 10 characters), `lastName`, `email`, `role` (`student`, `adviser`, `department_head`, `administrator`), `status`, nullable `departmentId`, nullable `programId`, and `password`. Names require 1â€“100 trimmed characters; emails must end in `@evsu.edu.ph` and be at most 254 characters. Initial passwords are required for POST (8â€“72 UTF-8 bytes); omitted/blank passwords on PATCH preserve the hash. Non-administrators require an existing department; students require a program in that department. Administrator academic fields and non-student program fields are cleared. Existing schemas storing the role as `admin` are supported. PATCH IDs must be positive safe integers. Responses: POST 201 or PATCH 200 with `{success:true,data:{id:"12"}}`.

Errors: 400 validation, 401 invalid/missing JWT, 403 non-administrator or inactive database account, 404 missing target, 409 duplicate email, self-deactivation/demotion, last active administrator removal, or role changes for accounts with manuscript/review/assignment history, and 500 database failures. Mutations and password hashing use a transaction with an audit entry (`user_created`/`user_updated`); administrator locks protect concurrent last-admin updates. No tables or environment variables are added. Run `node --test tests/adminUsers.test.js tests/adminDashboard.test.js`.

| Method | Endpoint | Description | Authentication / role |
|---|---|---|---|
| GET | `/api/admin/dashboard` | Repository-wide counts, department/year charts, seven recent activity events and missing QR count | Bearer JWT, `administrator` or legacy `admin`; active database account required |

No path parameters, query parameters or request body are required. The account ID comes from the verified JWT and is checked against active administrator records. Invalid/missing tokens return 401; other roles and inactive/missing accounts return 403. Database errors use the centralized 500 handler without exposing query details.

Success response example (counts depend on stored records):

```json
{"success":true,"data":{"stats":{"totalUsers":7,"activeUsers":7,"totalManuscripts":1,"approved":1,"inWorkflow":0,"pendingIssues":0},"byDepartment":[{"label":"Computer Studies Department","count":1}],"byYear":[{"label":"2026-2027","count":1}],"logs":[]}}
```

Log entries contain `id`, `action`, nullable `targetLabel` (stored description), nullable `timestamp`, `userName`, and `role`. All aggregates come from a consistent read transaction. Manuscript totals include drafts, approved totals include approved/archived/repository_verified, and workflow totals include submitted/review/revision/adviser-approved/pending-verification states. Department grouping uses historical import metadata when present, otherwise the student's department, with an unassigned bucket. Academic-year counts exclude drafts. `pendingIssues` counts approved student submissions without a nonempty QR SVG for their current version. It does not represent backup, integrity or archival-job monitoring, which are not recorded by this API.

Implementation: `src/routes/adminDashboardRoutes.js`, `src/controllers/adminDashboardController.js`, `src/models/adminDashboardModel.js`. Uses the existing database pool and schema; no migrations, new dependencies or environment variables. Run `node --test tests/adminDashboard.test.js` for aggregation, authorization, empty-state and database-failure coverage.


## Private PDF preview revalidation

Preview retrieval is separate from grammar analysis. These existing authenticated GET endpoints now support an optional If-None-Match header:

| Endpoint | Existing access |
|---|---|
| /api/manuscripts/:id/file | Active student owner/member |
| /api/adviser/manuscripts/:id/file | Assigned adviser; existing review/revision restrictions |
| /api/head/manuscripts/:id/file | Assigned department head; existing department checks |
| /api/head/repository/:id/file | Department head; existing repository eligibility |
| /api/student/repository/:id/file | Active student/adviser; existing institutional repository eligibility |

Head endpoints retain their optional versionId query parameter for an exact historical version. No body is required. Existing ID validation, authorization, content disposition and error responses remain unchanged. A successful first/mismatched request returns 200 with the PDF. After authorization, a matching validator returns 304 with no body before any R2 GET. ETag is an opaque weak SHA-256 identity of the version ID/number, immutable R2 URL and stored checksum. Uploads already use unique object keys; replacing a draft object or changing its recorded checksum changes this identity even if its name/version number stays the same. This relies on the existing immutable-object upload contract; out-of-band overwrites must update the stored checksum/key. No signed R2 URLs or expiring URLs are issued to browsers in this flow.

Responses retain Cache-Control: private, no-store and vary by Authorization; ETag and X-Manuscript-Version / X-Manuscript-Version-Id are exposed for cross-origin clients. The version headers let React reject a PDF that changed while its metadata was loading. React explicitly retains bytes in bounded session memory and sends validators with authenticated fetches. PDFs are never placed in localStorage, IndexedDB, a service-worker cache or a public HTTP cache. Access is checked on every revisit, including a possible 304; failed validation cannot fall back to stale bytes. No new database migration or runtime dependency is needed.

Set PDF_PREVIEW_LOG=true and restart the backend for preview diagnostics: '[pdf-preview] r2-download-request' indicates a full retrieval attempt; 'not-modified; r2-skipped' indicates a validator hit. Logs contain only an opaque identity prefix. This option affects preview controllers only, leaving grammar caching untouched. A failed R2 attempt can still produce the first log; it is not a successful-transfer counter.

Verification: node --test tests/pdfPreviewCache.test.js starts an HTTP fixture with actual controllers/auth middleware and mocked MySQL/R2. It verifies 200 -> 304, zero revisit body bytes, unchanged R2 call count, version invalidation and access denial before conditional responses. For a live deployment, leave browser Network logging enabled, preview a manuscript, navigate away and return to the same version: the file request should be 304 and the backend should log r2-skipped; the iframe may initialize from the same Blob URL. Upload a new version: expect 200 and a new download log. Browser reload or cache expiration intentionally requires a full transfer. These are verification instructions, not a claim of a captured live browser trace.

## Admin historical import analysis

These endpoints use the existing authenticated admin repository router. Authorized roles are `admin` and `administrator`; student submission endpoints keep their existing student restrictions. Analysis accepts an attached PDF only, does not read student drafts, and does not save, verify, or publish a record. Both endpoints accept multipart/form-data, with one `pdf` file (application/pdf, .pdf extension, at most 50 MB). Each endpoint limits each user to five requests per ten minutes and one concurrent request.

| Method | Endpoint | Request | Success data |
|---|---|---|---|
| POST | `/api/admin/repository/historical/extract-metadata` | `pdf` | Existing PDF extraction result: detected title (Title Case) and formatted abstract, page references, warnings and `formatting` |
| POST | `/api/admin/repository/historical/keyword-suggestions` | `pdf`, string `title` (up to 500 characters), optional string `abstract` (up to 10000) | `{ "keywords": ["research topic", "method", "technology", "concept", "subject"] }` |

No path parameters. Success is HTTP 200 `{ "success": true, "data": ... }` with `Cache-Control: private, no-store`. Errors use `{ "success": false, "message": "..." }`: 400 missing/invalid uploads or metadata, 401 unauthenticated, 403 wrong role, 422 unreadable or insufficient PDF content, 429 rate limit, and existing 502/503 AI failure responses. Extraction uses the same PDF metadata service as student submission; keyword generation uses the same configured AI service. Existing scanned-PDF/manual-entry limitations apply. Tests: `node --test tests/historicalAnalysis.test.js tests/pdfMetadata.test.js tests/keywordSuggestions.test.js`.

## Historical PDF upload validation cleanup

Original manuscript and approval-evidence uploads validate the PDF before storage and compute its SHA-256. Validation destroys the PDF.js loading task (including after parse failures), matching the installed PDF.js API. This avoids a cleanup TypeError after a valid PDF is parsed. Invalid/unreadable PDFs still return 400; upload authorization, duplicate checks, immutability and storage behavior remain unchanged. Regression checks: `node --test tests/historicalPdfValidation.test.js tests/adminRepository.test.js tests/historicalAnalysis.test.js`. A previously saved draft can be reopened and its missing upload retried after restarting the backend.

## Automatic historical import archiving

This replaces the separate historical verification process. Admin Import Research stages metadata and original/evidence PDFs using the existing storage APIs, then completes the import automatically. The original PDF is required. Completed historical records have manuscripts.status=archived and archived_at; no adviser/head review, academic approval date or approval verification is created. Legacy repository_verified records remain discoverable under their existing permissions; incomplete legacy drafts can be resumed through Import Research. Existing records are not republished or granted broader PDF permissions by migration.

The existing historical-import schema is reused. Access is now fixed to public_metadata for creation and corrections; legacy stored access values never enable anonymous PDF downloads. No new tables, dependencies or changes to student approval logic are introduced. PUBLIC_APP_ORIGIN must be a valid http(s) origin used by the public web app; QR generation fails completion with 503 if it is missing. Uploads remain resumable in that case.

| Method | Endpoint | Access and request | Result |
|---|---|---|---|
| POST | /api/admin/repository/historical/:id/complete | Active admin/administrator; positive numeric id; empty JSON body | 200 { success: true, data: <archived admin record> }; original PDF required; QR generated automatically |

POST /api/admin/repository/historical/:id/verify has been removed. Metadata creation/correction always stores accessLevel public_metadata, regardless of an omitted or legacy client choice. The web import form has no access selector. Publication permission is still required for catalog and institutional repository eligibility, but archiving and QR identification do not imply permission or academic approval. Original/evidence PDFs remain immutable. Completing again reuses the verification identifier. Metadata corrections preserve that identifier and immediately revoke or grant discovery/file eligibility according to publication permission.

Completion runs in an authorized transaction, checks for the original version, creates the historical QR and publication date, and archives the record. Only after selected uploads succeed does the web client complete the import. A failed upload or QR generation cannot publish a partial import. The importer and import timestamp remain in historical_imports.imported_by/imported_at. activity_logs records creation, document uploads, corrections and historical_import_archived with the acting administrator, access, permission and verification identifier. No review records are generated.

Duplicate checks compare normalized titles across existing manuscript records and SHA-256 against existing version hashes plus historical document hashes. Existing submission title/PDF advisory locks serialize competing imports and submissions until commit; the existing historical unique indexes remain in force. Existing legacy student PDF hashes can be populated using the already available backfill:manuscript-hashes command.

The existing GET /api/public/repository catalog now projects historical headName, verificationCode, publicPdf=false and archiveStatus alongside title, abstract, all original authors, adviser, research year, department, program and keywords. These feed the existing web/mobile listings, search and filters. Storage URLs, imported-by IDs, evidence PDFs and review data are excluded. Student catalog fields and eligibility are unchanged. GET /api/repository/verify/:code identifies historical codes as Archived historical records, with archive/import dates and a scope explicitly excluding current academic approval. The admin historical QR download works for archived records independent of publication permission; QR possession identifies the record but does not grant PDF access.

Completion errors: 400 malformed id, 401 missing authentication, 403 wrong/inactive admin, 404 missing record, 409 wrong source/missing original/duplicate, 503 missing public origin, or sanitized 500 for unexpected storage/database/QR errors. The anonymous historical PDF endpoint has been removed and returns 404. Original PDFs use the existing authenticated institutional repository endpoints, with the same access checks as student records. Evidence is never anonymously served.

Verification: node --test tests/historicalArchive.test.js tests/adminRepository.test.js tests/publicRepository.test.js tests/historicalAnalysis.test.js tests/historicalPdfValidation.test.js tests/duplicateManuscripts.test.js tests/manuscriptVerification.test.js. Historical archive integration uses an isolated temporary MySQL schema and mocked R2; it checks staged visibility, archive/QR/audit, public PDF denial, institutional PDF eligibility, correction/revocation, duplicate titles/files/concurrency, and authorization. Student regression tests retain the normal approval workflow.

Historical imports now follow the student publication-access policy on web and mobile: permission-confirmed archived metadata is public, while original PDFs require institutional sign-in. Access-level choices are no longer shown or honored; even legacy public records cannot be downloaded anonymously. Automatic archiving, audit, duplicate prevention and historical QR identity remain unchanged.

Historical import metadata requires headName (original department head), a nonblank name up to 200 characters, for creation and corrections. Completion also checks the stored name so incomplete legacy drafts cannot bypass this requirement. No department-head account or current review is required.

### Admin stored QR preview

GET /api/admin/repository/:id/qr requires a valid positive manuscript ID and an active admin/administrator session. No body or query parameters. Returns 200 { success: true, data: { qr_svg: "<svg...>" } } with Cache-Control: no-store. Historical QR previews require archived or legacy repository_verified status; student previews require repository eligibility and current-version Department Head approval evidence. Only the existing stored SVG is returned; no QR is regenerated. Errors: 400 invalid ID, 401 no session, 403 wrong role/inactive admin, 404 missing/ineligible record or missing SVG, sanitized 500 on database failure. The existing historical SVG-download endpoint remains available.

### Permanent local manuscript copies

All PDF submissions through the shared storage service (web, mobile, revisions and historical imports) now save a permanent private copy on the computer running the backend before uploading the existing cloud copy. The default folder is `backend/uploads/manuscripts`; set `LOCAL_MANUSCRIPT_DIR` to an absolute private folder to override it. Files use hashed object-key names to isolate versions and prevent path traversal. This folder is ignored by Git and must not be exposed with static middleware. Copies do not expire with the processing cache.

Authorized PDF reads, including grammar and similarity extraction, prefer the local copy and fall back to R2 if it is absent. Previously uploaded PDFs are not bulk copied; their existing cloud and processing-cache paths remain available. Existing extracted-text reports can still be reused without reading a PDF. The progress label `downloading` also covers loading a local PDF. Cloud credentials and connectivity are still required for submissions; this is local-first reading with a cloud copy, not an offline storage replacement. Failed cloud uploads remove the newly saved copy; storage deletions remove both copies. Local write failures fail the upload. Existing access controls and API response formats are unchanged; no database migration is needed.

To store files on a laptop, run this backend on that laptop and point both clients at it. A remotely hosted backend stores its copies on the remote host. Keep the laptop running and reachable for mobile access. Restart the backend after installing the change. Verify with `node --test tests/localManuscriptStorage.test.js tests/pdfCache.test.js`.

### AI validation after LanguageTool

`grammarAiValidationService` reviews every detected finding with its full extracted source paragraph, exact offset/length, rule, explanation and replacements. Correct technical vocabulary, names and legitimate repetitions can be dismissed per occurrence. Repeated use alone is never a reason to suppress a warning. The same term can remain flagged in a different context. AI only filters existing findings; it cannot rewrite the PDF or create new corrections.

Configuration: `GRAMMAR_AI_VALIDATION_ENABLED=true` by default; reuse the existing server-only `OPENAI_API_KEY` and `OPENAI_MODEL` (a model supporting Chat Completions structured JSON output). Set the flag to `false` to disable AI review. Paragraphs containing detected issues are sent to OpenAI; this remains an online AI step even when the PDF is stored on the laptop. API calls incur provider usage and add latency. Credentials and manuscript/provider payloads are never logged by this validator.

Requests are bounded to 16 findings and about 24,000 serialized characters per batch, with a 30-second request timeout shortened by the remaining grammar-job deadline. Every occurrence must receive exactly one recognized decision with confidence and a reason. Unknown/duplicate IDs, missing decisions, invalid fields, refusals, truncated responses, timeouts, rate limits and provider errors invalidate the AI review. Only `false_positive` decisions with confidence at least 0.9 remove findings. This is a model-reported confidence threshold, not a calibrated accuracy guarantee. Uncertain findings stay. Filtering is atomic across all batches: if any batch fails, all original LanguageTool findings are retained.

Existing authenticated `GET/POST /api/grammar/manuscripts/:id` routes and permissions are unchanged. `POST ?recheck=true` reruns a cached check, including a failed AI validation attempt. Processing remains HTTP 202; a LanguageTool report with unavailable AI validation is HTTP 200 and `status: completed`, with a clear fallback `message`. `stage: validating` and `aiValidation` expose review progress. Completed metadata includes `validatorVersion`, `model`, `totalFindings`, `reviewedFindings`, `removedCount`, and per-occurrence `decisions` (`id`, `verdict`, `confidence`, `reason`). AI status is `processing`, `completed`, `unavailable`, `disabled`, or `not_needed` (no findings). Example: `{ "status": "completed", "stage": "completed", "findings": [], "counts": { "total": 0, "spelling": 0, "grammar": 0, "punctuation": 0, "style": 0 }, "aiValidation": { "status": "completed", "totalFindings": 2, "reviewedFindings": 2, "removedCount": 2 } }` (other existing report fields omitted).

Counts and grammar score are calculated after AI filtering, then existing manual ignore preferences apply. Web/mobile show review progress and the final completion or fallback message. Cache keys include the new pipeline version, AI enabled/configured state, validator version and model, so old unchecked reports are not reused as validated reports. No schema migration is required. Verification: `node --test tests/grammarAiValidation.test.js tests/grammarCacheModel.test.js tests/grammarIntegration.test.js tests/grammarIgnores.test.js tests/grammarFindings.test.js` (provider calls mocked; these tests check filtering safeguards, not real-model accuracy).

Live smoke check: the configured OpenAI model reviewed four synthetic findings, dismissed correct `PostgreSQL` and grammatical `had had`, and retained accidental `the the` and misspelled `recieve`. This is a small integration check, not an accuracy benchmark.

### Interrupted request bodies

The global error pipeline handles disconnected, incomplete request bodies before the existing HTTP error handler. Multer can report `Request aborted` when the phone cancels an upload, the upload times out, or the connection/tunnel drops. These requests do not reach PDF extraction. A short method/path diagnostic is logged and the disconnected response is destroyed; no HTTP 500 is attempted on that dead connection. Connected request failures, completed-body errors, validation and authorization errors retain the existing error flow. This handling does not repair an unstable network or tunnel. Verification: `node --test tests/clientDisconnectHandler.test.js`, including a real partially transmitted multipart request.

### Background PDF metadata extraction (mobile)

Mobile sends `Prefer: respond-async` with the existing multipart `POST /api/manuscripts/extract-metadata` request (`pdf`, one PDF up to 50 MB). After the upload and active-student validation, the backend returns HTTP 202 `{ "success": true, "data": { "jobId": "UUID", "status": "processing" } }` and `Preference-Applied: respond-async`. Parsing runs in a worker thread, so the upload response does not wait for extraction or hold open a Cloudflare response. Requests without this header retain the existing synchronous HTTP 200 metadata contract. This does not bypass proxy limits while transmitting the file itself.

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | `/api/manuscripts/extract-metadata` with `Prefer: respond-async` | Upload a PDF and start background metadata extraction | Authenticated active student |
| GET | `/api/manuscripts/extract-metadata/jobs/:jobId` | Poll extraction status/result | Authenticated active student who created the job |

GET has no body or query parameters. `jobId` is the UUID returned by POST. Every GET rechecks the active student account and job ownership. HTTP 202 returns `processing`; HTTP 200 returns `{ "success": true, "data": { "jobId": "UUID", "status": "completed", "result": <existing PDF metadata result> } }` or a `failed` status with a safe `message`. The result retains title, abstract, warnings, page references, confidence and extraction-method fields. An unreadable/scanned PDF can finish with null fields and the existing manual-entry warnings; a failed worker or processing deadline is a failed job. Errors: 400 invalid job identifier or invalid upload; 401 invalid/missing token; 403 wrong role or inactive student; 404 nonexistent/expired job or a job owned by another student; 429 per-student request limit or worker capacity; 503 worker could not start; 500 unexpected database failure. Existing private/no-store caching headers apply. Clients never supply an arbitrary file URL.

Limits: at most two workers globally and one processing job per student; each worker has a three-minute processing deadline and is terminated on completion/failure/timeout. Jobs/results are temporary, retained for up to 15 minutes after completion (expiry checked on reads/starts), and bounded to 32 jobs with oldest completed entries evicted when full. PDF bytes are passed to the worker and are not written as manuscript/storage objects. No database migration is needed. This in-process job store is for the single laptop backend: restart loses jobs, and multi-instance deployments would need shared durable jobs or sticky routing. A lost job returns 404 and requires a fresh extraction.

Mobile uploads once, polls this private endpoint every two seconds, and retries only transient status-read failures (up to three consecutive failures). It never automatically resubmits a PDF or manuscript. It accepts synchronous responses for compatibility during backend rollout. Polling stops on screen/session/file changes and has a four-minute client processing deadline. Reloading/leaving the form can cancel an in-flight upload; debug logs distinguish caller cancellation from transport interruption. Restart the backend and reload/update mobile together to enable background extraction.

Verification: `node --test tests/pdfMetadataJobs.test.js tests/pdfMetadata.test.js` covers real-worker extraction, async route registration, authentication/ownership, active accounts, PDF validation, worker failures, capacity, deadlines and expiry. Mobile `UI_TEST_FILTER=PDF extraction node scripts/test-ui.cjs` (set the environment variable using your shell) covers one upload followed by status polling, temporary 502 recovery, cancellation and synchronous compatibility. These tests do not establish the user's phone/tunnel performance.

### Stable backend during mobile upload testing

A 35.4 MB PDF is below the 50 MB limit, but its upload is interrupted if the backend restarts before the request completes. For testing web/mobile against the laptop tunnel, stop the existing backend process and run `npm.cmd start` from `backend/`. This runs Node without automatic file watching; restart it manually after code/config changes. Do not start a second backend on the same port. Keep the laptop awake and the tunnel running throughout upload and background extraction.

`npm.cmd run dev` still uses nodemon for development. The project nodemon.json limits watches to src, scripts, .env and package.json, with explicit ignores for uploads, processing caches, temporary files, logs and tests. Actual backend code/config changes still restart dev mode and interrupt active uploads; the narrower watch does not prevent that. A nodemon starting message by itself does not establish whether a restart caused a particular failed upload or followed it. A bodySent flag is client-side upload progress, not proof that Multer received the entire request through the tunnel.

Public verification (GET /api/repository/verify/:code) includes department, program, adviser_name and research_year. Student metadata uses the submitting student's department/program, assigned adviser and approval year (matching the public catalog). Historical records use saved import metadata. Eligibility and file permissions are unchanged.

Historical import creation and metadata correction capitalize author, adviser and original department head names before database writes (for example, jUAN dELA cRUZ becomes Juan Dela Cruz). Names are sanitized by the existing validation, repeated whitespace is collapsed, and initials, hyphenated names and apostrophe-separated names are capitalized. This applies to saved metadata and audit payloads; existing records change only when corrected. Research titles, abstracts, keywords and academic department/program references retain their existing behavior. No database migration is required. Verification: node --test tests/historicalMetadataNames.test.js.

Mobile remote notification payloads now use high priority with the existing default Android notification channel so FCM can deliver time-sensitive manuscript updates while the phone is idle. Delivery still requires registered device tokens, the enabled push worker, Firebase configuration in the Android build and matching FCM V1 credentials on EAS. No endpoint or database schema changes are introduced.

Adviser approval notifications: POST /api/adviser/manuscripts/:id/approve now creates a review notification for the lead student and each manuscript coauthor as well as the existing department-head notification. The student receives 'Manuscript approved by adviser' identifying the approved version and confirming forwarding to department-head review. This does not imply final department-head approval. Both notices are written inside the approval transaction; a notification insert failure rolls back the approval. Existing assignment checks, duplicate-review prevention, response shape and revision-request behavior are unchanged. The shared notification list and mobile push worker pick up the new notice; no schema migration or mobile rebuild is needed. Restart/deploy the backend to apply. Tests: node --test tests/adviserApprovalNotification.test.js tests/pushNotificationPayload.test.js.

Manuscript student alerts now use the owner plus the recorded manuscript_members list, deduplicated by student ID. Adviser approval, adviser revision requests, department-head approval/revision requests, and revision deadline extensions each notify every manuscript student once inside the existing transaction. Reviewer and assignment alerts keep their existing recipients. Member notifications use the existing scoped notification API and push-token dispatch, so each signed-in member device can receive its own push when configured. Existing records are not backfilled. No migration or APK rebuild is required; deploy/restart the backend. Verification includes the SQL-backed review workflow with a coauthor, member notification-list access, duplicate-recipient prevention, unauthorized/stale review rejection, concurrent approval and transaction rollback.


## Adviser self-registration and Department Head approval

Run `npm run migrate:adviser-accounts` from `backend/` with the existing MySQL environment configuration. Server startup also runs this additive, repeatable migration before listening. Existing users default to approved. New columns: `account_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved'`, nullable `approved_by` (FK to users, ON DELETE SET NULL), `approved_at`, and `rejection_reason VARCHAR(1000)`. Admin deactivation continues to use `is_active` independently.

| Method | Endpoint | Request and access | Success |
|---|---|---|---|
| GET | /api/head/adviser-requests | Bearer token; active department_head with a department; no body or query parameters | 200; data is the department's verified pending adviser list |
| POST | /api/head/adviser-requests/:id/approve | Same head access; positive integer adviser id; no body required | 200; data: {id,emailDelivered} |
| POST | /api/head/adviser-requests/:id/reject | Same head access; positive integer adviser id; optional JSON {reason:string}, at most 1000 characters | 200; data: {id,emailDelivered} |
| DELETE | /api/head/advisers/:id | Same head access; positive integer adviser id; no body | 200; data: {id,emailDelivered:true} |
| GET | /api/head/advisers/:id/photo | Same head access; positive integer id of an active, approved adviser in the head's department | 200 image stream (JPEG, PNG or WebP), private no-store; 404 when the adviser is outside the department, inactive or has no photo |

Adviser registration example:

```json
{"first_name":"Ana","last_name":"Santos","email":"ana.santos@evsu.edu.ph","password":"a-strong-password","role":"adviser","department_id":1}
```

Student, adviser, and department_head roles are accepted publicly (omitted role defaults to student). Names are required, at most 100 characters each; EVSU email is required; password must contain 8-72 UTF-8 bytes. Advisers and Department Heads require an existing department and cannot supply a program. Students still require a program belonging to their department and remain approved. When registration verification is enabled, both use the existing email verification link and an adviser appears for heads after verification. When disabled, registration completes the email gate without sending a link and the pending adviser appears for heads immediately. Completing this gate atomically inserts an `adviser_account_request` notification for each active approved head in the same department. Existing push polling delivers these rows; the new push type routes mobile heads to Advisers.

List example: `{"success":true,"data":[{"id":20,"name":"Ana Santos","email":"ana.santos@evsu.edu.ph","department_id":1,"department_name":"Computer Studies","created_at":"2026-10-21T00:00:00.000Z"}]}`.
Decision example: `{"success":true,"data":{"id":20,"emailDelivered":true}}`. Decisions and removal write the existing activity log in the same transaction as the account change. Approval records the head and timestamp. Rejection stores the optional reason. Approval/rejection sends email through emailService after commit; if delivery fails the decision remains saved and emailDelivered is false. Development without any email provider uses the existing email log fallback.

Errors use `{success:false,message}`: 400 invalid identifier/body/selection, 401 missing or invalid token, 403 wrong role/inactive or unassigned head, 404 target is not an adviser in the head's department, 409 request is no longer active/verified/pending or removal would leave students or active manuscript reviews assigned, 500 database failure. Removal sets is_active=0 and retains all assignments, reviews and history; active assignments and nonterminal manuscripts must be reassigned/completed first. Approval/rejection is serialized with row locks; repeated decisions return 409.

Password login and login-code requests return 403 with `ACCOUNT_PENDING_APPROVAL` after the registration email gate completes, or `ACCOUNT_REJECTED` with a rejection reason if recorded. Login-code completion, current-user lookup and adviser Bearer requests also enforce approval, so previously issued tokens/challenges cannot bypass a decision or deactivation. Admin user management continues to list all accounts and exposes accountStatus and rejectionReason separately from Active/Inactive.

Verification: `node --test tests/adviserAccounts.test.js tests/authValidation.test.js tests/emailVerification.test.js`; the database-backed adviser workflow is in `tests/headWorkspace.test.js` and uses a disposable database and mocked mail delivery.


### Student profile staff presence

The existing authenticated student `GET /api/adviser-assignments/student` response (also embedded as adviserAssignment in `GET /api/manuscripts/options`) now includes `department_heads: [{id,name,online}]`. Only active approved Department Heads in the authenticated student's own department are returned, ordered by last name, first name and ID. Multiple heads are supported; absent/unassigned departments return an empty list. The existing assignment.adviser_online and each head.online use the shared session heartbeat status, including mobile and web sessions. No body, new endpoint, schema migration or additional public access is introduced. Existing authentication/error handling and other response fields remain unchanged. The mobile student profile polls the smaller assignment endpoint every 30 seconds while foregrounded and refreshes on foreground resume. Backend coverage: `node --test tests/adviserAssignments.test.js` (13 checks passed, including cross-department head isolation and head online/offline/deactivation).

### Optional email verification

Registration verification links are sent for every newly self-registered or admin-created account. Every sign-in and authenticated API request requires email verification, regardless of account role or activation status. Users can request a fresh link from the sign-in flow. Editing an existing account preserves its current verification status.

Web and mobile each use `src/config/auth.ts` with `SEND_SIGN_IN_VERIFICATION=false` to skip sending sign-in codes and use email/password. Set it to `true` to restore emailed sign-in codes, then restart/rebuild the app. Password recovery still requires its reset link/code. Adviser account approval remains required.

`POST /api/auth/register` also returns `data.verification_required` (boolean). Both apps use it to show the correct registration result. With verification off, the existing `email_verified_at` gate is completed automatically; re-enabling verification does not revoke accounts that already passed this gate. Existing unverified adviser accounts complete the gate and notify heads on their next correct-password sign-in attempt. Resend sends no email while disabled. No client-supplied bypass flag is accepted.

New account names are capitalized on the backend before INSERT for web/mobile student and adviser registration (POST /api/auth/register), and administrator creation (POST /api/admin/users). Each name part is capitalized and its remaining letters lowercased, including parts separated by spaces, hyphens or apostrophes; for example, jUAN cARLOS / DELA CRUZ becomes Juan Carlos / Dela Cruz. Existing accounts and account-edit behavior are unchanged.

### Automatic logout switch

Web and mobile each configure `AUTO_LOGOUT_ENABLED` in `src/config/auth.ts` (currently `false`). `true` creates sessions expiring after one hour; `false` creates persistent sessions without time-based expiry. Restart/rebuild the apps and restart the updated backend, then sign out and sign in again: existing tokens keep their original expiry. Both password and sign-in-code login send `auto_logout` to the backend. Omitting it preserves the one-hour default. Manual logout revokes the stored session, and revoked/inactive/unapproved sessions remain blocked with either setting. Presence stores persistent sessions using a year-9999 expiration sentinel; JWT signature and stored session checks remain required.

Department report research years: GET /api/head/reports and GET /api/head/reports/export/:format use the existing year filter (1900-9999). Supporting manuscript tables, year breakdowns and PDF/Excel scope labels show Research year, derived from approval date, falling back to archive then submission date. The existing academicYear API parameter remains supported for older clients. No schema or access-control changes are required.

Students who enter a valid active adviser join code are assigned immediately, without adviser approval. Same-department and active-account checks still apply. Existing pending requests can be completed by entering a valid code again; legacy request review remains available.

Faculty registration: public `POST /api/auth/register` accepts `role: "department_head"` with the same fields as an adviser. Department Heads are saved with approved account_status and must verify their email before signing in; no administrator approval is required. Advisers remain pending until their Department Head approves them. The existing startup adviser-account migration updates previously pending Department Heads to approved without changing email verification, activation, or rejected accounts. No schema change is required.

## Multi-provider email delivery

All existing verification, login-code, password-reset and adviser-decision emails use `src/services/emailService.js`. Delivery tries configured providers in this fixed order: **Resend API → Brevo API → Gmail SMTP**. The first successful provider stops the chain. Missing API keys/senders are skipped; SMTP-only installations continue to work. No endpoints or database migrations are added.

Requires Node.js 18+ for built-in `fetch` and `AbortController`.

| Variable | Purpose |
|---|---|
| `RESEND_API_KEY` | Primary Resend API key |
| `BREVO_API_KEY` | Secondary Brevo API key (not its SMTP key) |
| `EMAIL_FROM` | Default API sender, e.g. `EVSU Research Repository <noreply@example.edu>` |
| `RESEND_FROM`, `BREVO_FROM` | Optional sender overrides for each API provider |
| `EMAIL_TIMEOUT_MS` | API request timeout and SMTP connection/greeting/socket timeouts; integer 100–60000, default 10000 ms |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Emergency SMTP server; Gmail: `smtp.gmail.com`, `587`, `false` (STARTTLS); port 465 defaults to secure when SMTP_SECURE is unset |
| `SMTP_USER`, `SMTP_PASSWORD` | Existing SMTP credentials; use a Gmail app password |
| `SMTP_FROM` | SMTP sender including a real address, normally the authenticated Gmail account |

Copy the new variables from `.env.example` into the deployment environment, supply secrets there, verify the API sender/domain in both provider dashboards, retain existing Gmail credentials, and restart the backend. Each API needs its key plus `EMAIL_FROM` or its provider sender override; SMTP requires `SMTP_HOST` and `SMTP_FROM`. This configuration check detects presence, not credential validity. Use provider-specific overrides when the providers use different verified senders.

The adapters follow the official [Resend send-email API](https://resend.com/docs/api-reference/emails/send-email) and [Brevo transactional API](https://developers.brevo.com/reference/send-transac-email). Text and HTML content are preserved across providers. Failures (including rate limits, authentication failures, network errors and timeouts) advance to the next configured provider. Each provider is attempted once per send to keep interactive authentication requests bounded. SMTP timeouts apply to individual connection phases/inactivity, not an overall delivery deadline.

`send` returns `{ provider, messageId }` after provider acceptance (SMTP also returns `rejected` recipients). Provider acceptance does not confirm inbox delivery; check dashboard delivery/bounce logs. SMTP partial acceptance is returned without resending accepted recipients. On total failure, the service throws `EMAIL_DELIVERY_FAILED` with sanitized provider attempts. Warning logs contain provider, generic failure code and HTTP status only, excluding credentials, recipients, message content, codes and links. Invalid messages fail before contacting providers.

Without any configured provider, `sendOrLog` retains the existing development-only terminal fallback; production throws `EMAIL_NOT_CONFIGURED`. Configured delivery failures never fall back to printing the email. Existing callers retain their response behavior (for example, login code delivery is awaited, password reset errors are logged, and adviser decisions remain committed).

There is no persistent retry queue or cross-provider exactly-once guarantee: a provider may accept a request before its connection times out, so failover can produce a duplicate. These authentication messages reuse the same content during failover; no new code or token is generated per attempt. Process restarts do not retry pending sends automatically.

Troubleshooting: confirm sender verification, API key permissions, quota and outbound HTTPS access; for Gmail, check app password and outbound SMTP access. Inspect sanitized provider warnings to identify which stage failed. Never paste API keys or app passwords into logs or support messages.

Run the offline delivery and affected authentication tests with:

```sh
node --test tests/emailService.test.js tests/passwordReset.test.js tests/emailVerification.test.js tests/loginCode.test.js tests/adviserAccounts.test.js
```

These tests mock providers and do not send email. Live inbox delivery must be checked separately with deployment credentials.

Administrator user deletion: `DELETE /api/admin/users/:id` requires a Bearer JWT and an active `admin`/`administrator` account. `id` must be a positive safe integer; no body or query parameters. Returns 200 with `{success:true,data:{id:"12"}}`. Errors: 400 invalid ID, 401 missing/invalid token, 403 unauthorized/inactive administrator, 404 missing account, 409 self-deletion or linked research/administrative records, 500 unexpected database failure. Self-deletion is blocked, ensuring an active administrator remains. Research memberships are explicitly protected; other restrictive foreign keys preserve linked records. Successful deletion and its `user_deleted` audit entry commit together. No schema changes.

## Administrator Analytics & Reports API

The web Administrator page uses the following additive endpoints. Existing `/api/admin/dashboard`, Department Head analytics/reports and mobile consumers retain their contracts. All three routes use the existing Bearer authentication and administrator role middleware; the data layer additionally requires a currently active database account with role `admin` or `administrator`. Accounts must meet the existing verification/approval/session requirements. All responses use `Cache-Control: no-store`.

| Method | Endpoint | Purpose | Authorization |
|---|---|---|---|
| GET | `/api/admin/analytics` | Filtered summary, department/program aggregates, chart series and filter options | Active Administrator |
| POST | `/api/admin/reports` | Generate a private report snapshot for preview | Active Administrator |
| GET | `/api/admin/reports/:id/export/:format` | Export the exact generated snapshot | Same active Administrator who generated it |

### Filters and aggregation

GET analytics accepts optional query strings `departmentId`, `programId` (positive safe integers), `academicYear` (an existing recorded year), `semester` (an existing enrollment semester), `status` (a non-draft manuscript status), `from`, `to` (real `YYYY-MM-DD` dates, start <= end). Program ownership and academic-year/semester combinations are validated. End dates are inclusive using an exclusive next-day SQL boundary. Invalid values return 400; no body or path parameters are used.

A repeatable-read transaction provides a consistent snapshot. Manuscripts are grouped once using only one-to-one lead-author and historical-import joins, with parameterized predicates. Memberships, versions and reviews are never joined into counts. Enrollment uses indexed `EXISTS` predicates, so multiple authors and overlapping enrollment batches cannot multiply a manuscript or account. Departments/programs come from the academic structure before aggregates are applied, preserving zeros. Search, table sorting and pagination are local to the web's bounded department summary collection; they do not alter institution totals or report rows.

Drafts are excluded. `approved` and `archived` count as approved; `revision_required` and `department_head_revision_required` count as returned; `submitted`, `under_adviser_review`, `adviser_approved`, `under_department_head_review` and `pending_verification` count as pending. `rejected` and `repository_verified` remain separate distribution categories; historical repository verification does not establish academic approval. Approval rate uses all matching non-draft manuscripts as denominator, and is 0% for no submissions. Grouped counts are converted to numbers, with full precision retained until presentation.

Lead authors' current department/program relationships attribute student submissions. Historical imports use their stored department/program. Historical entries are included once, but missing submission dates/academic years are not fabricated: trends include Not recorded; date/semester/year filters exclude entries without corresponding evidence. Missing department/program counts remain visible in `unassigned` and institution-wide totals.

There is no manuscript semester column. A selected semester requires a matching lead-author enrollment email, department, manuscript academic year and effective batch/record dates at the submission timestamp. Historical enrollment evidence is used regardless of today's revocation state, rather than claiming current eligibility proves historical eligibility. Academic-period filters restrict registered-student counts by matching enrollment records. Account date filters apply to `users.created_at`; status affects manuscripts only. Staff counts remain department-scoped (including when a program implies a department), since the schema has no staff-program relationship. Registered counts include inactive accounts, and no status/activation flags are rewritten.

Success: 200 `{success:true,data:{summary,departments,programs,charts,academicPeriods,unassigned,options,appliedFilters,generatedAt,notes}}`. Summary includes `departments`, `programs`, `students`, `advisers`, `heads`, `submitted`, `approved`, `pending`, `returned`. Department/program rows contain numeric counts and `approvalRate`; chart rows are `{label,count}`. Trends fill missing intermediate months/years with zero and retain unknown dates separately. Options contain departments, programs, recorded academic years and enrollment semester/year pairs.

### Report generation and exports

POST accepts JSON with the same string filter fields plus `type`: `institution`, `department`, `program`, `people`, `status` or `period`. It has no query/path parameters. Each type selects relevant detailed tables; all carry the same scope, summary, EVSU institutional header and generation date. Example:

```json
{"type":"department","departmentId":"1","academicYear":"2026-2027","semester":"First semester","from":"2026-08-01","to":"2026-12-31"}
```

Success: 201 `{success:true,data:{id,type,reportTitle,generatedAt,expiresAt,filters,summary,sections,notes}}`. `id` is a random 32-character hexadecimal identifier. Each section has `title`, `columns`, and `rows`; the same presentation model feeds accessible web preview tables, PDF and CSV. The server takes a new consistent database snapshot at generation; later exports never query new statistics.

Export path parameters: `id` is the returned identifier; `format` is `pdf` or `csv`. No body/query parameters. Returns 200 `application/pdf` or UTF-8 `text/csv` with a safe filename and `nosniff`. The PDF uses the existing PDFKit dependency, landscape A4, wrapped cells, repeated institutional/table headings and page numbers. CSV quotes all values, preserves Unicode with a UTF-8 BOM, and neutralizes formula-like cells. The browser offers embedded PDF preview, PDF printing and PDF/CSV downloads without leaving analytics.

Snapshots are private to the generating administrator, expire after 10 minutes and are bounded to 100 in-process entries. Another administrator, an expired/evicted ID or a restart returns 404; regenerate instead of silently obtaining different figures. For multiple API instances, use sticky routing for the generating/export requests or replace the in-process snapshot store with a shared store before horizontal rollout. Snapshots contain aggregated statistics, never password hashes or manuscript files.

Errors for these endpoints use `{success:false,message}`: 400 malformed filters/type/identifier/format or inconsistent academic scope; 401 missing/invalid/expired session; 403 wrong role, inactive/unverified/unapproved account or database role mismatch; 404 unavailable/private/expired report; 500 unexpected database/export failures. Normal authentication error codes remain unchanged. The APIs do not write, delete, migrate or reset any research/user records.

### Deployment and verification

No new packages, environment variables, schema changes or data backfills. Deploy backend and web build together and restart the API. Existing academic tables, historical-import migration and enrollment migration must already be installed (as required by the existing repository/enrollment modules); ensure the database role can read them. Semester analysis depends on accurate historical enrollment dates/year labels; missing evidence is excluded explicitly. Standard browser PDF support is needed for embedded preview/printing; Open PDF preview and accessible tables are also provided.

```sh
node --test tests/adminAnalytics.test.js tests/adminAnalyticsHttp.test.js tests/adminAnalytics.integration.cjs
```

The integration suite uses connection-local MySQL TEMPORARY tables with seeded data; it never changes or deletes application records and needs `CREATE TEMPORARY TABLES` permission. Tests cover overlapping batches, multiple-author independence, academic/program/department/status/date filters, historical imports, zeros, rates, authorization, snapshot ownership/expiry, exports and PDF pagination. Web tests and browser fixture instructions are in `client/README.md`.
