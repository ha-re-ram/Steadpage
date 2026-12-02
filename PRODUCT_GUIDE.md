# Product Guide: Self-Mentor

## 1. Product direction

Build a publishable, multi-user self-mentoring product. Each person can define what they want to work on, add daily activities, plan a timetable, record what happened, and receive a review grounded in their own history.

The product is inspired by four habits associated with school life—diary and self-reporting, discipline, homework and revision, and a fixed timetable. These should appear as optional starter ideas, never as hard-coded requirements. Users may rename, reorder, add, pause, or remove any habit or activity.

**Product promise:** help people build a routine that fits their lives through the loop **plan → do → report → review → adjust**.

## 2. Intended users and tone

Design for people who want a consistent, practical guide for study, personal goals, or recurring responsibilities. Do not assume the user is a student, follows a particular curriculum, lives in a particular country, or shares the creator's schedule.

The mentor should feel like a thoughtful, reliable coach: respectful, encouraging without empty praise, candid without blame, and specific about the next action. It should never talk down to users or treat missed activities as moral failure.

## 3. Core user journeys

### First use

1. Explain what the product does and what data it uses.
2. Let the user set a goal or skip setup and explore.
3. Offer the four source habits as editable starter suggestions.
4. Let the user create their own habits and activities immediately.
5. Ask only for schedule, timezone, or reminder details when needed; allow users to skip and return later.

### Plan a day

1. Show the user's activities for the selected date, including recurring items due that day.
2. Let the user add a new activity in a few fields, with optional details such as time, duration, category, recurrence, priority, and reminder.
3. Allow reordering and time-block planning; prevent or clearly flag schedule overlaps without silently changing plans.
4. Make the plan easy to edit during the day.

### Record and review

1. Let the user mark an activity done, partial, missed, or rescheduled, and optionally add a note.
2. Preserve the planned state and the user's later update as dated history; do not erase a missed item when it is moved.
3. Provide a daily review based only on that user's recorded information.
4. Make it clear which entries and dates informed the mentor's observations.
5. Offer a small next step and let the user accept, edit, or dismiss it.

### Review progress

Let users choose a date range and review completion patterns, recurring obstacles, and schedule fit. Separate reported facts from possible interpretations. Do not create a performance score by default or compare users with one another.

## 4. Functional requirements

### Accounts and personal setup

- Support independent user accounts and isolated personal workspaces.
- Let users set, edit, or skip goals, timezone, preferred week start, and notification preferences.
- Explain account deletion and data export options in plain language.

### User-created habits and activities

- Add, edit, reorder, pause, resume, archive, and delete personal habits and activities.
- Support one-off and recurring activities; allow recurrence rules to be edited without rewriting past records.
- Each activity should have a required name and optional description, category, scheduled time, duration, recurrence, priority, and reminder.
- Permit a quick-add flow that requires only a name and date.
- Seed optional suggestions for diary/self-reporting, discipline, homework/revision, and timetable/time management. The user must be able to customize or remove them.

### Daily planning and records

- Support local dates and timezones, including daylight-saving changes where applicable.
- Track planned time separately from actual status and notes.
- Use clear statuses such as planned, done, partial, missed, and rescheduled; allow the user to correct an entry while retaining an edit history appropriate to the product's privacy policy.
- Support notes and reflections without forcing users to disclose sensitive details.
- Provide useful empty states for users with no habits or activities.

### Mentor reviews

- Review only the records the current user is authorized to access and the user has chosen to include.
- Cite dates or activity names in observations so users can see the basis for feedback.
- Label patterns as observations or hypotheses, not diagnoses or certainties.
- Never fabricate completed work, historical context, reminders, or app capabilities.
- Avoid shame, coercive language, streak pressure, and guilt-inducing notifications.
- Allow users to correct, dismiss, or regenerate a review and to opt out of AI features where practical.

### Reminders

- Reminders are opt-in, configurable, timezone-aware, and easy to pause or disable.
- Let users choose delivery channels and quiet hours where supported.
- Clearly distinguish an in-app prompt from a scheduled push, email, or device notification.
- Handle permission denial, expired sessions, delivery failures, and daylight-saving changes without claiming a reminder was delivered when it was not.

## 5. Nonfunctional requirements for a public product

### Privacy and security

