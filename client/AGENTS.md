# Frontend Architecture Audit and Refactoring

Read and strictly follow `client/AGENTS.md` before making any changes.

Your task is to audit, organize, and refactor the existing React + TypeScript frontend of my Research Repository Management System to follow clean, scalable, maintainable, and professional frontend architecture.

## 1. Scope and Restrictions

**ONLY modify files inside `client/`.**

Do NOT:
- Modify anything inside `backend/`.
- Modify database schemas.
- Change existing backend API endpoints.
- Remove working features.
- Change the current UI design or EVSU color scheme.
- Change the existing navigation or user workflows.
- Replace existing libraries unnecessarily.
- Install unnecessary dependencies.
- Introduce breaking changes.
- Rewrite the entire application from scratch.

Preserve all existing functionality.

## 2. Analyze Existing Structure

My current frontend structure is:

```text
client/
├── public/
├── src/
│   ├── assets/
│   ├── auth/
│   ├── components/
│   ├── config/
│   ├── contexts/
│   ├── data/
│   ├── hooks/
│   ├── layouts/
│   ├── pages/
│   ├── public/
│   ├── routes/
│   ├── services/
│   ├── types/
│   ├── App.tsx
│   ├── index.css
│   ├── main.tsx
│   └── theme.css
├── AGENTS.md
├── eslint.config.js
├── package.json
└── ...
```

Inspect all relevant existing files before making changes.

Do not recreate folders that already exist.

Keep the existing architecture wherever it is appropriate.

## 3. Organize TypeScript Types

Use the existing `src/types/` directory for shared TypeScript types and interfaces.

Examples of possible type files:

```text
src/types/
├── auth.types.ts
├── user.types.ts
├── manuscript.types.ts
├── review.types.ts
├── revision.types.ts
├── notification.types.ts
├── similarity.types.ts
└── api.types.ts
```

Create only the files actually required by the existing application.

Requirements:
- Find shared interfaces declared inside pages and components.
- Move reusable interfaces into the appropriate types files.
- Reuse existing types instead of duplicating them.
- Update all affected imports.
- Use `import type` for type-only imports.
- Avoid `any` wherever practical.
- Preserve existing API response structures.
- Keep component-specific types local.
- Avoid circular dependencies.
- Use accurate optional and nullable fields.
- Do not invent API properties.

Example:

Instead of declaring the same `Manuscript` interface in multiple pages, create one shared interface in `src/types/manuscript.types.ts`.

All pages, hooks, and services should import that shared type.

## 4. Organize Components

Inspect `src/components/`.

Identify:
- Duplicated UI components.
- Large components with multiple responsibilities.
- Repeated tables.
- Repeated forms.
- Repeated status badges.
- Repeated page headers.
- Repeated modal implementations.
- Repeated loading and empty states.

Extract reusable components where it meaningfully improves maintainability.

Recommended organization where appropriate:

```text
src/components/
├── ui/
├── common/
├── layout/
└── features/
    ├── manuscripts/
    ├── reviews/
    ├── revisions/
    └── notifications/
```

Do not move files unnecessarily or create empty folders.

Do not overengineer simple components.

Keep UI appearance and behavior unchanged.

## 5. Organize Pages

Inspect all pages under `src/pages/`.

This includes:
- Student pages
- Adviser pages
- Department Head pages
- Administrator pages
- Public repository pages

Pages should primarily compose reusable components and coordinate page-specific behavior.

Move complex reusable logic into appropriate hooks or services.

Move shared interfaces into `src/types/`.

Extract large reusable UI sections into components.

Do not create giant page components.

Do not split simple pages into excessive numbers of files.

Preserve all routes, page content, and existing interactions.

## 6. Organize API Services

Inspect `src/services/` and all existing API calls.

Requirements:
- Centralize reusable API requests.
- Avoid API endpoint URLs scattered throughout pages.
- Reuse the existing HTTP client.
- Preserve authentication headers and token handling.
- Use shared TypeScript request and response types.
- Handle errors consistently.
- Avoid duplicated request functions.
- Keep environment configuration centralized.

Possible service files:

```text
src/services/
├── authService.ts
├── manuscriptService.ts
├── reviewService.ts
├── revisionService.ts
├── notificationService.ts
└── repositoryService.ts
```

These are examples only.

Use the project's existing naming conventions.

Do not invent backend endpoints or modify backend files.

Do not replace working mock data with real API calls unless explicitly requested.

## 7. Organize Custom Hooks

Inspect `src/hooks/`.

Extract reusable stateful logic when beneficial.

Examples:
- Authentication state
- Manuscript fetching
- Pagination
- Search and filtering
- Notification state
- Form-related reusable behavior

Possible hooks:

```text
src/hooks/
├── useAuth.ts
├── useManuscripts.ts
├── usePagination.ts
└── useDebounce.ts
```

Create hooks only when needed.

Do not move every `useState` or `useEffect` into separate files.

Follow React's Rules of Hooks.

Prevent unnecessary API calls and effect loops.

## 8. Organize Context and Authentication

Inspect:
- `src/auth/`
- `src/contexts/`
- `src/routes/`

Identify overlapping responsibilities.

Ensure authentication state, providers, protected routes, and role-based navigation have clear ownership.

Do not duplicate authentication logic.

Preserve the existing login, logout, session persistence, and route protection behavior.

