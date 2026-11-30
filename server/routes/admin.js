import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, getSetting, setSetting, normalizeCode } from '../db.js';
import { config } from '../config.js';
import { hashSecret, verifySecret, rateLimit, registerFailure, clearFailures, randomCode } from '../security.js';
import { requireAdmin, noStore } from '../guards.js';
import { rotateSession, revokeRoleSessions, revokeUserSessions } from '../session.js';
import { script, effectivePages, detectedFor, overridesFor, fullPdf, sceneOfPage } from '../script.js';
import { effectiveForUser, findShootingDays, rangeOk, parseRule } from '../calendar.js';
import { DEPARTMENTS } from './auth.js';

export const adminRouter = Router();
adminRouter.use(noStore);

adminRouter.post('/login', (req, res) => {
  const key = `admin:${req.ip}`;
  const limit = rateLimit(key, 6);
  if (!limit.ok) return res.status(429).json({ error: `Zu viele Versuche. Bitte in ${Math.ceil(limit.retryAfter / 60)} Minuten erneut versuchen.` });
  if (!verifySecret(String(req.body?.password ?? ''), getSetting('admin_password_hash'))) {
    registerFailure(key);
    return res.status(401).json({ error: 'Falsches Passwort.' });
  }
  clearFailures(key);
  req.session.admin = true;
  rotateSession(req, res);
  res.json({ ok: true });
});

adminRouter.post('/logout', (req, res) => {
  delete req.session.admin;
  if (req.sessionId) req.saveSession();
  res.json({ ok: true });
});

adminRouter.use(requireAdmin);

/* ---------- Übersicht & Einstellungen ---------- */
adminRouter.get('/status', (req, res) => {
  const placeholders = db.prepare('SELECT id, name FROM roles WHERE code_placeholder = 1 AND active = 1').all();
  res.json({
    adminPasswordPlaceholder: getSetting('admin_password_placeholder') === '1',
    teamCodePlaceholder: getSetting('team_code_placeholder') === '1',
    placeholderRoles: placeholders,
    users: db.prepare('SELECT COUNT(*) n FROM users').get().n,
    roles: db.prepare('SELECT COUNT(*) n FROM roles WHERE active = 1').get().n,
    pageCount: script.pageCount,
    departments: DEPARTMENTS,
  });
});

adminRouter.put('/settings/password', (req, res) => {
  const next = String(req.body?.password ?? '');
  if (next.length < 10) return res.status(400).json({ error: 'Das Admin-Passwort braucht mindestens 10 Zeichen.' });
  setSetting('admin_password_hash', hashSecret(next));
  setSetting('admin_password_placeholder', '0');
  // alle anderen Admin-Sitzungen beenden
  for (const r of db.prepare('SELECT id, data FROM sessions').all()) {
    if (r.id === req.sessionId) continue;
    const d = JSON.parse(r.data);
    if (d.admin) { delete d.admin; db.prepare('UPDATE sessions SET data = ? WHERE id = ?').run(JSON.stringify(d), r.id); }
  }
  res.json({ ok: true });
});

adminRouter.put('/settings/team-code', (req, res) => {
  const code = normalizeCode(req.body?.code);
  if (code.length < 6) return res.status(400).json({ error: 'Der Team-Code braucht mindestens 6 Zeichen.' });
  setSetting('team_code_hash', hashSecret(code));
  setSetting('team_code_placeholder', '0');
  res.json({ ok: true, code });
});

/* ---------- Rollen ---------- */
const adminRole = (r) => ({
  id: r.id, name: r.name, shortName: r.short_name, tier: r.tier, sort: r.sort, tagline: r.tagline,
  quote: r.quote, quoteRef: r.quote_ref, description: r.description, active: r.active === 1,
  codePlaceholder: r.code_placeholder === 1, hasPortrait: !!r.portrait,
  portrait: `/portraits/${r.id}?v=${encodeURIComponent(r.portrait || 'default')}`,
  pages: effectivePages(r.id).length,
});

adminRouter.get('/roles', (req, res) => {
  res.json({ roles: db.prepare('SELECT * FROM roles ORDER BY sort, name').all().map(adminRole) });
});

const slugify = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

function codeInUse(code, exceptId) {
  return db.prepare('SELECT id, code_hash FROM roles').all().some((r) => r.id !== exceptId && verifySecret(code, r.code_hash));
}

