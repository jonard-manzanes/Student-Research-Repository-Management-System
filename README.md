# Student Research Repository Management System

This project manages the student research workflow from manuscript submission to repository verification. It supports role-based access for students, advisers, department heads, and administrators.

Student
  ↓
Submit Manuscript
  ↓
Adviser Review
  ↓
Revision if required
  ↓
Adviser Approval
  ↓
Department Head Review
  ↓
Revision if required
  ↓
Department Head Approval
  ↓
Repository / QR Verification

## Project overview

The system currently includes:

- Student registration and login
- Manuscript submission and version tracking
- Adviser review workflows
- Revision requests to students
- Department head approval and reporting
- Administrator user and system management

The backend is built with Node.js, Express, MySQL, and JWT-based authentication. The frontend is a Vite + React application. Manuscript PDFs are uploaded to Cloudflare R2 by the backend; submission authors, programs, departments, and advisers are loaded from the existing MySQL records.

## Requirements

Before you begin, install the following:

- Node.js LTS (18+ recommended)
- npm (included with Node.js)
- MySQL Server
- MySQL Workbench
- Git

## Project structure

```text
Student-Research-Repository-Management-System/
├── backend/
│   ├── .env
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   └── node_modules/ (generated locally)
├── client/
│   ├── package.json
│   ├── src/
│   └── node_modules/ (generated locally)
├── README.md
└── .gitignore (if used in your local setup)
```

## Clone or download

```bash
git clone YOUR_REPOSITORY_URL
cd Student-Research-Repository-Management-System
```

## Frontend setup

Install the frontend dependencies:

```bash
cd client
npm install
```

This installs the packages declared in `client/package.json`.

## Backend setup

Install the backend dependencies:

```bash
cd ../backend
npm install
```

This installs the packages declared in `backend/package.json`.

## Environment variables

The backend expects a local `.env` file in `backend/`.

Copy the example file and update it with your local values:

```bash
cd backend
copy .env.example .env
```

Example values are shown in `backend/.env.example`.

Required variables for the current project:

- `PORT` - backend port (default: `5000`)
- `DB_HOST` - MySQL host (usually `localhost`)
- `DB_USER` - MySQL username
- `DB_PASSWORD` - MySQL password
- `DB_NAME` - database name (`research_repository_system`)
- `DB_PORT` - MySQL port (`3306`)
- `JWT_SECRET` - secret key used for JWT authentication
- `R2_ACCOUNT_ID` - Cloudflare account ID used by the R2 bucket
- `R2_ACCESS_KEY_ID` - Cloudflare R2 access key
- `R2_SECRET_ACCESS_KEY` - Cloudflare R2 secret key
- `R2_BUCKET_NAME` - Cloudflare R2 bucket name (`research-repository-pdfs`)
- `R2_ENDPOINT` - Cloudflare R2 S3 endpoint

The manuscript upload flow stores the PDF in Cloudflare R2 and keeps its file name and R2 reference in the existing `manuscript_versions` table. Author selections are saved to `manuscript_members`, and the selected adviser is saved to `manuscripts.adviser_id`. The selected program and department update the submitting student's existing `users.program_id` and `users.department_id` profile fields; no new database or tables are created. Students can save and update drafts, then submit a saved draft without creating a duplicate manuscript record.

Adviser review endpoints require an authenticated adviser and scope manuscript lists, details, PDFs, and review actions to that adviser's assigned manuscripts in `under_adviser_review`. Approvals and revision requests use the existing review, revision request, notification, and activity log tables. Student submissions enter `under_adviser_review`; drafts remain in `draft`.

Do not commit your real `.env` file. Keep secrets only on your local machine.

## Database setup

This project uses MySQL and expects the database name:

```text
research_repository_system
```

The repository includes the existing schema dump at `backend/research_repository_system`. Use it as the source of truth for the existing `research_repository_system` database. Do not create a replacement database or import the dump over a database containing data you need to keep.

To connect the app to the existing database:

1. Install MySQL and MySQL Workbench.
2. Open MySQL Workbench and connect to your local MySQL server.
3. Verify the existing `research_repository_system` database and its tables are present.
4. Set `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `DB_PORT` in `backend/.env` to match that database.

The app configuration in `backend/src/db/database.js` reads values from `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `DB_PORT`.

## Running the project

Start the backend in one terminal:

```bash
cd backend
npm run dev
```

Start the frontend in another terminal:

```bash
cd client
npm run dev
```

The backend runs on the port defined in `PORT` (default `http://localhost:5000`).
The frontend runs with Vite's default development server (`http://localhost:5173`).

## Testing

There are currently no project-wide automated test scripts defined in the frontend or backend `package.json` files. Use the app manually and verify the login, submission, and review flow in the browser.

## Common problems

### MySQL connection fails

- Check that MySQL is running.
- Confirm the values in `backend/.env` match your local MySQL setup.
- Make sure the database `research_repository_system` exists.
- Verify the MySQL user has access to that database.

### JWT errors

- Make sure `JWT_SECRET` is set in `backend/.env`.
- Restart the backend after changing the environment file.

### Frontend cannot reach the backend

- Confirm the backend is running on the expected port.
- Check the browser console and network tab.
- Make sure CORS is enabled on the backend.

## Notes

The manuscript submission choices come from active student/adviser users and the existing `programs` and `departments` tables. The program list is filtered by the selected department, and the adviser list is filtered to that department.