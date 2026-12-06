# Configuration instructions

Use this guide with the [dependency list](DEPENDENCIES.md). Commands use PowerShell from the repository root unless specified otherwise.

## 1. Prerequisites and installation

Use Node.js 22.13+ on the 22.x line, or a compatible newer release, npm, and MySQL 8.0. The schema dump was exported from MySQL 8.0.46. Git and MySQL Workbench are useful setup tools.

```powershell
node --version
npm --version
npm --prefix backend ci
npm --prefix client ci
# Optional
npm --prefix mobile ci
```

Each application has its own manifest and lockfile; there is no root npm workspace. If PowerShell blocks script shims, use `npm.cmd` and `npx.cmd`.

## 2. Database setup

For an existing installation, use its existing database and back it up before starting this checkout. Do not import the dump over data you need to retain: it contains `DROP TABLE IF EXISTS` statements.

For a fresh installation, create an empty database named `research_repository_system`. In MySQL Workbench, select Server > Data Import > Import from Self-Contained File, choose [backend/research_repository_system.sql](backend/research_repository_system.sql), and select the empty database as the target schema.

Configure a MySQL account with permissions for application queries and startup migrations. The backend runs migrations before listening and exits if initialization fails. Review the scripts referenced in `backend/src/server.js` before upgrading an existing installation; server startup changes the schema.

Academic departments, programs, and users must exist for the relevant workflows. Inspect `backend/scripts/seedAcademics.js` and `backend/scripts/seedUsers.js` before running `npm run seed:academics` or `npm run seed:users` from `backend/`; these commands write records.

## 3. Backend environment

Create `backend/.env` only if it does not already exist. You can copy `backend/.env.example` as a starting point, but replace its machine-specific values and remove duplicate assignments. This is a clean baseline:

```dotenv
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=repository_app
DB_PASSWORD=replace-with-your-database-password
DB_NAME=research_repository_system
JWT_SECRET=replace-with-a-long-random-secret
PUBLIC_APP_ORIGIN=http://localhost:5173
R2_ACCOUNT_ID=replace-with-account-id
R2_ACCESS_KEY_ID=replace-with-access-key
R2_SECRET_ACCESS_KEY=replace-with-secret-key
R2_BUCKET_NAME=research-repository-pdfs
R2_ENDPOINT=https://replace-with-account-id.r2.cloudflarestorage.com
```

Keep `.env` private. Never put backend secrets into browser code or `EXPO_PUBLIC_*` variables. Run backend scripts from `backend/` so dotenv loads the correct file. Restart the backend after changes.

| Setting | Purpose |
|---|---|
| `PORT` | API port; default `5000`. |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection and schema. |
| `DB_PORT` | MySQL port; default `3306`. |
| `JWT_SECRET` | Required for authentication tokens. |
| `PUBLIC_APP_ORIGIN` | Web origin for repository and verification links; use public HTTPS when hosted. |
| `ADVISER_CODE_SECRET` | Optional join-code secret; falls back to `JWT_SECRET`. |
| `NODE_ENV` | Set to `production` for production; affects email failure behavior. |

The example also includes `PUBLIC_APP_URL`; current backend source uses `PUBLIC_APP_ORIGIN`, so set the latter explicitly.

## 4. PDF storage

Create a private Cloudflare R2 bucket and credentials with the object access needed to upload, read, and delete manuscripts. Configure all five `R2_*` settings above, including the account ID and S3 endpoint. Uploads require R2; the permanent local copy does not replace it.

| Setting | Default / purpose |
|---|---|
| `LOCAL_MANUSCRIPT_DIR` | `backend/uploads/manuscripts`; permanent private PDF copies. |
| `PDF_CACHE_DIR` | `backend/.cache/processing-pdfs`; temporary processing cache. |
| `PDF_CACHE_TTL_SECONDS` | `86400`. |
| `PDF_CACHE_MAX_BYTES` | `536870912`. |
| `PDF_PREVIEW_LOG` | Set `true` for preview diagnostics. |

The backend must be able to write these directories. Keep them private and use persistent storage for permanent PDFs. Back up the database, R2 objects, and local manuscripts. PDF uploads are limited to 50 MB.

## 5. Email and authentication policy

```dotenv
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-user
SMTP_PASSWORD=your-smtp-password
SMTP_FROM="Research Repository <no-reply@example.com>"
REQUIRE_EVSU_EMAIL=true
```

