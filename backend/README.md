# Research Repository Backend

Node.js/Express 5 API using mysql2 parameterized queries, JWT bearer authentication, bcrypt password hashing, Multer PDF uploads, and private Cloudflare R2 storage.

## Installation and environment

Run `npm install` in `backend/`. Copy `.env.example` to `.env` and configure:

| Variable | Purpose |
|---|---|
| PORT | HTTP port; defaults to 5000 |
| DB_HOST, DB_PORT | MySQL host and port; port defaults to 3306 |
| DB_USER, DB_PASSWORD, DB_NAME | MySQL credentials and existing database |
| JWT_SECRET | Secret for one-hour signed access tokens |
| R2_ACCOUNT_ID, R2_ENDPOINT | R2 account identifier and S3 endpoint |
| R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME | Private object storage credentials and bucket |

Use `npm run dev` for nodemon or `npm start` for the server. There is no backend build or lint script.

## Database configuration

The existing schema is recorded in `research_repository_system`. It is a SQL dump containing DROP statements: do not import it into a database containing records you want to preserve.

Tables: users, departments, programs, manuscripts, manuscript_members, manuscript_versions, reviews, revision_requests, notifications, activity_logs, similarity_reports.

No migration or persistent schema change was introduced by the student integration. Manuscript academic metadata comes from the lead student's current program and department, following the existing model; it is not a manuscript-specific historical snapshot.

## Folder structure

- `src/server.js`: middleware, API prefixes, error handler, server startup.
- `src/routes/`: auth, manuscript, and adviser endpoint registration.
- `src/controllers/`: HTTP requests/responses and existing mutation controllers.
- `src/services/studentManuscriptService.js`: student aggregation and presentation permissions.
- `src/models/studentManuscriptModel.js`: authorized SQL reads and consistent read transactions.
- `src/models/`: existing users, submissions, and adviser workflows.
- `src/validators/studentManuscriptValidation.js`: student list query and ID validation.
- `src/middleware/`: verified bearer tokens and role checks.
- `src/db/database.js`: MySQL connection pool.
- `src/services/r2Service.js`: private PDF storage and retrieval.
- `tests/`: integration tests.

## Authentication, roles, and ownership

Send `Authorization: Bearer <token>` on private endpoints. JWT identity, not a client-supplied student ID, determines access. Tokens expire after one hour.

New student GET endpoints require role `student` and a currently active database account. A student can read a manuscript when they are its lead owner (`manuscripts.student_id`) or a member (`manuscript_members.student_id`). Missing and unauthorized manuscript IDs both return 404. Membership grants read access; only the lead owner can edit or submit a draft, and only while status is `draft`.

Existing adviser endpoints require role `adviser`, assignment to that adviser, and status `under_adviser_review`. Public registration always creates students. Database roles include `student`, `adviser`, `department_head`, and `admin`. No role permissions or authentication contracts were changed.

## API overview

| Method | Full path | Description | Auth / role |
|---|---|---|---|
| GET | / | API health message | Public |
| GET | /api/test-db | Existing database connectivity check | Public |
| POST | /api/auth/register | Register student | Public |
| POST | /api/auth/login | Sign in | Public |
| GET | /api/auth/me | Current active user | Bearer; any existing role |
| GET | /api/manuscripts/options | Students, departments, programs, advisers, current student | Bearer; active student |
| POST | /api/manuscripts/drafts | Create or update an owned draft | Bearer; student |
| POST | /api/manuscripts | Initial submission or submission of an owned draft | Bearer; student |
| GET | /api/manuscripts | Paginated authorized student manuscripts | Bearer; active student |
| GET | /api/manuscripts/dashboard | Student counts, required actions, recent manuscripts and updates | Bearer; active student |
| GET | /api/manuscripts/:id | Authorized details, members, reviews, revisions, versions | Bearer; active student |
| GET | /api/manuscripts/:id/file | Download authorized current PDF | Bearer; active student |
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
- Reviews: id, reviewer_role, reviewer_name, decision, remarks, reviewed_at, created_at, version_number.
- Revisions: id, reviewer_role, remarks, due_date, status, created_at. Due dates are YYYY-MM-DD calendar strings.

