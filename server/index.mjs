import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { getDb } from './db.mjs';
import { encryptText, decryptText } from './crypto.mjs';
import {
  clearSessionCookieHeader,
  createSession,
  deleteSession,
  getAuthenticatedUser,
  hashPassword,
  parseCookies,
  sessionCookieHeader,
  verifyPassword
} from './auth.mjs';
import { buildGroundedMentorReview } from './mentor.mjs';

const ROOT_DIR = process.cwd();
const PORT = Number(process.env.PORT || 8000);

const STARTER_HABITS = [
  { id: 'diary', name: 'Diary & self-reporting', color: 'sage' },
  { id: 'discipline', name: 'Discipline', color: 'clay' },
  { id: 'learning', name: 'Homework & revision', color: 'blue' },
  { id: 'timetable', name: 'Fixed timetable', color: 'gold' }
];

const VALID_STATUSES = new Set(['planned', 'done', 'partial', 'missed', 'rescheduled']);
const VALID_REPEATS = new Set(['none', 'daily', 'weekdays', 'weekly']);
const VALID_COLORS = new Set(['sage', 'clay', 'blue', 'gold', 'plum']);

const PUBLIC_FILES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/assets/css/styles.css', 'assets/css/styles.css'],
  ['/assets/css/accessibility.css', 'assets/css/accessibility.css'],
  ['/assets/images/icon.svg', 'assets/images/icon.svg'],
  ['/assets/images/icon-192.png', 'assets/images/icon-192.png'],
  ['/assets/images/apple-touch-icon.png', 'assets/images/apple-touch-icon.png'],
  ['/assets/images/og-image.png', 'assets/images/og-image.png'],
  ['/robots.txt', 'robots.txt'],
  ['/sitemap.xml', 'sitemap.xml'],
  ['/manifest.webmanifest', 'manifest.webmanifest'],
  ['/sw.js', 'sw.js'],
  ['/app', 'app/index.html'],
  ['/app/', 'app/index.html'],
  ['/app/index.html', 'app/index.html'],
  ['/app/planner.css', 'app/planner.css'],
  ['/app/planner.js', 'app/planner.js']
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml; charset=utf-8'
};

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function formatUser(u) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    timezone: u.timezone,
    weekStart: u.week_start,
    mentorOptIn: Boolean(u.mentor_opt_in),
    includeJournalInReview: Boolean(u.include_journal_in_review),
    remindersEnabled: Boolean(u.reminders_enabled),
    quietHoursStart: u.quiet_hours_start,
    quietHoursEnd: u.quiet_hours_end
  };
}

function loadUserWorkspace(db, user) {
  const habits = db
    .prepare('SELECT id, name, color, sort_order, paused FROM habits WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC')
    .all(user.id)
    .map((h) => ({ id: h.id, name: h.name, color: h.color, paused: Boolean(h.paused) }));

  const rawActivities = db
    .prepare('SELECT id, habit_id, title, time, duration, repeat_rule, note, start_date FROM activities WHERE user_id = ? ORDER BY created_at ASC')
    .all(user.id);

  const records = db
    .prepare('SELECT activity_id, record_date, status FROM activity_records WHERE user_id = ?')
    .all(user.id);

  const statusMap = new Map();
  for (const r of records) {
    if (!statusMap.has(r.activity_id)) statusMap.set(r.activity_id, {});
    statusMap.get(r.activity_id)[r.record_date] = r.status;
  }

  const activities = rawActivities.map((a) => ({
    id: a.id,
    habitId: a.habit_id,
    title: a.title,
    time: a.time,
    duration: a.duration,
    repeat: a.repeat_rule,
    note: a.note,
    date: a.start_date,
    statusByDate: statusMap.get(a.id) || {}
  }));

  const dayNotes = {};
  for (const row of db.prepare('SELECT note_date, content FROM day_notes WHERE user_id = ?').all(user.id)) {
    dayNotes[row.note_date] = row.content;
  }

  const weekNotes = {};
  for (const row of db.prepare('SELECT week_end_date, content FROM week_notes WHERE user_id = ?').all(user.id)) {
    weekNotes[row.week_end_date] = row.content;
  }

  const journal = {};
  for (const row of db.prepare('SELECT * FROM journal_entries WHERE user_id = ?').all(user.id)) {
    journal[row.entry_date] = {
      mood: row.mood || '',
      entry: decryptText(row.entry_cipher, row.entry_iv, row.entry_tag),
      mirror: decryptText(row.mirror_cipher, row.mirror_iv, row.mirror_tag),
      updatedAt: row.updated_at
    };
  }

  return { user: formatUser(user), habits, activities, dayNotes, weekNotes, journal };
}

