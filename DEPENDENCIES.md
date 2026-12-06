# Dependency list

Direct dependencies declared in each package manifest. Version ranges below come from `package.json`; the corresponding `package-lock.json` records exact resolved versions and transitive dependencies. Run `npm ci` in each application directory to install its locked dependency tree. There is no root npm workspace.

## Runtime and services

| Requirement | Use |
|---|---|
| Node.js 22.13+ on the 22.x line, or a compatible newer release | Backend, Vite, and Expo; inspect locked package engines when changing Node versions |
| npm | Install dependencies and run scripts |
| MySQL 8.0 | Existing schema dump was generated from MySQL 8.0.46 |
| Cloudflare R2 bucket and API credentials | Manuscript PDF uploads and retrieval |
| SMTP server | Verification, sign-in codes, and password recovery email |
| Self-hosted LanguageTool | Grammar checking when configured |
| OpenAI API credentials and configured model | AI suggestions and analysis when configured |
| Expo-compatible device or emulator | Mobile development; native Android builds need Android SDK/JDK, native iOS builds need macOS/Xcode |

MySQL Workbench and Git are useful setup tools. Java is needed if running LanguageTool directly as a Java server. See [configuration instructions](CONFIGURATION.md) for feature-specific settings.

## backend

Source: [backend/package.json](backend/package.json).

### Application dependencies

| Package | Declared version |
|---|---|
| `@aws-sdk/client-s3` | `^3.31.0` |
| `bcrypt` | `^6.0.0` |
| `bcryptjs` | `^3.0.2` |
| `cors` | `^2.8.6` |
| `dotenv` | `^18.0.5` |
| `exceljs` | `^4.4.0` |
| `express` | `^5.2.1` |
| `jsonwebtoken` | `^9.0.3` |
| `multer` | `^2.0.0` |
| `mysql2` | `^3.24.5` |
| `nodemailer` | `^6.10.1` |
| `pdfjs-dist` | `^6.4.299` |
| `pdfkit` | `^0.20.2` |
| `qrcode` | `^1.5.4` |

### Development dependencies

| Package | Declared version |
|---|---|
| `nodemon` | `^3.1.14` |

## client

Source: [client/package.json](client/package.json).

### Application dependencies

| Package | Declared version |
|---|---|
| `@tailwindcss/vite` | `^4.3.3` |
| `jsqr` | `^1.4.0` |
| `lucide-react` | `^1.53.0` |
| `react` | `^19.2.8` |
| `react-dom` | `^19.2.8` |
| `react-router` | `^8.4.0` |
| `tailwindcss` | `^4.3.3` |

### Development dependencies

| Package | Declared version |
|---|---|
| `@eslint/js` | `^10.0.1` |
| `@types/node` | `^24.13.3` |
| `@types/react` | `^19.2.18` |
| `@types/react-dom` | `^19.2.7` |
| `@vitejs/plugin-react` | `^6.1.1` |
| `eslint` | `^10.10.0` |
| `eslint-plugin-react-hooks` | `^7.1.1` |
| `eslint-plugin-react-refresh` | `^0.5.6` |
| `globals` | `^17.12.0` |
| `typescript` | `~6.0.2` |
| `typescript-eslint` | `^8.69.0` |
| `vite` | `^8.3.0` |

## mobile

Source: [mobile/package.json](mobile/package.json).

### Application dependencies

| Package | Declared version |
|---|---|
| `@expo/ui` | `~57.0.24` |
| `expo` | `~57.0.29` |
| `expo-asset` | `~57.0.20` |
| `expo-build-properties` | `~57.0.22` |
| `expo-camera` | `~57.0.6` |
| `expo-clipboard` | `~57.0.2` |
| `expo-constants` | `~57.0.22` |
| `expo-device` | `~57.0.2` |
| `expo-document-picker` | `~57.0.3` |
| `expo-file-system` | `~57.0.7` |
| `expo-font` | `~57.0.4` |
| `expo-glass-effect` | `~57.0.4` |
| `expo-image` | `~57.0.5` |
| `expo-image-picker` | `~57.0.20` |
| `expo-linking` | `~57.0.13` |
| `expo-notifications` | `~57.0.23` |
| `expo-router` | `~57.0.27` |
| `expo-secure-store` | `~57.0.4` |
| `expo-sharing` | `~57.0.23` |
| `expo-splash-screen` | `~57.0.10` |
| `expo-status-bar` | `~57.0.1` |
| `expo-symbols` | `~57.0.3` |
| `expo-system-ui` | `~57.0.4` |
| `expo-web-browser` | `~57.0.3` |
| `react` | `19.2.3` |
| `react-dom` | `19.2.3` |
| `react-native` | `0.86.3` |
| `react-native-gesture-handler` | `~2.32.0` |
| `react-native-reanimated` | `4.5.1` |
| `react-native-safe-area-context` | `~5.7.0` |
| `react-native-screens` | `~4.26.0` |
| `react-native-svg` | `15.15.4` |
| `react-native-web` | `~0.21.0` |
| `react-native-webview` | `13.16.1` |
| `react-native-worklets` | `0.10.1` |

### Development dependencies

| Package | Declared version |
|---|---|
| `@types/react` | `~19.2.2` |
| `eslint` | `^9.39.5` |
| `eslint-config-expo` | `~57.0.2` |
| `prettier` | `^3.9.10` |
| `react-test-renderer` | `19.2.3` |
| `typescript` | `~6.0.3` |