Use a sender accepted by your provider. `SMTP_SECURE=true` enables implicit TLS, typically on port 465; port 587 normally uses `false`. Authentication is configured when `SMTP_USER` is supplied.

Without `SMTP_HOST` and `SMTP_FROM`, non-production delivery uses console output; production throws a delivery error. Verify actual delivery for registration, login codes, and password recovery.

`REQUIRE_EVSU_EMAIL` defaults to true; set `false` to allow other valid domains. The policy covers web and mobile, including existing accounts. Inspect `backend/src/config/auth.js` for registration verification policy, and `client/src/config/auth.ts` / `mobile/src/config/auth.ts` for client sign-in verification switches. Code-based client changes require rebuilding.

## 6. Optional analysis and push services

| Setting | Purpose / default |
|---|---|
| `LANGUAGETOOL_URL` | Self-hosted LanguageTool base URL, e.g. `http://localhost:8081`, without `/v2`. |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Configure both for AI assistance; choose a model available to your account. |
| `GRAMMAR_AI_VALIDATION_ENABLED` | Set `false` to disable AI grammar validation. |
| `GRAMMAR_CHECKER_VERSION` | Grammar cache version marker; default `6.6`. |
| `GRAMMAR_JOB_TIMEOUT_SECONDS` | Default `7200`. |
| `PUSH_NOTIFICATIONS_ENABLED` | Set `false` to disable backend push polling. |
| `PUSH_POLL_INTERVAL_MS` | Default `15000`. |
| `EXPO_ACCESS_TOKEN` | Optional token for Expo push requests. |

Install and run LanguageTool separately; npm does not install this service. Running its Java server requires Java. AI features need provider connectivity and credentials. Mobile push needs device permissions and native credentials for your Expo project; review `mobile/app.json`, `mobile/google-services.json`, and `mobile/eas.json` for your own builds.

## 7. Web app

Start these in separate terminals:

```powershell
npm --prefix backend run dev
```

```powershell
npm --prefix client run dev
```

Open Vite's printed URL, normally `http://localhost:5173`. The browser client uses its current origin. `client/vite.config.ts` proxies `/api` to `http://localhost:5000` in development and preview. Update both proxy targets if changing the backend port.

For deployment, run `npm --prefix client run build` and serve `client/dist`. Configure your hosting reverse proxy to forward `/api` to the backend and an SPA fallback to `index.html`. Vite's development proxy is not included in the built files. Set `PUBLIC_APP_ORIGIN` to your public HTTPS web origin.

## 8. Optional mobile app

Create or edit `mobile/.env.local`:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.10:5000
EXPO_PUBLIC_WEB_URL=http://192.168.1.10:5173
```

Replace the IP with the backend computer's LAN address for a physical phone. Use the same network and allow the backend port through the firewall. Android emulators commonly use `http://10.0.2.2:5000`. A phone's `localhost` refers to the phone.

The API value is an origin without `/api`. If omitted, mobile defaults to `https://api.j-techautomation.online`. The web origin controls citation links; if omitted, it is derived from the API origin by removing an `api.` hostname prefix.

```powershell
npm --prefix mobile start
```

Use an SDK 57-compatible Expo client or native development build. `npm --prefix mobile run android` needs Android SDK/JDK tooling. `npm --prefix mobile run ios` needs macOS/Xcode. `npm --prefix mobile run web` provides a browser preview.

Restart Expo after environment changes; installed apps need rebuilding and reinstalling. Review EAS environment values: `mobile/eas.json` explicitly sets the hosted API URL in the `preview` profile. See [mobile/API_SETUP.md](mobile/API_SETUP.md).

## 9. Verification and troubleshooting

After successful server initialization, open `http://localhost:5000/` for the API response and `http://localhost:5000/api/test-db` for a database query. Check login, email, uploads/downloads, submissions, and role-based reviews. Automated commands are listed in [README.md](README.md#validation).

| Symptom | Check |
|---|---|
| Schema initialization fails | MySQL service, schema, credentials, migration permissions, and startup error. |
| Web API requests fail | Backend port and Vite proxy; hosted builds need their own reverse proxy. |
| JWT error | Nonempty `JWT_SECRET`; restart backend. |
| Upload fails | R2 settings, bucket permissions, directory write access, PDF validity, and 50 MB limit. |
| Email missing | SMTP credentials, authorized sender, delivery logs, spam folder. |
| Grammar or AI fails | Service availability, provider key/model, and outbound connectivity. |
| Mobile cannot connect | LAN/hosted URL, firewall, Expo restart, and build environment overrides. |
