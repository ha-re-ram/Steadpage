import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data', 'steadpage.db');

let dbInstance = null;

export function getDb(dbPath = process.env.STEADPAGE_DB_PATH || DEFAULT_DB_PATH) {
  if (dbInstance) return dbInstance;
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'UTC',
      week_start TEXT NOT NULL DEFAULT 'monday',
      mentor_opt_in INTEGER NOT NULL DEFAULT 1,
      include_journal_in_review INTEGER NOT NULL DEFAULT 0,
      reminders_enabled INTEGER NOT NULL DEFAULT 0,
      quiet_hours_start TEXT NOT NULL DEFAULT '22:00',
      quiet_hours_end TEXT NOT NULL DEFAULT '07:00',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS habits (
      id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT 'sage',
      sort_order INTEGER NOT NULL DEFAULT 0,
      paused INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, id)
    );

    CREATE TABLE IF NOT EXISTS activities (
      id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      habit_id TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      time TEXT NOT NULL DEFAULT '',
      duration TEXT NOT NULL DEFAULT '',
      repeat_rule TEXT NOT NULL DEFAULT 'none',
      note TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, id)
    );

    CREATE TABLE IF NOT EXISTS activity_records (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      activity_id TEXT NOT NULL,
      record_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'planned',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, activity_id, record_date),
      FOREIGN KEY (user_id, activity_id) REFERENCES activities(user_id, id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS day_notes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      note_date TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, note_date)
    );

    CREATE TABLE IF NOT EXISTS week_notes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      week_end_date TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, week_end_date)
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entry_date TEXT NOT NULL,
      mood TEXT NOT NULL DEFAULT '',
      entry_cipher TEXT NOT NULL DEFAULT '',
      entry_iv TEXT NOT NULL DEFAULT '',
      entry_tag TEXT NOT NULL DEFAULT '',
      mirror_cipher TEXT NOT NULL DEFAULT '',
      mirror_iv TEXT NOT NULL DEFAULT '',
      mirror_tag TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, entry_date)
    );

    CREATE TABLE IF NOT EXISTS mentor_reviews (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scope TEXT NOT NULL,
      target_date TEXT NOT NULL,
      evidence_summary TEXT NOT NULL,
      observation TEXT NOT NULL,
      suggestion TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reminder_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      activity_id TEXT NOT NULL,
      scheduled_for TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in_app',
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_activities_user ON activities(user_id);
    CREATE INDEX IF NOT EXISTS idx_records_user_date ON activity_records(user_id, record_date);
    CREATE INDEX IF NOT EXISTS idx_journal_user ON journal_entries(user_id, entry_date);
  `);

  dbInstance = db;
  return dbInstance;
}