Do not weaken role-based access restrictions.

Do not change existing authentication contracts.

## 9. Organize Layouts

Inspect `src/layouts/`.

Maintain consistent layouts for:
- Student
- Adviser
- Department Head
- Administrator
- Public visitors

Reuse shared layout elements where practical.

Examples:
- Header
- Sidebar
- Navigation
- Page container
- Breadcrumbs

Do not duplicate the same layout logic unnecessarily.

Preserve role-specific navigation and permissions.

## 10. Organize Data and Configuration

Inspect:
- `src/data/`
- `src/config/`
- `src/public/`
- `src/assets/`

Keep:
- Mock data in appropriate data files.
- Configuration in config files.
- Static assets in appropriate asset directories.
- Reusable constants in an appropriate existing location.

Avoid hardcoded repeated values.

Do not move files merely to match a theoretical folder structure.

Verify the purpose of `src/public/` before modifying it.

## 11. Maintain Existing Design

Preserve:
- Existing EVSU color scheme.
- Current typography.
- Existing spacing and layouts.
- Button styling.
- Table styling.
- Card styling.
- Existing responsive behavior.
- All working user interactions.

Follow the icon policy in `client/AGENTS.md`.

Do not add decorative icons.

Do not add icons to every card, button, heading, or list item.

Do not change the UI design during architectural refactoring.

## 12. Responsive Design

Ensure refactored components continue to work on:
- Mobile
- Tablet
- Laptop
- Desktop

Avoid horizontal overflow and broken layouts.

Preserve existing responsive behavior.

Do not introduce fixed widths that break smaller screens.

## 13. Code Quality

Follow these rules:
- Use clear, descriptive names.
- Use functional React components.
- Follow existing TypeScript conventions.
- Avoid duplicated logic.
- Avoid deeply nested JSX.
- Avoid unnecessary abstractions.
- Remove unused imports.
- Remove dead code only when confirmed unused.
- Avoid unsafe type assertions.
- Use stable keys in lists.
- Avoid unnecessary state and effects.
- Keep files focused on a clear responsibility.

Prefer simple, maintainable solutions.

## 14. Update Frontend README

Create or update:

`client/README.md`

The README should accurately describe the actual frontend implementation.

Include:
1. Project Overview
2. Technology Stack
3. Installation Instructions
4. Development Commands
5. Environment Variables
6. Folder Structure
7. Application Routing
8. User Roles
9. Shared Components
10. API Integration
11. Mock Data
12. Styling and EVSU Theme
13. Build Instructions
14. Testing

When documenting:
- Inspect actual code.
- Do not invent features.
- Do not document unimplemented routes as working.
- Preserve useful existing documentation.
- Update the README when architecture, routing, setup, or major functionality changes.

## 15. Verification

After refactoring:

1. Verify all imports and exports.
2. Check TypeScript errors.
3. Run the configured lint command.
4. Run the frontend build.
5. Run relevant tests if available.
6. Verify that all existing routes remain registered.
7. Check that authentication and role-based access are preserved.
8. Verify no API contracts were changed.
9. Check for unused or duplicate files.
10. Confirm that no backend files were modified.

Fix errors introduced by the refactoring.

Do not claim visual testing or successful tests unless actually performed.

## 16. Implementation Strategy

Do not blindly move every file.

Follow this sequence:

**Phase 1 — Audit**
- Inspect the existing structure.
- Identify misplaced files and duplicated code.
- Identify shared TypeScript interfaces.
- Identify reusable components.
- Identify scattered API calls.
- Identify oversized files.

**Phase 2 — Refactor Types**
- Consolidate shared types.
- Remove duplicate interfaces.
- Update imports.
- Verify TypeScript compilation.

**Phase 3 — Refactor Services and Hooks**
- Consolidate repeated API logic.
- Extract reusable hooks.
- Preserve existing behavior.

**Phase 4 — Refactor Components and Pages**
- Extract meaningful reusable components.
- Reduce unnecessarily large files.
- Keep page behavior and appearance unchanged.

**Phase 5 — Review Layouts and Routes**
- Reduce duplication.
- Preserve navigation and authentication.

**Phase 6 — Documentation**
- Update `client/README.md`.
- Document the actual architecture.

**Phase 7 — Verification**
- Run available checks.
- Fix introduced errors.
- Review the final changes.

Make changes incrementally and avoid unrelated rewrites.

## 17. Final Report

When finished, provide:

1. Summary of the architecture improvements.
2. Files created.
3. Files moved.
4. Files modified.
5. Shared types consolidated.
6. Components extracted or reused.
7. Services and hooks reorganized.
8. README sections updated.
9. Tests and build results.
10. Any remaining issues.

## Final Instructions

**Only modify `client/`.**

Follow `client/AGENTS.md`.

Use the existing folders correctly.

Prioritize `src/types/` for shared TypeScript interfaces.

Keep services, components, hooks, contexts, routes, and pages organized according to their responsibilities.

Avoid spaghetti code and unnecessary abstractions.

Preserve the existing EVSU design, icon restrictions, functionality, routes, and API contracts.

Do not modify the backend.

Do not invent features or endpoints.

Update the frontend README to reflect actual changes.

The goal is a clean, maintainable, scalable React + TypeScript frontend without changing how the application currently looks or works.