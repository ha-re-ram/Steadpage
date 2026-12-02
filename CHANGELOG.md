# Changelog

All notable changes to Steadpage are documented in this file.

## 1.0.0 — 2026-12-02

### Added

- Public landing page (`index.html`, `styles.css`) with an interactive daily folio sample, SEO/Open Graph/JSON-LD metadata, `robots.txt`, and `sitemap.xml`.
- Interactive planner (`/app/`) with customizable habits (create, edit, reorder, pause, delete), quick-add, recurring activities, schedule overlap detection, outcome tracking (`Planned`, `Done`, `Partial`, `Missed`, `Rescheduled`), and one-click reschedule to tomorrow.
- Daily journal (mirror ledger) with optional feeling tags, search, dated history, and entry deletion.
- Grounded daily and 7-day look-back reviews, opt-in in-app/browser reminders with quiet hours, and JSON export/import.
- Offline PWA support (`manifest.webmanifest`, `sw.js`, SVG and PNG icons).
- Optional zero-dependency Node.js + `node:sqlite` multi-user backend (`server/`) with `scrypt` authentication, `HttpOnly` sessions, and AES-256-GCM journal encryption at rest.
