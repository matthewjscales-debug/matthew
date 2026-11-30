import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { hashSecret } from './security.js';
import { CHARACTERS } from './data/characters.js';

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(path.join(config.dataDir, 'portraits'), { recursive: true });

export const db = new DatabaseSync(path.join(config.dataDir, 'portal.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'haupt',
  sort INTEGER NOT NULL DEFAULT 100,
  tagline TEXT NOT NULL DEFAULT '',
  quote TEXT NOT NULL DEFAULT '',
  quote_ref TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  code_hash TEXT NOT NULL,
  code_placeholder INTEGER NOT NULL DEFAULT 1,
  code_version INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  portrait TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS role_page_overrides (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  page INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('add','remove')),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (role_id, page)
);
CREATE TABLE IF NOT EXISTS role_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'gedanken',
  scene_id TEXT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notes_role ON role_notes(role_id);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL DEFAULT 'sonstiges',
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  last_login INTEGER
);
CREATE TABLE IF NOT EXISTS availability (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('available','unavailable','maybe')),
  note TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, date)
);
CREATE TABLE IF NOT EXISTS recurring (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  weekdays TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('available','unavailable','maybe')),
  start_date TEXT NOT NULL,
  end_date TEXT,
  interval_weeks INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recurring_user ON recurring(user_id);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  expires INTEGER NOT NULL
);
`);

export const getSetting = (key) => db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value ?? null;
export const setSetting = (key, value) =>
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));

/** Erststart: Admin-Passwort, Team-Code und Rollen mit Platzhaltercodes anlegen. */
export function seed() {
  const now = Date.now();
  if (!getSetting('admin_password_hash')) {
    const fromEnv = process.env.ADMIN_PASSWORD;
    setSetting('admin_password_hash', hashSecret(fromEnv || config.placeholders.adminPassword));
    setSetting('admin_password_placeholder', fromEnv ? '0' : '1');
  }
  if (!getSetting('team_code_hash')) {
    const fromEnv = process.env.TEAM_CODE;
    setSetting('team_code_hash', hashSecret(normalizeCode(fromEnv || config.placeholders.teamCode)));
    setSetting('team_code_placeholder', fromEnv ? '0' : '1');
  }
  const insert = db.prepare(`INSERT OR IGNORE INTO roles
    (id, name, short_name, tier, sort, tagline, quote, quote_ref, description, code_hash, code_placeholder, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`);
  CHARACTERS.forEach((c, i) => {
    const exists = db.prepare('SELECT 1 FROM roles WHERE id = ?').get(c.id);
    if (exists) return;
    insert.run(c.id, c.name, c.shortName, c.tier, (i + 1) * 10, c.tagline, c.quote, c.quoteRef, c.description,
      hashSecret(normalizeCode(c.placeholderCode)), now, now);
  });
}

export function normalizeCode(code) {
  return String(code ?? '').normalize('NFKC').replace(/\s+/g, '').toUpperCase();
}
