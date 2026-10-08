# AGENTS.md — Backend Development Rules

## 1. Project Context

This backend belongs to the Research Repository Management System.

Technology:
- Node.js
- Express.js
- JavaScript
- Database: use the database and ORM/query library already configured in the project
- REST API

Before modifying any code, inspect `package.json`, `src/server.js`, the database configuration, and the relevant existing files.

Do not assume a specific database or ORM without verifying it.

## 2. Scope

All backend development must remain inside `backend/`.

**Do not modify the frontend/client directory unless explicitly requested.**

Do not modify unrelated files, remove working functionality, or introduce breaking changes without authorization.

## 3. Folder Organization

Follow the existing architecture:

```text
backend/
├── src/
│   ├── config/
│   ├── controllers/
│   ├── db/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── validators/
│   └── server.js
├── tests/
├── .env.example
├── AGENTS.md
├── README.md
└── package.json
```

The additional folders shown are optional. Create them only when needed.

### Controllers

Location: `src/controllers/`

Responsibilities:
- Handle incoming HTTP requests.
- Read validated request data.
- Call appropriate services.
- Return consistent HTTP responses.
- Forward errors to the error-handling middleware.

Avoid:
- Complex business logic.
- Large database queries.
- Duplicated validation.
- Unrelated responsibilities.

### Routes

Location: `src/routes/`

Responsibilities:
- Define API endpoints.
- Connect routes to controllers.
- Apply authentication and authorization middleware.
- Apply validation middleware where appropriate.

Do not implement business logic inside route files.

Group related routes by feature.

### Services

Location: `src/services/`

Responsibilities:
- Implement business logic.
- Coordinate database operations.
- Handle manuscript workflows.
- Manage review and approval processes.
- Implement reusable operations.

Example services:
- manuscriptService.js
- reviewService.js
- revisionService.js
- notificationService.js
- similarityService.js

Use services when the logic is complex or reusable. Simple operations do not require unnecessary abstractions.

### Models

Location: `src/models/`

Responsibilities:
- Define data models and relationships where supported.
- Handle model-level data behavior.
- Follow the project's existing database conventions.

Do not place HTTP request handling inside models.

### Database

Location: `src/db/`

Responsibilities:
- Database connections.
- Database configuration.
- Existing database utilities.
- Migration and seeding support where applicable.

Follow the project's actual database library and migration conventions.

### Middleware

Location: `src/middleware/`

Responsibilities:
- Authentication.
- Role-based authorization.
- Request validation integration.
- Error handling.
- Security-related request processing.

### Validators

Location: `src/validators/`

Responsibilities:
- Validate request bodies.
- Validate query parameters.
- Validate route parameters.
- Define reusable validation schemas.

Use the validation library already installed. Do not install another one without a reason.

### Utils

Location: `src/utils/`

Only place genuinely reusable, general-purpose helper functions here.

Do not use `utils/` as a dumping ground for business logic.

### Config

Location: `src/config/`

Store non-secret application configuration here.

Read secrets and environment-specific values from environment variables.

## 4. Clean Architecture Rules

Always maintain separation of concerns.

Preferred request flow:

```text
HTTP Request
    ↓
Route
    ↓
Authentication / Authorization / Validation
    ↓
Controller
    ↓
Service
    ↓
Model / Database
    ↓
HTTP Response
```

Rules:
1. Keep controllers thin.
2. Keep routes focused on endpoint registration.
3. Put complex business logic in services.
4. Avoid duplicated code.
5. Avoid unnecessary abstractions.
6. Do not create giant files.
7. Do not mix unrelated features.
8. Use meaningful names.
9. Preserve existing conventions.
10. Refactor only what is necessary for the task.

Do not create new folders or classes simply to increase the number of architectural layers.

## 5. Naming Conventions

Follow existing JavaScript module conventions.

Recommended filenames:
- manuscriptController.js
- manuscriptRoutes.js
- manuscriptService.js
- authMiddleware.js
- validateManuscript.js

