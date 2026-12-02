# Steadpage

*Keep the record. Adjust the pace.*

Steadpage is a configurable self-mentoring product that helps adults plan their days, record what they actually did, and learn from their own progress. Its starting inspiration is four school-day habits emphasized by Avadh Ojha Sir—keeping a diary (self-reporting), maintaining discipline, doing homework and same-day revision, and especially following a fixed timetable with dedicated blocks for focused work, revision, exercise, and rest. Every user can adapt or replace the system around their own life. Steadpage is independent and not affiliated with or endorsed by Avadh Ojha Sir.

The product requirements, privacy expectations, and launch checklist are in [PRODUCT_GUIDE.md](PRODUCT_GUIDE.md). No real user account data, personal timetable, or activity history belongs in this repository.

## Product promise

Help each user build a routine that fits their life through a simple loop: **plan → do → report → review → adjust**. The mentor must base feedback on user-entered records and keep the user in control.

## Core requirements

- Users can add and manage their own daily activities; the four starter habits are optional and customizable.
- Users can record completion, partial completion, missed work, rescheduling, and a short note.
- The mentor reviews the user's selected history, gives specific and respectful guidance, and helps choose a realistic next step.
- Reminders, privacy, accessibility, mobile usability, and SEO are part of launch readiness.

## Planning files

- `PRODUCT_GUIDE.md` — product brief, requirements, nonfunctional standards, and launch checklist.
- `AGENTS.md` — instructions for future product and engineering work.
- `templates/daily-check-in.md` and `templates/weekly-review.md` — examples of useful review structures; these are not fixed app forms.

## Current build

Steadpage includes both:

1. **Multi-user Node.js + SQLite server (`server/index.mjs`):** Zero-dependency Node 24 server using built-in `node:sqlite`, `scrypt` password hashing, `HttpOnly` sessions, strict per-user SQLite isolation, AES-256-GCM at-rest encryption for journal entries, opt-in grounded mentor reviews, opt-in in-app reminders with quiet hours, JSON export, and account deletion.
2. **Static local preview fallback:** When opened without signing in, the planner at `/app/` continues to work in the current browser using `localStorage`.

External push/email delivery and external AI model calls are not wired up yet; reminders are in-app while the workspace is open, and mentor reviews are deterministic and evidence-cited from your recorded entries.

## Run locally

```bash
cp .env.example .env
# Set STEADPAGE_ENCRYPTION_KEY in .env, then start the server:
node server/index.mjs
```

Open `http://localhost:8000` for the public landing page and `http://localhost:8000/app/` for the private planner & journal. Static hosting (with no Node server) also works out of the box using `localStorage`, JSON backup/restore, and offline PWA caching (`sw.js` + `manifest.webmanifest`).

## Author & Copyright

© 2026 **HARERAM KUSHWAHA**

- Portfolio: https://hareramkushwaha.com.np/
- GitHub: https://github.com/ha-re-ram
- LinkedIn: https://linkedin.com/in/ha-re-ram

*Steadpage is an independent project and is not affiliated with or endorsed by Avadh Ojha Sir.*
