/**
 * Datenbank (libSQL):
 *  - mit TURSO_DATABASE_URL + TURSO_AUTH_TOKEN → kostenlose Turso-Datenbank in der Cloud
 *    (Daten bleiben erhalten, auch wenn der Server neu startet oder einschläft)
 *  - ohne → lokale SQLite-Datei in DATA_DIR
 */
import { createClient } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { hashSecret } from './security.js';
import { CHARACTERS } from './data/characters.js';

function makeClient() {
  if (process.env.TURSO_DATABASE_URL) {
    return createClient({ url: process.env.TURSO_DATABASE_URL.trim(), authToken: process.env.TURSO_AUTH_TOKEN?.trim() });
  }
  fs.mkdirSync(config.dataDir, { recursive: true });
  return createClient({ url: 'file:' + path.join(config.dataDir, 'portal.db') });
}

const client = makeClient();
export const dbKind = process.env.TURSO_DATABASE_URL ? 'turso' : 'lokal';

const toObj = (rs, row) => (row ? Object.fromEntries(rs.columns.map((c, i) => [c, row[i]])) : undefined);

export const db = {
  async all(sql, ...args) {
    const rs = await client.execute({ sql, args });
    return rs.rows.map((r) => toObj(rs, r));
  },
  async get(sql, ...args) {
    const rs = await client.execute({ sql, args });
    return toObj(rs, rs.rows[0]);
  },
  async run(sql, ...args) {
    const rs = await client.execute({ sql, args });
    return { changes: rs.rowsAffected, lastId: rs.lastInsertRowid === undefined ? null : Number(rs.lastInsertRowid) };
  },
  /** Mehrere Anweisungen atomar (alles oder nichts). */
  async batch(statements) {
    if (!statements.length) return;
    await client.batch(statements.map(([sql, args = []]) => ({ sql, args })), 'write');
  },
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, short_name TEXT NOT NULL, tier TEXT NOT NULL DEFAULT 'haupt',
    sort INTEGER NOT NULL DEFAULT 100, tagline TEXT NOT NULL DEFAULT '', quote TEXT NOT NULL DEFAULT '',
    quote_ref TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', code_hash TEXT NOT NULL,
    code_placeholder INTEGER NOT NULL DEFAULT 1, code_version INTEGER NOT NULL DEFAULT 1,
    active INTEGER NOT NULL DEFAULT 1, portrait TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS portraits (
    role_id TEXT PRIMARY KEY REFERENCES roles(id) ON DELETE CASCADE, mime TEXT NOT NULL, data BLOB NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS role_page_overrides (
    role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE, page INTEGER NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('add','remove')), updated_at INTEGER NOT NULL, PRIMARY KEY (role_id, page))`,
  `CREATE TABLE IF NOT EXISTS role_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    category TEXT NOT NULL DEFAULT 'gedanken', scene_id TEXT, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_notes_role ON role_notes(role_id)`,
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
    department TEXT NOT NULL DEFAULT 'sonstiges', password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL, last_login INTEGER)`,
  `CREATE TABLE IF NOT EXISTS availability (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('available','unavailable','maybe')), note TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, date))`,
  `CREATE TABLE IF NOT EXISTS recurring (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    weekdays TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('available','unavailable','maybe')),
    start_date TEXT NOT NULL, end_date TEXT, interval_weeks INTEGER NOT NULL DEFAULT 1, note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_recurring_user ON recurring(user_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL)`,
];

export const getSetting = async (key) => (await db.get('SELECT value FROM settings WHERE key = ?', key))?.value ?? null;
export const setSetting = (key, value) =>
  db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, String(value));

export function normalizeCode(code) {
  return String(code ?? '').normalize('NFKC').replace(/\s+/g, '').toUpperCase();
}

/** Tabellen anlegen und beim Erststart Admin-Passwort, Team-Code und Rollen mit Platzhaltercodes setzen. */
export async function initDb() {
  await client.execute('PRAGMA foreign_keys = ON');
  await db.batch(SCHEMA.map((s) => [s]));
  if (!(await getSetting('admin_password_hash'))) {
    const fromEnv = process.env.ADMIN_PASSWORD;
    await setSetting('admin_password_hash', hashSecret(fromEnv || config.placeholders.adminPassword));
    await setSetting('admin_password_placeholder', fromEnv ? '0' : '1');
  }
  if (!(await getSetting('team_code_hash'))) {
    const fromEnv = process.env.TEAM_CODE;
    await setSetting('team_code_hash', hashSecret(normalizeCode(fromEnv || config.placeholders.teamCode)));
    await setSetting('team_code_placeholder', fromEnv ? '0' : '1');
  }
  const existing = new Set((await db.all('SELECT id FROM roles')).map((r) => r.id));
  const now = Date.now();
  const inserts = CHARACTERS.map((c, i) => [c, i]).filter(([c]) => !existing.has(c.id)).map(([c, i]) => [
    `INSERT OR IGNORE INTO roles (id, name, short_name, tier, sort, tagline, quote, quote_ref, description, code_hash, code_placeholder, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    [c.id, c.name, c.shortName, c.tier, (i + 1) * 10, c.tagline, c.quote, c.quoteRef, c.description, hashSecret(normalizeCode(c.placeholderCode)), now, now],
  ]);
  await db.batch(inserts);
}
