# Steadpage

*Keep the record. Adjust the pace.*

Steadpage is a personal daily record, fixed-timetable planner, private journal, and grounded self-mentoring workspace for adults. Inspired by four school-day habits emphasized by Avadh Ojha Sir—keeping a diary, maintaining discipline, doing same-day revision, and following a fixed timetable—offered as optional, editable starter ideas.

Live site: [steadpage.hareramkushwaha.com.np](https://steadpage.hareramkushwaha.com.np/)

## Features

- **Timetable & activity planner:** One-off or recurring activities, quick-add, overlap detection, and `Done` / `Partial` / `Missed` / `Rescheduled` tracking with one-click copy to tomorrow.
- **Customizable habits:** Create, edit, reorder, pause, resume, or remove any habit.
- **Daily journal (mirror ledger):** Dated free-form writing, optional feeling tags, search, and entry deletion.
- **Grounded reviews & reminders:** Daily and 7-day summaries based on recorded entries, plus opt-in reminders with quiet hours.
- **Offline PWA & portability:** Installable web app (`sw.js`, `manifest.webmanifest`) with JSON export and backup restore.

## Quickstart

### Static / offline mode

Open `index.html` or `/app/` on any static host (such as Cloudflare Workers/Pages). Data stays private in the browser (`localStorage`) with no sign-in required.

### Self-hosted multi-user server (optional)

Requires Node.js `>= 22.5.0` (built-in `node:sqlite`, zero external dependencies):

```bash
cp .env.example .env
# Set a 64-char hex STEADPAGE_ENCRYPTION_KEY in .env
npm start
```

Open `http://localhost:8000` for the landing page and `http://localhost:8000/app/` for the workspace.

## Project structure

- `index.html` — Public landing page, SEO/Open Graph/JSON-LD metadata
- `app/` — Interactive planner, daily journal, weekly review, and sync client
- `assets/css/` — Shared and accessibility stylesheets
- `assets/images/` — Brand icons (`icon.svg`, `icon-192.png`, `apple-touch-icon.png`) and social preview (`og-image.png`)
- `server/` — Zero-dependency Node.js HTTP server, SQLite storage, `scrypt` auth, and AES-256-GCM journal encryption
- `manifest.webmanifest`, `sw.js`, `robots.txt`, `sitemap.xml` — PWA and search crawl files
- `.github/` — Contributing guide, security policy, and issue/PR templates

## License & author

MIT License — © 2026 **HARERAM KUSHWAHA**

- Portfolio: [hareramkushwaha.com.np](https://hareramkushwaha.com.np/)
- GitHub: [github.com/ha-re-ram](https://github.com/ha-re-ram)
- LinkedIn: [linkedin.com/in/ha-re-ram](https://linkedin.com/in/ha-re-ram)

*Steadpage is an independent project and is not affiliated with or endorsed by Avadh Ojha Sir.*