The detail response uses the same `{ "success": true, "data": ... }` envelope as the listing example. Its data is a single manuscript object containing all listing fields plus the fields and arrays above; empty related tables return empty arrays, and missing optional metadata returns null.

`GET /api/manuscripts/:id/file` streams the current private R2 object with application/pdf, attachment filename, and private/no-store caching. It has no query or request body. Storage is accessed only after checking manuscript authorization.

Student read errors: 400 invalid query/ID; 401 missing, invalid or expired token; 403 wrong role or inactive student; 404 unavailable/unauthorized manuscript or missing PDF; 500 unexpected database/storage error.

## Existing submission and draft endpoints

`POST /api/manuscripts/drafts` and `POST /api/manuscripts` accept multipart/form-data:

- title: required.
- abstract: optional.
- keywords: JSON string array or comma-separated text.
- authorIds: JSON array of positive active student IDs; submission requires at least one author. Owner is always included.
- departmentId, programId: optional together for drafts; required for submission and must match.
- adviserId: required for submission; when provided must be an active adviser in that program and department.
- manuscriptId: optional owned draft ID. Providing it updates that draft rather than creating a second manuscript.
- pdf: at most one PDF, max 20 MB. Required for new submissions. A saved draft may be submitted without uploading the PDF again only if version 1 already has a saved file.

Saving without a new file retains the saved PDF. Submission still performs owner/status checks inside its existing transaction. Example response:
```json
{ "success": true, "message": "Draft saved successfully.", "data": { "manuscriptId": 12, "fileName": null, "fileUrl": null } }
```
Creation returns 201; updating an existing draft returns 200. Existing upload responses may include storage URLs; the new read endpoints do not. Errors: 400 validation/upload failure, 401 token failure, 403 nonstudent, 404 draft absent/not owned/not editable, 500 database/storage failure.

`GET /api/manuscripts/options` returns `{ success: true, data: { student, students, departments, programs, advisers } }`. No request parameters/body. Errors: 401, 403, 500.

## Existing adviser endpoints and workflow

Queue/detail GETs return `{ success: true, data }`. Detail includes current manuscript metadata, members, versions, similarityReports, reviews; file GET streams application/pdf. IDs must be positive integers. Errors: 400 invalid ID, 401 token failure, 403 nonadviser, 404 not assigned/currently reviewable or missing file, 500 database/storage error.

Approve POST has no required body. Request-revision POST requires JSON `{ "remarks": "Clarify methodology.", "dueDate": "2026-12-01" }`: remarks must be nonblank; dueDate must be a real YYYY-MM-DD date that is not in the past. Success returns `{ success: true, message }`. In addition to common errors, 409 reports an already reviewed version, missing current version, or missing department head when forwarding.

Initial submission enters under_adviser_review. Adviser approval forwards to under_department_head_review. Adviser revision requests record reviews, revision_requests, notifications, and activity_logs. The existing backend has no student revised-version upload endpoint or department-head decision endpoint; this integration does not invent those transitions. Revision feedback is readable, and unsupported revision-upload actions are not offered.

## Authentication endpoints

Register JSON: first_name, last_name (nonblank, max 100 chars), valid email (max 254 chars), password (8–72 UTF-8 bytes), optional role restricted to student. Returns 201 with success, message, data.user; 400 invalid body, 409 duplicate email, 500 server error.

Login JSON: valid email and nonempty password. Returns success, message, data.user and data.token; 400 invalid input, 401 invalid credentials, 403 inactive account, 500 server error.

Current-user GET: no body/parameters. Returns success, message, data.user; 401 missing/invalid/inactive session or 500 server error. Safe user fields: id, first_name, last_name, email, role, is_active, created_at, updated_at.

Health GET returns a message. The existing database check returns success/data with SELECT 1, or a 500 database connection error.

## File uploads and error handling

Multer uses memory storage, one PDF, 20 MB limit. Stored objects remain private. Existing upload and review mutations use database transactions. Unexpected new read errors reach the centralized server handler and do not expose database details in responses.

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
