import crypto from 'node:crypto';
import { db } from './db.js';
import { config } from './config.js';
import { sha256 } from './security.js';

/**
 * Serverseitige Sessions. Im Cookie liegt nur ein zufälliges Token,
 * in der Datenbank sein SHA-256-Hash plus die Sitzungsdaten:
 *   { userId, role: { id, v }, admin: true }
 */
const COOKIE = 'mg_sid';
const maxAgeMs = config.sessionDays * 24 * 60 * 60 * 1000;

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export async function sessionMiddleware(req, res, next) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  req.session = {};
  req.sessionId = null;
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    const id = sha256(token);
    const row = await db.get('SELECT data, expires FROM sessions WHERE id = ?', id);
    if (row && row.expires > Date.now()) {
      req.session = JSON.parse(row.data);
      req.sessionId = id;
    } else if (row) {
      await db.run('DELETE FROM sessions WHERE id = ?', id);
    }
  }
  req.saveSession = () => saveSession(req, res);
  req.destroySession = () => destroySession(req, res);
  next();
}

function setCookie(res, value, maxAgeSec) {
  const parts = [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if (config.cookieSecure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function saveSession(req, res) {
  const expires = Date.now() + maxAgeMs;
  if (!req.sessionId) {
    const token = crypto.randomBytes(32).toString('base64url');
    req.sessionId = sha256(token);
    setCookie(res, token, Math.floor(maxAgeMs / 1000));
  }
  await db.run('INSERT INTO sessions (id, data, expires) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, expires = excluded.expires',
    req.sessionId, JSON.stringify(req.session), expires);
}

/** Rotiert das Token (verhindert Session Fixation): alte Session löschen, neue mit gleichen Daten anlegen. */
export async function rotateSession(req, res) {
  if (req.sessionId) await db.run('DELETE FROM sessions WHERE id = ?', req.sessionId);
  req.sessionId = null;
  await saveSession(req, res);
}

async function destroySession(req, res) {
  if (req.sessionId) await db.run('DELETE FROM sessions WHERE id = ?', req.sessionId);
  req.session = {};
  req.sessionId = null;
  setCookie(res, '', 0);
}

setInterval(() => { db.run('DELETE FROM sessions WHERE expires < ?', Date.now()).catch(() => {}); }, 60 * 60 * 1000).unref();

async function rewriteSessions(match, change) {
  const rows = await db.all('SELECT id, data FROM sessions');
  const updates = [];
  for (const r of rows) {
    const data = JSON.parse(r.data);
    if (match(data, r.id)) { change(data); updates.push(['UPDATE sessions SET data = ? WHERE id = ?', [JSON.stringify(data), r.id]]); }
  }
  await db.batch(updates);
}

/** Rollenzugang aus allen Sitzungen entfernen (z. B. nach Codewechsel). */
export const revokeRoleSessions = (roleId) => rewriteSessions((d) => d.role?.id === roleId, (d) => { delete d.role; });
export const revokeUserSessions = (userId) => rewriteSessions((d) => d.userId === userId, (d) => { delete d.userId; });
export const revokeOtherAdminSessions = (keepId) => rewriteSessions((d, id) => d.admin && id !== keepId, (d) => { delete d.admin; });
