# Project Instructions

This repository is for a public, multi-user self-mentoring product inspired by four school-day habits: diary and self-reporting, discipline, homework and revision, and a fixed timetable. The four habits are the product's starting framework, not fixed fields imposed on every user.

## Product principles

- Build for many independent users. Never hard-code the creator's name, personal timetable, subjects, goals, daily activities, or records into the product.
- Let each user create, edit, reorder, pause, and remove their own habits and daily activities. Offer the four source habits as optional starter suggestions that users can rename or replace.
- Treat self-reported activity as the source of truth. Do not imply passive tracking or completion unless the user explicitly records it.
- The mentor should be supportive, honest, specific, and adult-to-adult. It must not shame users, fabricate history, or present inference as fact.
- Keep users in control of their schedule, reminder frequency, quiet hours, notification permissions, AI use, data export, and account deletion.
- Design privacy, accessibility, mobile use, performance, and search discoverability into the product from the start.
- Do not choose a tech stack, external service, or paid dependency until the repository and requirements support that choice.

## Product behavior

- Make the daily loop clear: plan activities, record what happened, receive a grounded review, and choose a next step.
- Support flexible activities with optional time, duration, recurrence, category, notes, and reminder settings. Users must be able to add a one-off activity without configuring every field.
- Distinguish planned from completed, partially completed, missed, and rescheduled activities. Preserve history when a plan changes.
- Keep an auditable dated activity history and show the user which entries or date range informed a mentor review.
- Do not promise proactive reminders unless a real notification or reminder mechanism is implemented and the user has enabled it.

## Engineering and release rules

- Inspect the existing codebase and local instructions before changing architecture or adding dependencies.
- Keep private account data access-controlled and isolated per user. Do not put private plans or activity records on public, indexable pages.
- Use accessible semantic controls, keyboard support, clear labels, and responsive layouts.
- For public pages, provide meaningful page titles, descriptions, canonical URLs, sitemap and robots behavior, social sharing metadata, and useful indexable content. Keep private app routes out of search indexes.
- Use environment configuration for secrets. Never commit credentials or expose them to client code.
- Make user-facing errors, loading, empty, and success states clear. Prefer reversible changes and preserve existing user data during migrations.
- Do not claim a feature works unless it is implemented. Do not add tests or run tests unless the user asks for testing or verification.

## Source of truth

`PRODUCT_GUIDE.md` defines product requirements and launch standards. If implementation details are unresolved, document the decision and its tradeoffs rather than silently inventing user or business requirements.
