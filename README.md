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

The backend is built with Node.js, Express, MySQL, and JWT-based authentication. The frontend is a Vite + React application. No Firebase, Cloudflare R2, or other storage provider is configured in the current project.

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

Do not commit your real `.env` file. Keep secrets only on your local machine.

## Database setup

This project uses MySQL and expects the database name:

```text
research_repository_system
```

The repository does not currently include a SQL dump file. Obtain the database export from the project owner or create the schema in MySQL Workbench before starting the app.

To set up MySQL locally:

1. Install MySQL and MySQL Workbench.
2. Open MySQL Workbench and connect to your local MySQL server.
3. Create the database if it does not already exist:

```sql
CREATE DATABASE research_repository_system;
```

4. Import the project SQL dump if you have one.
5. Verify the database exists and the tables were created.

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

This repository does not currently include Firebase or other cloud storage configuration. If storage is added later, it should be documented in the project environment variables and setup steps.