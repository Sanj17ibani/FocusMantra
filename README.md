# FocusMantra

> A full-stack productivity platform featuring Pomodoro timers, intelligent task management, productivity analytics, immersive focus environments, ambient sound mixing, and customizable themes.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-4.x-000000?logo=express&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB%20Atlas-Mongoose%208-47A248?logo=mongodb&logoColor=white)
![Web Audio API](https://img.shields.io/badge/Audio-Web%20Audio%20API-ff315f)
![License: MIT](https://img.shields.io/badge/License-MIT-ff315f.svg)

---

## Overview

**FocusMantra** is a personal deep-work and productivity web application built with Vanilla HTML, CSS, JavaScript, Node.js, Express.js, and MongoDB Atlas. It works seamlessly in both **Local Mode** (`localStorage`, no account required) and **Cloud Sync Mode** (secure authenticated MongoDB Atlas persistence with safe one-click local-to-cloud migration).

---

## Main Features

### 1. Advanced Pomodoro Timer
- Three modes: **Pomodoro** (default 25 min), **Short Break** (5 min), and **Long Break** (15 min) with customizable durations.
- Drift-free, timestamp-based (`Date.now()`) countdown that stays accurate across tab switching and restores running/paused sessions after page refreshes.
- Full controls: dynamic **Start → Pause → Resume**, **Reset**, **Skip Session** (skipped focus sessions never count toward completed stats), and automatic Pomodoro-to-Long-Break cycle progression.
- Smooth animated circular SVG progress ring, keyboard shortcuts (`Space`, `R`, `Esc`), synthesized Web Audio completion chimes, and opt-in browser notifications.

### 2. Integrated Task Management
- Full task CRUD (Create, Read, Update, Delete, Complete, Reopen) with inline form validation.
- Task metadata: **Priority** (`Low`, `Medium`, `High`), **Category** (`Study`, `Work`, `Personal`, `Projects`, `Other`), optional **Due Date** with overdue indicators, **Estimated vs. Completed Pomodoros**, and accumulated focus time.
- Live search, status filter pills (`All`, `Pending`, `Completed`), sorting (Newest, Priority, Due Date), and direct **Timer–Task Linking** so completed Pomodoro sessions automatically credit the active task.

### 3. Productivity Analytics & Reports
- Real-time dashboard metrics: today's completed **Sessions**, **Focus Time** (`Xh YYm`), **Productivity %**, and **Daily Focus Goal** progress bar.
- Multi-period Report Modal: **Daily** summary, **Weekly** 7-day bar chart & most productive day, **Monthly** 30-day totals & category-wise focus distribution, **History** log, and automatic **Achievements**.

### 4. Authentication, Security & Profile Management
- User registration (strong password rules + live strength meter), login, logout, single-use hashed password reset workflow, and profile management (name, verified email change, password change, focus goals, achievements, and permanent account deletion).
- Short-lived HTTP-only JWT access cookies (`15m`), rotating SHA-256 hashed refresh tokens (`7d`), double-submit `X-CSRF-Token` validation, `bcryptjs` hashing, `helmet` security headers, CORS allowlist, rate limiting, and NoSQL operator sanitization.
- Safe **LocalStorage → Cloud Migration** prompt on first sign-in with deduplication and non-destructive backup retention.

### 5. Focus Environment Studio
- **Ambient Sound Library**: 15 original, locally hosted, seamlessly loopable WAV ambient soundscapes across **Nature** (Rain, Forest, Ocean Waves, Waterfall, Birds, Thunderstorm), **Background Noise** (White, Pink, Brown Noise), **Environment** (Coffee Shop, Library, Fireplace, Gentle Wind), and **Instrumental** (Soft Piano, Ambient Instrumental), with search, category tabs, Favorites, and Recently Played.
- **Advanced Multi-Layer Sound Mixer**: Single shared Web Audio API `AudioContext` with per-layer `GainNode` sliders, mute/unmute, master volume, smooth fade-in/fade-out, built-in starter mixes (including *Rainy Study Session*), custom saved presets, and a docked floating Now-Playing mini-player.
- **Full-Screen Distraction-Free Focus Mode**: Backed directly by the live Pomodoro timer engine (Fullscreen API with CSS fallback), live clock toggle, motivational quotes, optional screen dimming, animation toggle, collapsible sound drawer, and non-interrupting exit.
- **Customizable Timer Themes**: CSS variable theme engine (`--focus-*`) with 6 default themes (**Crimson Focus**, **Midnight**, **Forest**, **Lavender**, **Minimal**, **Ocean**), Dark/Light modes, color pickers, typography selector, glassmorphism blur control, timer animation styles, and saved custom themes.
- **Focus Environment Settings**: Auto-play on focus start, pause during breaks, resume after breaks, fade-out on exit, and appearance controls persisted locally and in MongoDB Atlas.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | HTML5, CSS3 (CSS Variables & Glassmorphism), Vanilla JavaScript (ES6+), Web Audio API, Fullscreen API, Notifications API |
| **Backend** | Node.js (v18+), Express.js 4 |
| **Database** | MongoDB Atlas, Mongoose 8 |
| **Security & Auth** | `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit`, `express-validator`, Double-Submit CSRF |
| **Audio Assets** | Original CC0/MIT seamlessly loopable 16-bit PCM WAV files (`backend/scripts/generateAudioAssets.py`) |

---

## Screenshots

| Focus Dashboard | Dashboard & Productivity View |
| :---: | :---: |
| ![FocusMantra Dashboard](docs/screenshots/FocusMantraDashBoard.png) | ![FocusMantra Dashboard Overview](docs/screenshots/FocusMantraDashboard2.png) |

| Full-Screen Focus Mode | Focus Environment Studio |
| :---: | :---: |
| ![Distraction-Free Focus Mode](docs/screenshots/FocusMode.png) | ![Focus Environment Studio](docs/screenshots/FcusEnvStudio.png) |

| Ambient Sound Library & Mixer | Task Management |
| :---: | :---: |
| ![Ambient Sound Mixer](docs/screenshots/FocusSound.png) | ![Task Manager](docs/screenshots/TaskBar.png) |

| Authentication (Sign In) |
| :---: |
| ![Sign In Page](docs/screenshots/SigninPage.png) |

---

## Project Folder Structure

```text
FocusMantra/
├── backend/
│   ├── config/
│   │   ├── database.js              # MongoDB Atlas connection (db: focusmantra)
│   │   └── soundCatalog.js          # Centralized metadata for 15 ambient sounds & starter presets
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── focusController.js
│   │   ├── goalController.js
│   │   ├── migrationController.js
│   │   ├── reportController.js
│   │   ├── sessionController.js
│   │   ├── settingsController.js
│   │   └── taskController.js
│   ├── middleware/
│   │   ├── authMiddleware.js        # Cookie JWT auth + double-submit CSRF verification
│   │   ├── errorMiddleware.js       # Safe centralized JSON error handler
│   │   └── validationMiddleware.js  # express-validator & NoSQL operator sanitizer
│   ├── models/
│   │   ├── Achievement.js
│   │   ├── FocusPreferences.js
│   │   ├── Goal.js
│   │   ├── Session.js
│   │   ├── Settings.js
│   │   ├── SoundPreset.js
│   │   ├── Task.js
│   │   └── User.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── focusRoutes.js
│   │   ├── goalRoutes.js
│   │   ├── migrationRoutes.js
│   │   ├── reportRoutes.js
│   │   ├── sessionRoutes.js
│   │   ├── settingsRoutes.js
│   │   └── taskRoutes.js
│   ├── scripts/
│   │   └── generateAudioAssets.py   # Reproducible generator for original loopable WAV assets
│   ├── services/
│   │   └── analyticsService.js      # Timezone-consistent Daily/Weekly/Monthly/History analytics
│   ├── tests/
│   │   └── api.test.js              # 8-suite automated end-to-end integration test runner
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   └── server.js                    # Express server + static frontend hosting
│
├── frontend/
│   ├── assets/audio/                # 15 original loopable ambient WAV files (CC0 / MIT)
│   ├── components/focus/
│   │   ├── focus-mode.js            # Full-screen distraction-free Focus Mode overlay
│   │   ├── sound-library.js         # Categorized ambient sound browser
│   │   ├── sound-mixer.js           # Multi-layer mixer & preset manager
│   │   ├── sound-player.js          # Floating Now-Playing ambient controller bar
│   │   └── theme-selector.js        # 6 default themes + live customizer studio
│   ├── css/auth.css                 # Auth & profile page styles
│   ├── js/
│   │   ├── api.js                   # Reusable fetch() client with CSRF + auto refresh retry
│   │   ├── auth.js                  # Login, Register, Reset & Profile logic
│   │   └── migration.js             # Safe localStorage -> Cloud import helper
│   ├── pages/
│   │   ├── focus-environment.html   # Dedicated Focus Environment Studio page
│   │   ├── forgot-password.html
│   │   ├── login.html
│   │   ├── profile.html
│   │   ├── register.html
│   │   └── reset-password.html
│   ├── scripts/
│   │   ├── audio-engine.js          # Web Audio API multi-layer GainNode engine
│   │   ├── focus-environment.js     # Focus Environment orchestrator & settings
│   │   └── theme-manager.js         # Centralized CSS variable theme engine
│   ├── styles/focus-environment.css
│   ├── index.html                   # Main FocusMantra Dashboard
│   ├── script.js                    # Core Pomodoro timer, task manager & cloud sync
│   └── style.css                    # Core FocusMantra dark-crimson theme
│
├── .gitignore
├── LICENSE
└── README.md
```

---

## Installation & Local Setup

### Prerequisites
- **Node.js** `v18+` and **npm**
- A **MongoDB Atlas** cluster (free `M0` tier works)

### 1. Clone the Repository
```bash
git clone https://github.com/<your-username>/FocusMantra.git
cd FocusMantra
```

### 2. Install Backend Dependencies
```bash
cd backend
npm install
```

### 3. Configure Environment Variables
Copy the template file and fill in your credentials (**never commit `.env`**):
```bash
cp .env.example .env
```

| Variable | Description | Example / Default |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode (`development` or `production`) | `development` |
| `PORT` | HTTP server port | `5000` |
| `MONGODB_URI` | MongoDB Atlas connection string (connects to `focusmantra` DB) | `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/focusmantra?retryWrites=true&w=majority` |
| `JWT_ACCESS_SECRET` | Random secret key (minimum 32 chars) | Generate via `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `JWT_ACCESS_EXPIRES_IN` | Short-lived access token TTL | `15m` |
| `REFRESH_TOKEN_DAYS` | Rotating refresh token lifetime in days | `7` |
| `CLIENT_URL` | Base frontend URL for reset links | `http://localhost:5000` |
| `CORS_ORIGINS` | Comma-separated allowed browser origins | `http://localhost:5000,http://127.0.0.1:5000` |
| `COOKIE_SAME_SITE` | Cookie `SameSite` policy (`lax`, `strict`, or `none`) | `lax` |
| `COOKIE_SECURE` | Require HTTPS for auth cookies (`true` in production) | `false` |
| `RESET_TOKEN_EXPIRES_MINUTES` | Password reset & email token expiry | `15` |

### 4. Start the Application
```bash
cd backend
npm start
# or for auto-reload development:
npm run dev
```
Open **`http://localhost:5000`** in your browser. Express serves both the REST API (`/api/*`) and the complete frontend (`frontend/`) on the same origin.

---

## Database Setup (MongoDB Atlas)

1. Create a free M0 cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Database Access**, create a user with **Read and write to any database** permissions.
3. Under **Network Access**, whitelist your IP address (or `0.0.0.0/0` for local development).
4. Copy the Node.js driver connection string into `backend/.env` as `MONGODB_URI`.
5. Mongoose automatically connects to database **`focusmantra`** and manages 8 collections: `users`, `tasks`, `sessions`, `settings`, `goals`, `achievements`, `focuspreferences`, and `soundpresets`.

---

## API Overview

All endpoints return `{ "success": true|false, "message": "...", "data": {} }`. State-changing authenticated endpoints require HTTP-only session cookies plus the `X-CSRF-Token` header.

| Group | Endpoints | Access |
| --- | --- | --- |
| **Health** | `GET /api/health` | Public |
| **Auth & Profile** | `GET /api/auth/csrf-token`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/me`, `PUT /api/auth/profile`, `POST /api/auth/email/request-change`, `POST /api/auth/email/verify-change`, `PUT /api/auth/change-password`, `DELETE /api/auth/account` | Public (auth entry) / Protected (profile) |
| **Tasks** | `GET /api/tasks`, `POST /api/tasks`, `GET /api/tasks/:id`, `PUT /api/tasks/:id`, `PATCH /api/tasks/:id/status`, `DELETE /api/tasks/:id` | Protected |
| **Sessions** | `POST /api/sessions`, `GET /api/sessions`, `GET /api/sessions/:id`, `PATCH /api/sessions/:id/interrupt` | Protected |
| **Reports** | `GET /api/reports/daily`, `GET /api/reports/weekly`, `GET /api/reports/monthly`, `GET /api/reports/history` | Protected |
| **Settings & Goals** | `GET/PUT /api/settings`, `GET/POST/PUT /api/goals` | Protected |
| **Migration** | `POST /api/migration/local-import` | Protected |
| **Focus Environment** | `GET /api/focus/sounds` (Public), `GET/PUT /api/focus/preferences`, `GET/PUT /api/focus/favorites`, `GET/POST /api/focus/presets`, `PUT/DELETE /api/focus/presets/:id` | Public (catalog) / Protected (user data) |

---

## Testing

Run the automated 8-suite integration and regression test runner against MongoDB Atlas:

```bash
cd backend
npm test
```

The suite (`backend/tests/api.test.js`) verifies:
1. API health and `401` unauthorized access protection.
2. Registration, duplicate email rejection (`409`), login validation, and password hash exclusion.
3. Task CRUD and cross-user ownership isolation (`404`).
4. Pomodoro session recording, break/interrupted non-credit rules, idempotency deduplication, and cross-user `taskId` rejection.
5. Task status toggles, settings, goals, and Daily/Weekly/Monthly analytics calculations.
6. LocalStorage migration import and duplicate skipping.
7. Focus Environment public sound catalog (`15` sounds), protected preferences, favorites validation, preset CRUD, and cross-user preset isolation.
8. Single-use password reset token flow and cascading account deletion.

---

## Deployment

FocusMantra can be deployed as a single Node.js web service (e.g., **Render**, **Railway**, **Fly.io**, or a VPS with Nginx + PM2):

1. Set Root Directory to `backend` (or run `node backend/server.js` from the repository root so `../frontend` resolves cleanly).
2. Configure production environment variables in your host's secrets dashboard:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your-atlas-production-uri>`
   - `JWT_ACCESS_SECRET=<64-byte-random-hex>`
   - `CLIENT_URL=https://your-domain.com`
   - `CORS_ORIGINS=https://your-domain.com`
   - `COOKIE_SECURE=true`
   - `COOKIE_SAME_SITE=lax` (or `none` if frontend & backend use separate domains over HTTPS)
3. Restrict MongoDB Atlas Network Access to your hosting provider's outbound IPs.
4. Connect an SMTP/transactional email provider for production password-reset and email-verification delivery.

---

## Future Roadmap

- [ ] Transactional email integration (SMTP / Resend) for password resets and email verification.
- [ ] Studio-recorded high-bitrate ambient audio packs (`.ogg` / `.mp3` streaming option).
- [ ] PWA support (offline service worker + installable desktop/mobile web app).
- [ ] Exportable productivity reports (CSV / JSON).
- [ ] Calendar integration and recurring task schedules.

---

## Contributing

Contributions are welcome!

1. Fork the repository and create a feature branch from `main` (e.g., `git checkout -b feature/your-feature`).
2. Follow the existing modular separation (`routes/`, `controllers/`, `models/`, `middleware/`, `services/`, and `frontend/components/`).
3. Ensure no secrets or `.env` files are staged, and run `npm test` in `backend/` before opening a Pull Request.
4. Open a Pull Request describing your changes and test results.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.  
All 15 ambient audio loops in `frontend/assets/audio/` are original FocusMantra audio assets released under **CC0 / MIT**.