Conventions:
- Variables and functions: camelCase
- Classes: PascalCase
- Constants: UPPER_SNAKE_CASE where appropriate
- Files: follow the project's existing naming style
- API paths: lowercase, preferably plural resource names

Use descriptive and consistent names.

## 6. API Development Standards

Follow RESTful API conventions.

Use appropriate HTTP methods:
- GET: retrieve data
- POST: create data or perform an action
- PATCH/PUT: update data
- DELETE: delete data

Use appropriate HTTP status codes:
- 200: OK
- 201: Created
- 204: No Content
- 400: Bad Request
- 401: Unauthenticated
- 403: Forbidden
- 404: Not Found
- 409: Conflict
- 422: Validation Error
- 429: Too Many Requests
- 500: Internal Server Error

Prefer consistent JSON responses.

Example success:

```json
{
  "success": true,
  "message": "Operation completed successfully.",
  "data": {}
}
```

Example failure:

```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": {}
}
```

If the project already uses a response format, preserve it.

Never introduce breaking response changes without authorization.

## 7. Authentication and Authorization

Follow the authentication mechanism already implemented.

Enforce access control on the backend.

Expected application roles may include:
- Student
- Adviser
- Department Head
- Administrator
- Public user

Role permissions must follow existing application requirements.

Never assume that an authenticated user can access every manuscript, review, or report.

Verify ownership and resource-level access where applicable.

Public endpoints must not expose private manuscript files or confidential information.

## 8. Database Rules

Before changing the database:
- Inspect existing models and schema.
- Identify affected relationships.
- Check existing migrations.
- Preserve referential integrity.
- Avoid unnecessary schema modifications.

Use transactions for related database operations that must succeed or fail together.

Never run destructive operations without explicit authorization.

Do not truncate, drop, or reset tables as part of normal development.

Do not manually change production data.

## 9. File Upload Rules

For manuscript uploads:
- Validate allowed file types.
- Validate file sizes.
- Use safe filenames.
- Prevent path traversal.
- Store files using the project's configured storage system.
- Restrict unauthorized file access.
- Preserve manuscript version history.
- Handle upload failures safely.

Do not expose private storage directories publicly.

## 10. Error Handling

Use centralized error-handling middleware.

Rules:
- Handle expected application errors consistently.
- Return meaningful HTTP status codes.
- Avoid exposing stack traces in production.
- Do not expose database credentials.
- Do not silently swallow exceptions.
- Log relevant errors without exposing sensitive data.

Follow the existing asynchronous error-handling approach.

## 11. Testing and Verification

Whenever backend functionality changes:
- Add or update relevant tests.
- Test successful operations.
- Test invalid inputs.
- Test unauthorized requests.
- Test role restrictions.
- Test database-related errors.
- Test affected workflows.

Use the test framework configured in `package.json`.

Do not claim tests passed unless they were executed successfully.

## 12. README.md — Mandatory Documentation

**The backend README must stay synchronized with the actual implementation.**

Location:

`backend/README.md`

If the README does not exist, create it.

Whenever an agent changes backend functionality, it must inspect the README and update all affected sections.

### Required README Sections

Maintain the following sections where applicable:

1. Project Overview
2. Technology Stack
3. Installation Instructions
4. Environment Variables
5. Database Configuration
6. Project Folder Structure
7. Authentication
8. Roles and Permissions
9. API Endpoints
10. API Request and Response Examples
11. Manuscript Workflow
12. File Uploads
13. Error Handling
14. Testing
15. Troubleshooting

### API Endpoint Documentation

Every implemented API endpoint must be documented.

For each endpoint, include:
- HTTP method
- Full API path
- Description
- Authentication requirement
- Authorized roles
- Path parameters
- Query parameters
- Request body
- Validation requirements
- Success response
- Error responses

Use a Markdown table for the API overview.

Example:

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | /api/manuscripts | List manuscripts | Required |
| POST | /api/manuscripts | Submit manuscript | Required |
| GET | /api/manuscripts/:id | View manuscript | Required |
| PATCH | /api/manuscripts/:id | Update manuscript | Required |

