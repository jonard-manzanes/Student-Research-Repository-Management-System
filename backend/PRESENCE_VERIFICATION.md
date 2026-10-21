# Session-aware online presence

Verified on 2026-10-21.

## Behavior

Account activation remains users.is_active. Online status is derived from indexed MySQL session rows: active approved account, unrevoked token, token not expired, heartbeat within 120 seconds. Web and mobile heartbeat every 60 seconds. A successful password/code login creates a session immediately. Logout revokes only that token, so other logins stay online. Missing heartbeats, closed clients and JWT expiry require no logout event or periodic boolean update to show offline. Heartbeat timestamps update at most once per 30 seconds per token.

New JWTs have distinct random jti claims and are rejected on protected routes after revocation. Raw tokens are never stored (only SHA-256 hashes). Legacy tokens without jti can join presence on heartbeat without forced logout at deployment. Their existing authentication behavior is preserved until expiry, but logout prevents their presence from being revived. Browser tabs sharing one saved token share that session; storage events synchronize logout. Mobile checks in on foreground resume and pauses in the background.

## Migration and endpoints

Run npm run migrate:presence from backend, or restart the backend to apply it automatically before listening. The migration ran successfully on the configured MySQL database and is idempotent; repeat execution and preservation of account access/session state were tested in disposable database fixtures. It adds user_presence_sessions and retains the legacy last_seen_at column.

- POST /api/presence/heartbeat: check in using the verified token.
- POST /api/presence/offline: revoke the verified token only; response shows aggregate remaining presence.
- GET /api/presence/me: current user's aggregate {online,activeSessions}.

See README.md, Online presence, for schema, access, response examples, timeout behavior, legacy-token compatibility, errors and cleanup. Existing assignment.adviser_online uses the shared query and includes mobile activity.

## Checks

- Backend focused checks: 39/39 passed (11 new presence integration tests plus assignment, email-verification and login-code suites).
- Web presence/lifecycle tests: 4/4 passed.
- Mobile presence/API/auth-context lifecycle tests: 4/4 passed using npm run test:presence.
- Web npm run lint and npm run build passed; the build includes tsc -b. The existing bundle-size warning remains.
- Mobile npm run lint and npx tsc --noEmit passed.
- Full backend npm test (before adding the final cleanup-only test): 314 passed, 5 failed, 319 total.
- Full web npm test: 228 passed, 16 failed, 244 total.
- All remaining failures below exactly match failures previously reproduced against the original code and recorded in ADVISER_ACCOUNTS_VERIFICATION.md. No new failure names appeared.
- git diff --check passed for both repositories.

Coverage includes successful password/code login and restore, concurrent web/mobile sessions, one/all-session logout, token expiry, disconnection timeouts, reconnect, in-flight heartbeat/logout races, stale response cleanup, cross-tab storage changes, inactive/unapproved/unauthenticated denial, forged body fields, database-error sanitization, no writes to is_active, throttled timestamp writes, UTC storage, migration repeatability and bounded expired-row cleanup. Backend tests use real MySQL disposable databases; client lifecycle tests use browser/native/network doubles. Physical phone force-close, browser interaction and real network disconnection were not manually tested.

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

## Files changed for presence

- backend/scripts/migratePresence.js
- backend/src/controllers/authController.js
- backend/src/controllers/presenceController.js (new)
- backend/src/middleware/authMiddleware.js
- backend/src/models/adviserAssignmentModel.js
- backend/src/models/presenceModel.js (new)
- backend/src/routes/presenceRoutes.js
- backend/src/services/presenceService.js (new)
- backend/src/server.js
- backend/tests/presence.test.js (new)
- backend/tests/adviserAssignments.test.js
- backend/tests/emailVerification.test.js
- backend/tests/loginCode.test.js
- backend/tests/headWorkspace.test.js
- backend/README.md
- backend/PRESENCE_VERIFICATION.md (this report)
- client/src/contexts/AuthContext.tsx
- client/src/services/presenceService.ts
- client/tests/presence.test.cjs (new)
- client/README.md
- mobile/src/services/presence-api.ts (new)
- mobile/src/services/session-presence.ts (new)
- mobile/src/state/demo-context.tsx
- mobile/scripts/test-presence.cjs (new)
- mobile/package.json
- mobile/README.md
