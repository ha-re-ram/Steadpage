# Contributing to Steadpage

Thank you for your interest in improving Steadpage.

## Local setup

1. Fork and clone the repository.
2. Ensure Node.js `>= 22.5.0` is installed (no external `npm` dependencies are required).
3. Copy `.env.example` to `.env` if testing server mode, then start the server:

   ```bash
   npm start
   ```

4. Open `http://localhost:8000` for the landing page and `http://localhost:8000/app/` for the workspace.

## Guidelines

- Keep Steadpage zero-dependency and lightweight; avoid adding frameworks or third-party runtime packages unless clearly justified.
- Keep private workspace routes (`/app/`, `/api/*`) marked `noindex, nofollow`.
- Preserve user control over habits, timetable records, journal privacy, and data export/deletion.
- Verify syntax before opening a pull request:

  ```bash
  node --check sw.js app/planner.js server/index.mjs server/db.mjs server/auth.mjs server/crypto.mjs server/mentor.mjs
  ```

## Pull requests

Describe what changed, why it helps users, and how you tested it at desktop and mobile widths or against the API.
