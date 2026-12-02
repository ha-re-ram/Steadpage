# Steadpage

*Keep the record. Adjust the pace.*

Steadpage is a personal daily record, fixed-timetable planner, private journal, and grounded self-mentoring workspace for adults. It is inspired by four school-day habits emphasized by Avadh Ojha Sir—keeping a diary (self-reporting), maintaining discipline, doing homework and same-day revision, and following a fixed timetable—offered as optional, editable starting ideas rather than rigid rules.

Live site: [steadpage.hareramkushwaha.com.np](https://steadpage.hareramkushwaha.com.np/)

## Features

- **Flexible daily timetable:** Plan one-off or recurring activities (`none`, `daily`, `weekdays`, `weekly`) with optional time, duration, habit area, and notes, plus inline quick-add and automatic overlap flagging.
- **Honest outcome tracking:** Mark activities `Planned`, `Done`, `Partial`, `Missed`, or `Rescheduled`, with one-click copying of rescheduled items to the next day while preserving history.
- **Customizable habits:** Create, edit, reorder, pause, resume, and delete your own habits or replace the four starter habits.
- **Daily journal (mirror ledger):** Record dated entries and optional feeling tags (`Calm`, `Hopeful`, `Tender`, `Restless`, `Heavy`, `Clear`) with search and dated history.
- **Grounded reviews & reminders:** Review daily and 7-day patterns grounded in your own entries, and enable opt-in in-app or browser reminders with quiet hours.
- **Offline PWA & data portability:** Installable web app (`manifest.webmanifest` + `sw.js`) with JSON export (`Download my data`) and restore (`Import backup`).

## Run modes

Steadpage supports two deployment modes from the same codebase:

1. **Static hosting & offline PWA (default on Cloudflare Workers/Pages):** Open `/app/` directly with no sign-in required. Data is saved locally in your browser (`localStorage`), and the **Sign in** button stays hidden when no backend is present.
2. **Self-hosted multi-user server (`node server/index.mjs`):** Zero-dependency Node.js server using built-in `node:sqlite`, `scrypt` password hashing, `HttpOnly` sessions, strict per-user isolation, and AES-256-GCM at-rest encryption for journal entries.

## Quickstart

### Prerequisites

- Node.js `>= 22.5.0` (tested on Node `24.21.0` with built-in `node:sqlite`)

### Run locally

1. Copy the example environment file and set a 64-character hex encryption key:

   ```bash
   cp .env.example .env
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

2. Add the generated key to `STEADPAGE_ENCRYPTION_KEY` in `.env`, then start the server:

   ```bash
   npm start
   ```

3. Open `http://localhost:8000` for the public landing page and `http://localhost:8000/app/` for the workspace.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8000` | HTTP port for static files and `/api/*` |
| `STEADPAGE_ENCRYPTION_KEY` | Dev fallback | 64-char hex key for AES-256-GCM journal encryption (required when `NODE_ENV=production`) |
| `COOKIE_SECURE` | `false` | Set to `true` when serving behind HTTPS in production |
| `STEADPAGE_DB_PATH` | `data/steadpage.db` | SQLite database path |

## API endpoints (self-hosted server)

All `/api/*` routes (except `/api/health`, `/api/auth/register`, `/api/auth/login`, and `/api/auth/logout`) require a valid `steadpage_session` cookie and scope queries to the authenticated user:

- `GET /api/health` — Server health check
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` — Authentication and session management
- `GET /api/workspace`, `POST /api/workspace/import` — Load or import user workspace data
- `PUT /api/habits` — Save habit order, names, colors, and pause state
- `POST /api/activities`, `DELETE /api/activities/:id`, `PUT /api/activities/:id/status` — Manage activities and dated status records
- `PUT /api/notes/day/:date`, `PUT /api/notes/week/:date` — Save daily and weekly notes
- `PUT /api/journal/:date`, `DELETE /api/journal/:date` — Save (encrypted at rest) or delete dated journal pages
- `POST /api/mentor/review`, `POST /api/mentor/review/:id/dismiss` — Generate or dismiss grounded reviews
- `GET /api/reminders/due` — Check due in-app reminders outside quiet hours
- `PUT /api/account/settings`, `GET /api/account/export`, `DELETE /api/account` — Preferences, full JSON export, and permanent account deletion

## Project structure

- `index.html`, `styles.css`, `accessibility.css` — Public landing page, SEO/Open Graph/JSON-LD metadata, and interactive folio demo
- `app/` — Interactive planner, daily journal, weekly look-back, and sync client (`index.html`, `planner.css`, `planner.js`)
- `server/` — Node.js HTTP server, SQLite schema, `scrypt` auth, AES-256-GCM crypto, and deterministic mentor engine
- `icon.svg`, `icon-192.png`, `apple-touch-icon.png`, `og-image.png`, `manifest.webmanifest`, `sw.js` — Icons, social preview card, and offline PWA support
- `robots.txt`, `sitemap.xml`, `.assetsignore` — Search crawl directives and Cloudflare static asset exclusions

## Deploy on Cloudflare

1. Push to GitHub (`main` branch).
2. Connect the repository in Cloudflare Workers/Pages with no build command and root directory `/`.
3. Attach your custom domain under **Settings → Domains & Routes** (`.assetsignore` keeps `server/`, `.env*`, and markdown docs out of public static assets).

## Current boundaries

- Static deployments (such as Cloudflare Workers/Pages) run in browser-local mode only; multi-user sync requires running `node server/index.mjs`.
- Reminders run in-app (and via browser `Notification` API when permitted) while `/app/` is open; external push/email delivery is not configured.
- Mentor observations are deterministic and grounded in user-entered records; external AI model calls are not used.

## Author & copyright

© 2026 **HARERAM KUSHWAHA**

- Portfolio: [hareramkushwaha.com.np](https://hareramkushwaha.com.np/)
- GitHub: [github.com/ha-re-ram](https://github.com/ha-re-ram)
- LinkedIn: [linkedin.com/in/ha-re-ram](https://linkedin.com/in/ha-re-ram)

*Steadpage is an independent project and is not affiliated with or endorsed by Avadh Ojha Sir. Journal epigraph in `/app/` is by Franz Kafka.*