adminRouter.post('/roles', (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  if (name.length < 1) return res.status(400).json({ error: 'Bitte gib einen Rollennamen an.' });
  let id = slugify(name) || 'rolle';
  while (db.prepare('SELECT 1 FROM roles WHERE id = ?').get(id)) id += '-2';
  let code = normalizeCode(req.body?.code) || randomCode();
  if (code.length < 6) return res.status(400).json({ error: 'Der Zugangscode braucht mindestens 6 Zeichen.' });
  if (codeInUse(code)) return res.status(409).json({ error: 'Dieser Code wird bereits für eine andere Rolle verwendet.' });
  const now = Date.now();
  const sort = (db.prepare('SELECT MAX(sort) m FROM roles').get().m || 0) + 10;
  db.prepare(`INSERT INTO roles (id, name, short_name, tier, sort, tagline, description, code_hash, code_placeholder, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`)
    .run(id, name, String(req.body?.shortName || name).trim(), req.body?.tier === 'haupt' ? 'haupt' : 'neben', sort,
      String(req.body?.tagline ?? ''), String(req.body?.description ?? ''), hashSecret(code), now, now);
  res.json({ id, code });
});

adminRouter.put('/roles/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM roles WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const b = req.body || {};
  const str = (v, fallback, max = 600) => (v === undefined ? fallback : String(v).slice(0, max));
  const active = b.active === undefined ? r.active : (b.active ? 1 : 0);
  db.prepare(`UPDATE roles SET name = ?, short_name = ?, tier = ?, sort = ?, tagline = ?, quote = ?, quote_ref = ?, description = ?, active = ?, updated_at = ? WHERE id = ?`)
    .run(str(b.name, r.name, 80) || r.name, str(b.shortName, r.short_name, 40) || r.short_name, ['haupt', 'neben'].includes(b.tier) ? b.tier : r.tier,
      Number.isFinite(Number(b.sort)) && b.sort !== undefined ? Number(b.sort) : r.sort,
      str(b.tagline, r.tagline, 80), str(b.quote, r.quote, 300), str(b.quoteRef, r.quote_ref, 60), str(b.description, r.description, 600), active, Date.now(), r.id);
  if (!active) revokeRoleSessions(r.id);
  res.json({ ok: true });
});

