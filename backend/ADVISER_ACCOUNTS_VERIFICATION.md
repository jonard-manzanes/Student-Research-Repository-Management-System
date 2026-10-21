# Adviser accounts: implementation and verification

Verified on 2026-10-21.

## Changes

Both web and mobile now register advisers, load department-scoped pending requests, approve/reject with an optional reason, remove advisers through the backend, display server errors, refresh lists, and route approval notifications to Advisers. Existing student flows and UI styling remain in place. The manuscript-detail files specified by the user were not edited. Admin user management shows account approval separately from deactivation.

Shared endpoints: POST /api/auth/register now accepts role student or adviser; GET /api/head/adviser-requests; POST /api/head/adviser-requests/:id/approve; POST /api/head/adviser-requests/:id/reject; DELETE /api/head/advisers/:id. See README.md for payloads, response examples, validation and access rules.

## Database

Run npm run migrate:adviser-accounts from backend with the existing environment configuration. The migration ran successfully on the configured MySQL database and a repeat invocation also succeeded. It preserves existing users as approved and keeps is_active independent. Startup also runs the migration.

## Verification

- Web: npx tsc -b, npm run lint and npm run build passed (build has an existing chunk-size warning).
- Mobile: npx tsc --noEmit and npm run lint passed.
- Full backend npm test: 304 passed, 5 failed, 309 total.
- Full web npm test: 224 passed, 16 failed, 240 total.
- Final affected backend suites: 86 passed, 4 failed, 90 total (adviser accounts, auth validation, email verification, push payload/delivery, assignments, student manuscripts and head workspace). All four failures are among the same existing backend failures below.
- The database-backed new adviser test passed: registration role restriction, no program, verify email, head notifications, department isolation, pending/rejected login and token guards, approval conflicts, optional rejection reason, active assignment/review removal conflicts, deactivation, activity logging, rollback on logging failure, and unchanged student approval/verification. Unit tests also verify rejection/pending guards during login-code completion and current-user lookup. Mail delivery is mocked in integration tests.
- Temporary copies of the original tracked sources and tests were run for comparison. Every remaining failure below reproduced against the original sources; the baseline web head test received only the image-loader stubs needed to execute the original assertions. Relative paths in copied backend tests were adjusted to reach the existing web client.
- Unit HTTP suites now stub stored approved adviser state alongside their existing service/database mocks; the real guard remains exercised in database-backed tests. The shared-connection head fixture disables background grammar/similarity scheduling to prevent transaction overlap (those services have their own suites).
- SMTP delivery to a real inbox, actual phone push delivery and visual device/browser interaction were not verified. Push payload and database delivery tests passed with mocked transport.

## Existing backend failures

- anonymous public catalog exposes final-approved card metadata only
- anonymous QR verification returns approved version metadata and rejects stale or withdrawn approvals
- public QR verification preserves historical provenance and rejects unpublished records
- creates six accounts with login-compatible hashes and skips them on repeat
- expired revision resubmissions are blocked and only the responsible reviewer can extend each role deadline

## Existing web failures

- remaining sample administrator pages render sample records
- assigned adviser shows the online dot only while signed in, with the Assigned badge after the name
- spelling groups show frequency without hiding repeated misspellings; ignore and restore update counts
- ignore occurrence is version-bound and a save error leaves findings visible
- analytics omit department and missing keywords and render chronological trends
- head review details use breadcrumbs, compact workflow metadata and the required sidebar order
- head history consolidates matching revision decisions and preserves unmatched requests and analysis records
- resubmission requires server permission and retains historical feedback
- eligible resubmission opens the feedback panel and displays active feedback once above the PDF form
- tests\publicRepository.test.cjs
- public details show a publication record with abstract, keyword navigation, citation and research information
- PDF preview reads stay bearer-authenticated, uncached, and cancellable
- search and all advanced filters intersect without losing hidden authors or keywords
- repository query params combine filters and expose accessible advanced search state
- repository details are read-only and show real members and protected PDF actions
- repository services send student bearer identity, combined SQL filters and protected PDF requests

## Files changed

- backend/README.md
- backend/package.json
- backend/scripts/migrateAdviserAccounts.js
- backend/src/controllers/authController.js
- backend/src/controllers/headWorkspaceController.js
- backend/src/middleware/authMiddleware.js
- backend/src/models/adviserAssignmentModel.js
- backend/src/models/headWorkspaceModel.js
- backend/src/models/manuscriptModel.js
- backend/src/models/pushTokenModel.js
- backend/src/models/userModel.js
- backend/src/routes/headWorkspaceRoutes.js
- backend/src/server.js
- backend/src/services/adminUserService.js
- backend/src/services/adviserAccountService.js
- backend/src/services/adviserAssignmentService.js
- backend/src/services/emailVerificationService.js
- backend/src/services/pushNotificationService.js
- backend/src/utils/accountStatus.js
- backend/src/utils/authValidation.js
- backend/tests/abstractSuggestions.test.js
- backend/tests/adminActivityLogs.test.js
- backend/tests/adminDashboard.test.js
- backend/tests/adminRepository.test.js
- backend/tests/adminUsers.test.js
- backend/tests/adviserAbstractSummary.test.js
- backend/tests/adviserAccounts.test.js
- backend/tests/changePassword.test.js
- backend/tests/digitalPreservation.test.js
- backend/tests/emailVerification.test.js
- backend/tests/grammarIgnores.test.js
- backend/tests/grammarIntegration.test.js
- backend/tests/headWorkspace.test.js
- backend/tests/helpers/approvedAdviserSession.js
- backend/tests/historicalAnalysis.test.js
- backend/tests/pdfMetadata.test.js
- client/README.md
- client/src/components/workspace/HeadAdviserAccountRequests.tsx
- client/src/pages/AdviserRegisterPage.tsx
- client/src/pages/administrator/User_Management.tsx
- client/src/pages/department_head/Advisers.tsx
- client/src/pages/department_head/Notifications.tsx
- client/src/services/authService.ts
- client/src/services/headWorkspaceService.ts
- client/src/types/User.ts
- client/src/types/admin.ts
- client/src/types/headWorkspace.ts
- client/tests/headWorkspace.test.cjs
- mobile/README.md
- mobile/src/app/register-adviser.tsx
- mobile/src/components/head-adviser-requests.tsx
- mobile/src/components/push-notification-router.tsx
- mobile/src/components/repository-ui.tsx
- mobile/src/data/repository.ts
- mobile/src/screens/staff/advisers.tsx
- mobile/src/services/auth-api.ts
- mobile/src/services/head-workspace-api.ts
- mobile/src/services/notifications-api.ts

- backend/ADVISER_ACCOUNTS_VERIFICATION.md (this report)