- Minimize collected personal data. Explain what is stored, why, and for how long.
- Enforce server-side authorization on every private record; never rely only on hiding UI elements.
- Isolate user data in reads, writes, search, AI context, exports, and administrative tools.
- Protect credentials and secrets; use secure authentication and transport; avoid logging private diary or activity text unnecessarily.
- Provide clear retention, export, correction, and account deletion behavior before public launch.
- Do not expose private plans, diary entries, or AI reviews through public URLs, analytics, page metadata, or search indexing.

### Accessibility and usability

- Build responsive layouts for phones, tablets, and desktop.
- Use semantic structure, keyboard access, visible focus, sufficient contrast, descriptive labels, and screen-reader-friendly status updates.
- Do not communicate activity status through color alone.
- Keep daily entry fast and forgiving: clear save states, undo or correction paths, and helpful empty/loading/error states.
- Respect reduced-motion settings and avoid urgency patterns that punish missed days.

### Performance and reliability

- Keep the daily plan and record flow fast on common mobile connections.
- Handle network loss and save failures clearly; avoid silently losing a user's entry.
- Back up persistent data and document recovery expectations before launch.
- Monitor errors and service health without collecting unnecessary personal content.

## 6. SEO and public web presence

SEO applies to the public landing, feature, about, and educational pages. Personal dashboards, account pages, daily plans, diary content, and reviews must be private and excluded from indexing.

- Give every public page a unique, accurate title and meta description, one clear page heading, descriptive URL, and canonical URL.
- Use semantic HTML and useful original text that explains the product; do not generate thin keyword pages or promise unsupported outcomes.
- Provide a sitemap and correct robots directives. Use `noindex` for authenticated/private routes and verify those routes do not leak through sitemaps or previews.
- Add social sharing metadata and a useful preview image for public pages.
- Use structured data only when it accurately describes visible page content.
- Optimize Core Web Vitals, image sizes, mobile layout, and crawlable page rendering.
- Use clear internal links and descriptive link text. Avoid keyword stuffing and misleading claims about the source inspiration or its public figure.

## 7. Success measures

Instrument only what is needed, with appropriate privacy disclosures. Useful product measures include:

- Time and completion rate for first activity creation.
- Daily plan and self-report completion over time, measured without punishing missed days.
- Percentage of users who return to review a prior date range.
- Reminder opt-in, pause, and disable rates.
- User-reported usefulness of mentor reviews and frequency of corrections/dismissals.
- Accessibility, performance, data-loss, and support issue trends.

Do not optimize for raw time spent, compulsive streaks, or notification volume.

## 8. Launch readiness checklist

- [ ] Users can create, edit, reorder, pause, archive, and delete their own activities.
- [ ] Four starter habits are optional and can be customized or removed.
- [ ] Daily plans, status changes, and historical records persist across sessions and respect user timezone.
- [ ] Mentor reviews use the correct user's records, identify their evidence, and distinguish inference from fact.
- [ ] Reminders work only when configured; pause, quiet hours, permissions, and delivery status are clear.
- [ ] Authentication, authorization, data export, and account deletion are documented and functional.
- [ ] Private routes and user content are not indexed or included in public metadata.
- [ ] Public pages have accurate metadata, canonical links, sitemap/robots behavior, social previews, and useful content.
- [ ] Main flows work on mobile and with keyboard and screen readers.
- [ ] Empty, loading, offline, error, and success states are handled; user entries are not silently lost.
- [ ] Privacy policy, terms, support contact, and incident/support process are ready for the target launch region.
- [ ] Deployment, backups, monitoring, and rollback approach are documented.

## 9. Build sequence

1. Inspect the repository and choose the product's first release scope and target audience.
2. Design the information model and user flows around customizable activities and dated records.
3. Build account isolation and the daily plan/report loop.
4. Add grounded mentor reviews and user controls.
5. Add opt-in reminders with real delivery infrastructure.
6. Build public marketing pages and SEO metadata separately from private app routes.
7. Finish accessibility, privacy, reliability, and launch checks before publishing.

This guide defines expected behavior, not a technology stack. Select implementation tools only after inspecting the existing repository and deployment constraints.

## 10. Current implementation boundary

The repository currently contains a static front-end preview. It saves its activity data in the current browser only. It does not provide account authentication, server-side user isolation, cloud backup or sync, AI-generated mentoring, or scheduled reminder delivery. Treat it as a product prototype; do not describe it as a secure multi-user production service until those capabilities and the launch checklist above are implemented.