adminRouter.put('/roles/:id/code', (req, res) => {
  const r = db.prepare('SELECT id FROM roles WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const code = normalizeCode(req.body?.code) || randomCode();
  if (code.length < 6) return res.status(400).json({ error: 'Der Zugangscode braucht mindestens 6 Zeichen.' });
  if (codeInUse(code, r.id)) return res.status(409).json({ error: 'Dieser Code wird bereits für eine andere Rolle verwendet. Jede Rolle braucht einen eigenen Code.' });
  db.prepare('UPDATE roles SET code_hash = ?, code_placeholder = 0, code_version = code_version + 1, updated_at = ? WHERE id = ?').run(hashSecret(code), Date.now(), r.id);
  revokeRoleSessions(r.id);
  res.json({ ok: true, code });
});

const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
adminRouter.put('/roles/:id/portrait', (req, res) => {
  const r = db.prepare('SELECT id, portrait FROM roles WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const m = String(req.body?.dataUrl ?? '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return res.status(400).json({ error: 'Bitte lade ein JPG-, PNG- oder WebP-Bild hoch.' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 6 * 1024 * 1024) return res.status(413).json({ error: 'Das Bild ist größer als 6 MB.' });
  const file = `${r.id}-${crypto.randomBytes(6).toString('hex')}.${IMAGE_TYPES[m[1]]}`;
  fs.writeFileSync(path.join(config.dataDir, 'portraits', file), buf);
  if (r.portrait) fs.rmSync(path.join(config.dataDir, 'portraits', path.basename(r.portrait)), { force: true });
  db.prepare('UPDATE roles SET portrait = ?, updated_at = ? WHERE id = ?').run(file, Date.now(), r.id);
  res.json({ ok: true });
});

adminRouter.delete('/roles/:id/portrait', (req, res) => {
  const r = db.prepare('SELECT id, portrait FROM roles WHERE id = ?').get(req.params.id);
  if (r?.portrait) fs.rmSync(path.join(config.dataDir, 'portraits', path.basename(r.portrait)), { force: true });
  db.prepare('UPDATE roles SET portrait = NULL WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

/* ---------- Seitenzuordnung ---------- */
adminRouter.get('/roles/:id/pages', (req, res) => {
  const r = db.prepare('SELECT id, name FROM roles WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const det = detectedFor(r.id);
  const overrides = Object.fromEntries(overridesFor(r.id).map((o) => [o.page, o.mode]));
  const effective = new Set(effectivePages(r.id));
  const pages = [];
  for (let p = 1; p <= script.pageCount; p++) {
    pages.push({ page: p, detected: !!det.reasons[p], reasons: det.reasons[p] || [], override: overrides[p] || null, assigned: effective.has(p), scenes: sceneOfPage(p) });
  }
  res.json({ role: r, pages, scenes: script.scenes.map((s) => ({ id: s.id, number: s.number, title: s.title, pages: s.pages })) });
});

adminRouter.put('/roles/:id/pages', (req, res) => {
  const r = db.prepare('SELECT id FROM roles WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const pages = (Array.isArray(req.body?.pages) ? req.body.pages : [req.body?.page]).map(Number).filter((p) => p >= 1 && p <= script.pageCount);
  const assign = req.body?.assign; // true | false | 'reset'
  const det = new Set(detectedFor(r.id).detectedPages);
  const del = db.prepare('DELETE FROM role_page_overrides WHERE role_id = ? AND page = ?');
  const put = db.prepare('INSERT INTO role_page_overrides (role_id, page, mode, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(role_id, page) DO UPDATE SET mode = excluded.mode, updated_at = excluded.updated_at');
  for (const p of pages) {
    if (assign === 'reset' || (assign === true && det.has(p)) || (assign === false && !det.has(p))) del.run(r.id, p);
    else put.run(r.id, p, assign ? 'add' : 'remove', Date.now());
  }
  res.json({ ok: true, pages: effectivePages(r.id) });
});

adminRouter.get('/script.pdf', (req, res) => {
  res.set('Content-Type', 'application/pdf');
  res.send(fullPdf());
});

/* ---------- Vollständigkeitsprüfung ---------- */
adminRouter.get('/completeness', (req, res) => {
  const roles = db.prepare('SELECT id, name, short_name, active FROM roles ORDER BY sort').all();
  const eff = Object.fromEntries(roles.map((r) => [r.id, new Set(effectivePages(r.id))]));
  const warnings = [];
  const scenes = script.scenes.map((s) => {
    const speakers = new Set();
    const speakerPages = {};
    let dialogueCount = 0;
    for (const e of s.elements) {
      if (e.type !== 'dialogue') continue;
      dialogueCount++;
      for (const sp of e.speakers) {
        speakers.add(sp);
        for (const p of e.pages) (speakerPages[sp] ||= new Set()).add(p);
      }
    }
    for (const [sp, ps] of Object.entries(speakerPages)) {
      const role = roles.find((r) => r.id === sp);
      if (!role) { warnings.push({ level: 'error', text: `Szene ${s.number}: Sprecher „${sp}“ hat keine Rolle im Portal.` }); continue; }
      const missing = [...ps].filter((p) => !eff[sp].has(p));
      if (missing.length) warnings.push({ level: 'error', text: `Szene ${s.number}: ${role.name} spricht auf S. ${missing.join(', ')}, diese Seiten sind der Rolle aber nicht zugeordnet.` });
      if (!role.active) warnings.push({ level: 'warn', text: `Szene ${s.number}: ${role.name} spricht, die Rolle ist aber deaktiviert.` });
    }
    const assigned = roles.filter((r) => s.pages.some((p) => eff[r.id].has(p))).map((r) => r.id);
    if (!s.elements.length) warnings.push({ level: 'info', text: `Szene ${s.number} (${s.heading}) enthält im Drehbuch nur die Überschrift (S. ${s.pages.join(', ')}).` });
    return { id: s.id, number: s.number, heading: s.heading, pages: s.pages, location: s.location.name, elements: s.elements.length, dialogueCount, speakers: [...speakers], assigned };
  });
  const coveredPages = new Set(roles.flatMap((r) => [...eff[r.id]]));
  const unassigned = [];
  for (let p = 2; p <= script.pageCount; p++) if (!coveredPages.has(p)) unassigned.push(p);
  if (unassigned.length) warnings.push({ level: 'info', text: `Seiten ohne Rollenzuordnung: ${unassigned.join(', ')}.` });
  for (const r of roles) if (r.active && eff[r.id].size === 0) warnings.push({ level: 'warn', text: `${r.name} hat keine freigegebenen Seiten.` });
  const totalDialogue = scenes.reduce((n, s) => n + s.dialogueCount, 0);
  res.json({
    pageCount: script.pageCount,
    sceneCount: scenes.length,
    totalDialogue,
    roles: roles.map((r) => ({ id: r.id, name: r.name, active: !!r.active, pages: [...eff[r.id]].sort((a, b) => a - b), lines: script.roles.find((x) => x.id === r.id)?.dialogueCount || 0 })),
    scenes,
    warnings,
    generatedAt: script.generatedAt,
  });
});

/* ---------- Team ---------- */
adminRouter.get('/users', (req, res) => {
  const users = db.prepare(`SELECT u.id, u.name, u.department, u.active, u.created_at AS createdAt, u.last_login AS lastLogin,
      (SELECT COUNT(*) FROM availability a WHERE a.user_id = u.id) AS entries,
      (SELECT COUNT(*) FROM recurring r WHERE r.user_id = u.id) AS rules
    FROM users u ORDER BY u.name COLLATE NOCASE`).all();
  res.json({ users, departments: DEPARTMENTS });
});

adminRouter.post('/users', (req, res) => {
  const name = String(req.body?.name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (name.length < 2) return res.status(400).json({ error: 'Bitte gib einen Namen an.' });
  const key = name.toLowerCase();
  if (db.prepare('SELECT 1 FROM users WHERE name_key = ?').get(key)) return res.status(409).json({ error: 'Dieser Name existiert bereits.' });
  const password = String(req.body?.password || randomCode().toLowerCase());
  const dept = DEPARTMENTS[req.body?.department] ? req.body.department : 'sonstiges';
  const info = db.prepare('INSERT INTO users (name, name_key, department, password_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(name, key, dept, hashSecret(password), Date.now());
  res.json({ id: Number(info.lastInsertRowid), password });
});

adminRouter.put('/users/:id', (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'Person nicht gefunden.' });
  const name = req.body?.name !== undefined ? String(req.body.name).normalize('NFKC').trim().replace(/\s+/g, ' ') : u.name;
  if (name.length < 2) return res.status(400).json({ error: 'Ungültiger Name.' });
  const clash = db.prepare('SELECT id FROM users WHERE name_key = ? AND id != ?').get(name.toLowerCase(), u.id);
  if (clash) return res.status(409).json({ error: 'Dieser Name existiert bereits.' });
  const dept = DEPARTMENTS[req.body?.department] ? req.body.department : u.department;
  const active = req.body?.active === undefined ? u.active : (req.body.active ? 1 : 0);
  db.prepare('UPDATE users SET name = ?, name_key = ?, department = ?, active = ? WHERE id = ?').run(name, name.toLowerCase(), dept, active, u.id);
  if (!active) revokeUserSessions(u.id);
  res.json({ ok: true });
});

adminRouter.post('/users/:id/password', (req, res) => {
  const u = db.prepare('SELECT id FROM users WHERE id = ?').get(Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'Person nicht gefunden.' });
  const password = String(req.body?.password || randomCode().toLowerCase());
  if (password.length < 8) return res.status(400).json({ error: 'Mindestens 8 Zeichen.' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashSecret(password), u.id);
  revokeUserSessions(u.id);
  res.json({ ok: true, password });
});

/** Doppelte Profile zusammenführen: Einträge von "from" werden "into" zugeordnet, danach wird "from" gelöscht. */
adminRouter.post('/users/merge', (req, res) => {
  const from = Number(req.body?.from), into = Number(req.body?.into);
  if (!from || !into || from === into) return res.status(400).json({ error: 'Bitte zwei verschiedene Profile wählen.' });
  db.exec('BEGIN');
  try {
    db.prepare(`INSERT INTO availability (user_id, date, status, note, updated_at)
      SELECT ?, date, status, note, updated_at FROM availability WHERE user_id = ? AND true
      ON CONFLICT(user_id, date) DO NOTHING`).run(into, from);
    db.prepare('UPDATE recurring SET user_id = ? WHERE user_id = ?').run(into, from);
    db.prepare('DELETE FROM users WHERE id = ?').run(from);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  revokeUserSessions(from);
  res.json({ ok: true });
});

adminRouter.delete('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  revokeUserSessions(id);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ ok: true });
});

/* ---------- Kalender-Gesamtübersicht & Drehtag-Finder ---------- */
adminRouter.get('/calendar', (req, res) => {
  const { from, to } = req.query;
  if (!rangeOk(from, to, 120)) return res.status(400).json({ error: 'Bitte wähle einen Zeitraum von höchstens 120 Tagen.' });
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const dept = String(req.query.department ?? '');
  const users = db.prepare('SELECT id, name, department, active FROM users ORDER BY name COLLATE NOCASE').all()
    .filter((u) => (!q || u.name.toLowerCase().includes(q)) && (!dept || u.department === dept));
  res.json({
    users: users.map((u) => ({
      ...u,
      days: effectiveForUser(u.id, from, to),
      rules: db.prepare('SELECT * FROM recurring WHERE user_id = ?').all(u.id).map(parseRule),
    })),
  });
});

adminRouter.post('/finder', (req, res) => {
  const { from, to } = req.body || {};
  const userIds = (Array.isArray(req.body?.userIds) ? req.body.userIds : []).map(Number).filter(Boolean);
  if (!userIds.length) return res.status(400).json({ error: 'Bitte wähle mindestens eine Person.' });
  if (!rangeOk(from, to, 370)) return res.status(400).json({ error: 'Ungültiger Zeitraum (höchstens ein Jahr).' });
  const weekdays = (Array.isArray(req.body?.weekdays) ? req.body.weekdays : []).map(Number).filter((d) => d >= 1 && d <= 7);
  res.json(findShootingDays(userIds, from, to, { weekdays }));
});