function isIsoDate(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(str || ''));
}

function localNowInTimezone(tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return {
      date: `${map.year}-${map.month}-${map.day}`,
      time: `${map.hour}:${map.minute}`
    };
  } catch {
    const now = new Date();
    return { date: now.toISOString().slice(0, 10), time: now.toISOString().slice(11, 16) };
  }
}

function inQuietHours(nowTime, start, end) {
  if (!start || !end) return false;
  if (start <= end) return nowTime >= start && nowTime < end;
  return nowTime >= start || nowTime < end;
}

function occurrenceMatches(activity, date) {
  if (date < activity.start_date) return false;
  if (activity.repeat_rule === 'daily') return true;
  if (activity.repeat_rule === 'weekdays') {
    const day = new Date(`${date}T12:00:00Z`).getUTCDay();
    return day !== 0 && day !== 6;
  }
  if (activity.repeat_rule === 'weekly') {
    return new Date(`${date}T12:00:00Z`).getUTCDay() === new Date(`${activity.start_date}T12:00:00Z`).getUTCDay();
  }
  return activity.start_date === date;
}

export function createServer(db = getDb()) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // Serve allowed static files
    if (req.method === 'GET' && PUBLIC_FILES.has(pathname)) {
      const rel = PUBLIC_FILES.get(pathname);
      const abs = path.join(ROOT_DIR, rel);
      try {
        let content = fs.readFileSync(abs);
        const ext = path.extname(abs);
        const headers = {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'strict-origin-when-cross-origin'
        };
        if (pathname.startsWith('/app')) {
          headers['X-Robots-Tag'] = 'noindex, nofollow';
        }
        if (rel === 'app/index.html') {
          content = Buffer.from(
            content.toString('utf8').replace('</head>', '<script>window.__STEADPAGE_API__=true;</script></head>')
          );
        }
        res.writeHead(200, headers);
        res.end(content);
        return;
      } catch {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
    }

    if (!pathname.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, service: 'steadpage' });
      }

      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const displayName = String(body.displayName || '').trim().slice(0, 60);
        const timezone = String(body.timezone || 'UTC').slice(0, 60);

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return sendJson(res, 400, { error: 'Please enter a valid email address.' });
        }
        if (password.length < 8) {
          return sendJson(res, 400, { error: 'Password must be at least 8 characters.' });
        }
        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (existing) {
          return sendJson(res, 409, { error: 'An account with this email already exists.' });
        }

        const userId = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare(`
          INSERT INTO users (id, email, password_hash, display_name, timezone, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(userId, email, hashPassword(password), displayName, timezone, now);

        const insertHabit = db.prepare(
          'INSERT INTO habits (id, user_id, name, color, sort_order, paused, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
        );
        STARTER_HABITS.forEach((h, idx) => {
          insertHabit.run(h.id, userId, h.name, h.color, idx, now);
        });

        const { rawToken } = createSession(db, userId);
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
        return sendJson(
          res,
          201,
          { user: formatUser(user) },
          { 'Set-Cookie': sessionCookieHeader(rawToken, 14 * 86400) }
        );
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
        if (!user || !verifyPassword(password, user.password_hash)) {
          return sendJson(res, 401, { error: 'Invalid email or password.' });
        }
        const { rawToken } = createSession(db, user.id);
        return sendJson(
          res,
          200,
          { user: formatUser(user) },
          { 'Set-Cookie': sessionCookieHeader(rawToken, 14 * 86400) }
        );
      }

      if (req.method === 'POST' && pathname === '/api/auth/logout') {
        const cookies = parseCookies(req.headers.cookie);
        deleteSession(db, cookies.steadpage_session);
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookieHeader() });
      }

      const user = getAuthenticatedUser(db, req);
      if (!user) {
        return sendJson(res, 401, { error: 'Authentication required.' });
      }

      if (req.method === 'GET' && pathname === '/api/auth/me') {
        return sendJson(res, 200, { user: formatUser(user) });
      }

      if (req.method === 'GET' && pathname === '/api/workspace') {
        return sendJson(res, 200, loadUserWorkspace(db, user));
      }

      if (req.method === 'POST' && pathname === '/api/workspace/import') {
        const body = await readJsonBody(req);
        const now = new Date().toISOString();
        if (Array.isArray(body.habits) && body.habits.length) {
          db.prepare('DELETE FROM habits WHERE user_id = ?').run(user.id);
          const ins = db.prepare('INSERT INTO habits (id, user_id, name, color, sort_order, paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
          body.habits.slice(0, 50).forEach((h, i) => {
            const name = String(h.name || '').trim().slice(0, 40);
            if (!name) return;
            const color = VALID_COLORS.has(h.color) ? h.color : 'sage';
            ins.run(String(h.id || crypto.randomUUID()).slice(0, 64), user.id, name, color, i, h.paused ? 1 : 0, now);
          });
        }
        if (Array.isArray(body.activities)) {
          const insAct = db.prepare(`
            INSERT OR REPLACE INTO activities (id, user_id, habit_id, title, time, duration, repeat_rule, note, start_date, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          const insRec = db.prepare(`
            INSERT OR REPLACE INTO activity_records (user_id, activity_id, record_date, status, updated_at)
            VALUES (?, ?, ?, ?, ?)
          `);
          for (const a of body.activities.slice(0, 500)) {
            const title = String(a.title || '').trim().slice(0, 100);
            if (!title || !isIsoDate(a.date)) continue;
            const id = String(a.id || crypto.randomUUID()).slice(0, 64);
            const repeat = VALID_REPEATS.has(a.repeat) ? a.repeat : 'none';
            insAct.run(id, user.id, String(a.habitId || ''), title, String(a.time || ''), String(a.duration || ''), repeat, String(a.note || '').slice(0, 300), a.date, now);
            if (a.statusByDate && typeof a.statusByDate === 'object') {
              for (const [d, st] of Object.entries(a.statusByDate)) {
                if (isIsoDate(d) && VALID_STATUSES.has(st)) {
                  insRec.run(user.id, id, d, st, now);
                }
              }
            }
          }
        }
        if (body.dayNotes && typeof body.dayNotes === 'object') {
          const insNote = db.prepare('INSERT OR REPLACE INTO day_notes (user_id, note_date, content, updated_at) VALUES (?, ?, ?, ?)');
          for (const [d, content] of Object.entries(body.dayNotes)) {
            if (isIsoDate(d) && typeof content === 'string') insNote.run(user.id, d, content.slice(0, 500), now);
          }
        }
        if (body.weekNotes && typeof body.weekNotes === 'object') {
          const insWeek = db.prepare('INSERT OR REPLACE INTO week_notes (user_id, week_end_date, content, updated_at) VALUES (?, ?, ?, ?)');
          for (const [d, content] of Object.entries(body.weekNotes)) {
            if (isIsoDate(d) && typeof content === 'string') insWeek.run(user.id, d, content.slice(0, 1000), now);
          }
        }
        if (body.journal && typeof body.journal === 'object') {
          const insJ = db.prepare(`
            INSERT OR REPLACE INTO journal_entries
            (user_id, entry_date, mood, entry_cipher, entry_iv, entry_tag, mirror_cipher, mirror_iv, mirror_tag, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const [d, j] of Object.entries(body.journal)) {
            if (!isIsoDate(d) || !j || typeof j !== 'object') continue;
            const encE = encryptText(String(j.entry || '').slice(0, 8000));
            const encM = encryptText(String(j.mirror || '').slice(0, 2000));
            insJ.run(user.id, d, String(j.mood || '').slice(0, 30), encE.ciphertext, encE.iv, encE.tag, encM.ciphertext, encM.iv, encM.tag, now);
          }
        }
        return sendJson(res, 200, loadUserWorkspace(db, user));
      }

      if (req.method === 'PUT' && pathname === '/api/habits') {
        const body = await readJsonBody(req);
        if (!Array.isArray(body.habits)) return sendJson(res, 400, { error: 'habits array required.' });
        const now = new Date().toISOString();
        db.prepare('DELETE FROM habits WHERE user_id = ?').run(user.id);
        const ins = db.prepare('INSERT INTO habits (id, user_id, name, color, sort_order, paused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
        body.habits.slice(0, 50).forEach((h, i) => {
          const name = String(h.name || '').trim().slice(0, 40);
          if (!name) return;
          const color = VALID_COLORS.has(h.color) ? h.color : 'sage';
          ins.run(String(h.id || crypto.randomUUID()).slice(0, 64), user.id, name, color, i, h.paused ? 1 : 0, now);
        });
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'POST' && pathname === '/api/activities') {
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim().slice(0, 100);
        if (!title) return sendJson(res, 400, { error: 'Activity title is required.' });
        if (!isIsoDate(body.date)) return sendJson(res, 400, { error: 'Valid date (YYYY-MM-DD) is required.' });
        const id = String(body.id || crypto.randomUUID()).slice(0, 64);
        const repeat = VALID_REPEATS.has(body.repeat) ? body.repeat : 'none';
        const now = new Date().toISOString();
        db.prepare(`
          INSERT OR REPLACE INTO activities (id, user_id, habit_id, title, time, duration, repeat_rule, note, start_date, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT created_at FROM activities WHERE user_id = ? AND id = ?), ?))
        `).run(
          id,
          user.id,
          String(body.habitId || '').slice(0, 64),
          title,
          String(body.time || '').slice(0, 5),
          String(body.duration || '').slice(0, 4),
          repeat,
          String(body.note || '').slice(0, 300),
          body.date,
          user.id,
          id,
          now
        );
        return sendJson(res, 200, { ok: true, id });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/activities/')) {
        const id = decodeURIComponent(pathname.slice('/api/activities/'.length));
        if (!id || id.includes('/')) return sendJson(res, 400, { error: 'Invalid activity id.' });
        db.prepare('DELETE FROM activities WHERE user_id = ? AND id = ?').run(user.id, id);
        return sendJson(res, 200, { ok: true });
      }

      const statusMatch = pathname.match(/^\/api\/activities\/([^/]+)\/status$/);
      if (req.method === 'PUT' && statusMatch) {
        const id = decodeURIComponent(statusMatch[1]);
        const body = await readJsonBody(req);
        if (!isIsoDate(body.date) || !VALID_STATUSES.has(body.status)) {
          return sendJson(res, 400, { error: 'Valid date and status required.' });
        }
        const owns = db.prepare('SELECT id FROM activities WHERE user_id = ? AND id = ?').get(user.id, id);
        if (!owns) return sendJson(res, 404, { error: 'Activity not found.' });
        db.prepare(`
          INSERT OR REPLACE INTO activity_records (user_id, activity_id, record_date, status, updated_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(user.id, id, body.date, body.status, new Date().toISOString());
        return sendJson(res, 200, { ok: true });
      }

      const dayNoteMatch = pathname.match(/^\/api\/notes\/day\/(\d{4}-\d{2}-\d{2})$/);
      if (req.method === 'PUT' && dayNoteMatch) {
        const body = await readJsonBody(req);
        db.prepare('INSERT OR REPLACE INTO day_notes (user_id, note_date, content, updated_at) VALUES (?, ?, ?, ?)').run(
          user.id,
          dayNoteMatch[1],
          String(body.content || '').slice(0, 500),
          new Date().toISOString()
        );
        return sendJson(res, 200, { ok: true });
      }

      const weekNoteMatch = pathname.match(/^\/api\/notes\/week\/(\d{4}-\d{2}-\d{2})$/);
      if (req.method === 'PUT' && weekNoteMatch) {
        const body = await readJsonBody(req);
        db.prepare('INSERT OR REPLACE INTO week_notes (user_id, week_end_date, content, updated_at) VALUES (?, ?, ?, ?)').run(
          user.id,
          weekNoteMatch[1],
          String(body.content || '').slice(0, 1000),
          new Date().toISOString()
        );
        return sendJson(res, 200, { ok: true });
      }

      const journalMatch = pathname.match(/^\/api\/journal\/(\d{4}-\d{2}-\d{2})$/);
      if (req.method === 'PUT' && journalMatch) {
        const body = await readJsonBody(req);
        const encEntry = encryptText(String(body.entry || '').slice(0, 8000));
        const encMirror = encryptText(String(body.mirror || '').slice(0, 2000));
        db.prepare(`
          INSERT OR REPLACE INTO journal_entries
          (user_id, entry_date, mood, entry_cipher, entry_iv, entry_tag, mirror_cipher, mirror_iv, mirror_tag, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          user.id,
          journalMatch[1],
          String(body.mood || '').slice(0, 30),
          encEntry.ciphertext,
          encEntry.iv,
          encEntry.tag,
          encMirror.ciphertext,
          encMirror.iv,
          encMirror.tag,
          new Date().toISOString()
        );
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'DELETE' && journalMatch) {
        db.prepare('DELETE FROM journal_entries WHERE user_id = ? AND entry_date = ?').run(user.id, journalMatch[1]);
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'POST' && pathname === '/api/mentor/review') {
        if (!user.mentor_opt_in) {
          return sendJson(res, 403, { error: 'Mentor reviews are turned off in your settings.' });
        }
        const body = await readJsonBody(req);
        const scope = body.scope === 'week' ? 'week' : 'day';
        const targetDate = isIsoDate(body.date) ? body.date : localNowInTimezone(user.timezone).date;

        const dates = [targetDate];
        if (scope === 'week') {
          dates.length = 0;
          for (let i = 6; i >= 0; i--) {
            const d = new Date(`${targetDate}T12:00:00Z`);
            d.setUTCDate(d.getUTCDate() - i);
            dates.push(d.toISOString().slice(0, 10));
          }
        }

        const acts = db.prepare('SELECT id, title, time, repeat_rule, start_date FROM activities WHERE user_id = ?').all(user.id);
        const recs = db.prepare('SELECT activity_id, record_date, status FROM activity_records WHERE user_id = ?').all(user.id);
        const recMap = new Map(recs.map((r) => [`${r.activity_id}:${r.record_date}`, r.status]));

        const items = [];
        for (const d of dates) {
          for (const a of acts) {
            if (occurrenceMatches(a, d)) {
              items.push({ title: a.title, time: a.time, date: d, status: recMap.get(`${a.id}:${d}`) || 'planned' });
            }
          }
        }

        let journalEntries = [];
        if (user.include_journal_in_review) {
          const placeholders = dates.map(() => '?').join(',');
          journalEntries = db
            .prepare(`SELECT entry_date, mood FROM journal_entries WHERE user_id = ? AND entry_date IN (${placeholders})`)
            .all(user.id, ...dates);
        }

        const generated = buildGroundedMentorReview({
          scope,
          targetDate,
          items,
          journalEntries,
          includeJournal: Boolean(user.include_journal_in_review)
        });
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare(`
          INSERT INTO mentor_reviews (id, user_id, scope, target_date, evidence_summary, observation, suggestion, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)
        `).run(id, user.id, scope, targetDate, generated.evidenceSummary, generated.observation, generated.suggestion, now);

        return sendJson(res, 200, { review: { id, scope, targetDate, ...generated, status: 'active' } });
      }

      const dismissMatch = pathname.match(/^\/api\/mentor\/review\/([^/]+)\/dismiss$/);
      if (req.method === 'POST' && dismissMatch) {
        const id = decodeURIComponent(dismissMatch[1]);
        db.prepare("UPDATE mentor_reviews SET status = 'dismissed' WHERE id = ? AND user_id = ?").run(id, user.id);
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'GET' && pathname === '/api/reminders/due') {
        if (!user.reminders_enabled) {
          return sendJson(res, 200, { enabled: false, quietHours: false, reminders: [] });
        }
        const nowLocal = localNowInTimezone(user.timezone);
        if (inQuietHours(nowLocal.time, user.quiet_hours_start, user.quiet_hours_end)) {
          return sendJson(res, 200, { enabled: true, quietHours: true, reminders: [] });
        }
        const acts = db.prepare("SELECT id, title, time, repeat_rule, start_date FROM activities WHERE user_id = ? AND time != ''").all(user.id);
        const recs = db.prepare('SELECT activity_id, status FROM activity_records WHERE user_id = ? AND record_date = ?').all(user.id, nowLocal.date);
        const recMap = new Map(recs.map((r) => [r.activity_id, r.status]));
        const due = [];
        for (const a of acts) {
          if (!occurrenceMatches(a, nowLocal.date)) continue;
          const st = recMap.get(a.id) || 'planned';
          if (st !== 'planned') continue;
          if (a.time <= nowLocal.time) {
            const already = db.prepare(
              'SELECT id FROM reminder_logs WHERE user_id = ? AND activity_id = ? AND scheduled_for = ?'
            ).get(user.id, a.id, `${nowLocal.date}T${a.time}`);
            if (!already) {
              db.prepare(
                'INSERT INTO reminder_logs (id, user_id, activity_id, scheduled_for, channel, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
              ).run(crypto.randomUUID(), user.id, a.id, `${nowLocal.date}T${a.time}`, 'in_app', 'delivered', new Date().toISOString());
              due.push({ id: a.id, title: a.title, time: a.time, date: nowLocal.date });
            }
          }
        }
        return sendJson(res, 200, { enabled: true, quietHours: false, reminders: due });
      }

      if (req.method === 'PUT' && pathname === '/api/account/settings') {
        const body = await readJsonBody(req);
        db.prepare(`
          UPDATE users
          SET display_name = ?, timezone = ?, week_start = ?,
              mentor_opt_in = ?, include_journal_in_review = ?,
              reminders_enabled = ?, quiet_hours_start = ?, quiet_hours_end = ?
          WHERE id = ?
        `).run(
          String(body.displayName ?? user.display_name).slice(0, 60),
          String(body.timezone ?? user.timezone).slice(0, 60),
          body.weekStart === 'sunday' ? 'sunday' : 'monday',
          body.mentorOptIn === false ? 0 : 1,
          body.includeJournalInReview ? 1 : 0,
          body.remindersEnabled ? 1 : 0,
          String(body.quietHoursStart ?? user.quiet_hours_start).slice(0, 5),
          String(body.quietHoursEnd ?? user.quiet_hours_end).slice(0, 5),
          user.id
        );
        const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
        return sendJson(res, 200, { user: formatUser(updated) });
      }

      if (req.method === 'GET' && pathname === '/api/account/export') {
        const workspace = loadUserWorkspace(db, user);
        return sendJson(res, 200, { exportedAt: new Date().toISOString(), ...workspace });
      }

      if (req.method === 'DELETE' && pathname === '/api/account') {
        db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookieHeader() });
      }

      return sendJson(res, 404, { error: 'Endpoint not found.' });
    } catch (err) {
      if (err.message === 'Invalid JSON' || err.message === 'Request body too large') {
        return sendJson(res, 400, { error: err.message });
      }
      console.error('Server error:', err.message);
      return sendJson(res, 500, { error: 'Internal server error.' });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createServer();
  server.listen(PORT, () => {
    console.log(`Steadpage server running at http://localhost:${PORT}`);
  });
}
