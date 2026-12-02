# Security policy

## Supported versions

The `main` branch of Steadpage is actively maintained.

## Security architecture

- **Static / offline mode:** User habits, timetable entries, notes, and journal pages are stored locally in the user's browser (`localStorage`) and never leave the device unless exported by the user.
- **Self-hosted server mode:** Passwords are salted and hashed with `scrypt` (`crypto.timingSafeEqual` verification), sessions use SHA-256 hashed tokens in `HttpOnly`, `SameSite=Lax` cookies, all database queries are scoped by `user_id`, and journal entries are encrypted at rest with AES-256-GCM (`STEADPAGE_ENCRYPTION_KEY`).

## Reporting a vulnerability

If you discover a security vulnerability, please report it privately instead of opening a public issue:

- **Email:** [hareramkushwaha054@gmail.com](mailto:hareramkushwaha054@gmail.com)
- **Include:** Steps to reproduce, affected file or endpoint, and potential impact.

Do not commit `.env` files, encryption keys, or SQLite database files (`data/*.db`) to the repository.