These endpoints are illustrative only. Do not document them as implemented unless verified in the code.

### Detailed Endpoint Example

#### Submit Manuscript

`POST /api/manuscripts`

Authentication: Required

Authorized roles: Student, subject to resource permissions

Content-Type: multipart/form-data

Example request:

```text
title: Sample Research Title
abstract: Research abstract
keywords: research, repository
file: manuscript.pdf
```

Example response:

```json
{
  "success": true,
  "message": "Manuscript submitted successfully.",
  "data": {
    "id": 1,
    "title": "Sample Research Title"
  }
}
```

The documentation must reflect the real implementation rather than these illustrative examples.

## 13. Automatic README Update Rules

When adding an endpoint:
1. Add it to the API summary table.
2. Document request parameters.
3. Document authentication and role requirements.
4. Add response examples.
5. Document validation and error cases.

When modifying an endpoint:
1. Update its existing documentation.
2. Update request and response examples.
3. Remove obsolete fields.
4. Explain breaking changes where relevant.

When deleting an endpoint:
1. Remove outdated documentation or mark it deprecated.
2. Update related examples and references.

When changing the database:
1. Update database documentation.
2. Document important table or relationship changes.
3. Update setup instructions if migrations change.

When adding environment variables:
1. Update `.env.example` with safe placeholders.
2. Explain the variables in README.
3. Never include actual credentials.

When modifying architecture:
1. Update the documented folder structure if needed.
2. Explain important new modules.
3. Remove outdated architecture descriptions.

When changing authentication or permissions:
1. Update authentication documentation.
2. Update role-permission information.
3. Update affected endpoint documentation.

**Never invent endpoint details, database tables, permissions, or response formats. Verify them from actual code.**

## 14. Documentation Verification

Before completing backend work:

1. Inspect actual Express route registrations.
2. Verify route prefixes and HTTP methods.
3. Inspect controllers and validation.
4. Inspect authentication and authorization middleware.
5. Inspect response structures.
6. Compare implementation against README.
7. Update outdated documentation.
8. Remove duplicate endpoint entries.
9. Preserve unrelated useful documentation.

Do not claim an endpoint exists merely because a controller function exists.

Only document an endpoint as implemented when it is registered and reachable through the application's route structure.

If an endpoint is planned but not implemented, clearly label it as planned.

## 15. Agent Execution Workflow

For every backend development task:

### Step 1 — Inspect
- Read `AGENTS.md`.
- Read `package.json`.
- Inspect `src/server.js`.
- Inspect relevant routes, controllers, services, and models.
- Read relevant README sections.

### Step 2 — Implement
- Identify the correct folder.
- Reuse existing code.
- Keep files focused.
- Follow the existing database architecture.
- Avoid unrelated changes.

### Step 3 — Verify
- Check imports and exports.
- Check route registrations.
- Check validation.
- Check authentication and permissions.
- Run relevant safe tests.
- Review changed files.

### Step 4 — Document
- Update README.md where needed.
- Document new and modified endpoints.
- Update environment and database documentation.
- Ensure examples match actual behavior.

### Step 5 — Report
Summarize:
- Files created.
- Files modified.
- Endpoints added or changed.
- Database changes.
- README updates.
- Tests performed.
- Remaining issues.

## 16. Final Rules

1. Modify only the backend unless explicitly instructed otherwise.
2. Always inspect existing code first.
3. Use the correct folders.
4. Keep controllers thin.
5. Keep business logic organized.
6. Avoid spaghetti code.
7. Avoid duplicate implementations.
8. Preserve working functionality.
9. Validate untrusted inputs.
10. Enforce backend authorization.
11. Never expose secrets.
12. Never perform destructive database operations without approval.
13. Automatically update README when backend behavior changes.
14. Document actual endpoints, not imaginary ones.
15. Keep code simple, secure, readable, and maintainable.