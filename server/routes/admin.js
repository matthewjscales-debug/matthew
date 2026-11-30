import { Router } from 'express';
import { db, dbKind, getSetting, setSetting, normalizeCode } from '../db.js';
import { hashSecret, verifySecret, rateLimit, registerFailure, clearFailures, randomCode } from '../security.js';
import { requireAdmin, noStore } from '../guards.js';
import { rotateSession, revokeRoleSessions, revokeUserSessions, revokeOtherAdminSessions } from '../session.js';
import { script, effectivePages, effectivePagesAll, detectedFor, overridesFor, fullPdf, sceneOfPage } from '../script.js';
import { effectiveForUsers, findShootingDays, rangeOk, parseRule } from '../calendar.js';
import { DEPARTMENTS, nameKey, cleanName } from './auth.js';

export const adminRouter = Router();
adminRouter.use(noStore);

adminRouter.post('/login', async (req, res) => {
  const key = `admin:${req.ip}`;
  const limit = rateLimit(key, 6);
  if (!limit.ok) return res.status(429).json({ error: `Zu viele Versuche. Bitte in ${Math.ceil(limit.retryAfter / 60)} Minuten erneut versuchen.` });
  if (!verifySecret(String(req.body?.password ?? ''), await getSetting('admin_password_hash'))) {
    registerFailure(key);
    return res.status(401).json({ error: 'Falsches Passwort.' });
  }
  clearFailures(key);
  req.session.admin = true;
  await rotateSession(req, res);
  res.json({ ok: true });
});

adminRouter.post('/logout', async (req, res) => {
  delete req.session.admin;
  if (req.sessionId) await req.saveSession();
  res.json({ ok: true });
});

adminRouter.use(requireAdmin);

/* ---------- Übersicht & Einstellungen ---------- */
adminRouter.get('/status', async (req, res) => {
  res.json({
    adminPasswordPlaceholder: (await getSetting('admin_password_placeholder')) === '1',
    teamCodePlaceholder: (await getSetting('team_code_placeholder')) === '1',
    placeholderRoles: await db.all('SELECT id, name FROM roles WHERE code_placeholder = 1 AND active = 1'),
    users: (await db.get('SELECT COUNT(*) AS n FROM users')).n,
    roles: (await db.get('SELECT COUNT(*) AS n FROM roles WHERE active = 1')).n,
    pageCount: script.pageCount,
    departments: DEPARTMENTS,
    storage: dbKind,
  });
});

adminRouter.put('/settings/password', async (req, res) => {
  const next = String(req.body?.password ?? '');
  if (next.length < 10) return res.status(400).json({ error: 'Das Admin-Passwort braucht mindestens 10 Zeichen.' });
  await setSetting('admin_password_hash', hashSecret(next));
  await setSetting('admin_password_placeholder', '0');
  await revokeOtherAdminSessions(req.sessionId);
  res.json({ ok: true });
});

adminRouter.put('/settings/team-code', async (req, res) => {
  const code = normalizeCode(req.body?.code);
  if (code.length < 6) return res.status(400).json({ error: 'Der Team-Code braucht mindestens 6 Zeichen.' });
  await setSetting('team_code_hash', hashSecret(code));
  await setSetting('team_code_placeholder', '0');
  res.json({ ok: true, code });
});

/* ---------- Rollen ---------- */
const adminRole = (r, pageCount) => ({
  id: r.id, name: r.name, shortName: r.short_name, tier: r.tier, sort: r.sort, tagline: r.tagline,
  quote: r.quote, quoteRef: r.quote_ref, description: r.description, active: r.active === 1,
  codePlaceholder: r.code_placeholder === 1, hasPortrait: !!r.portrait,
  portrait: `/portraits/${r.id}?v=${encodeURIComponent(r.portrait || 'konzept')}`,
  pages: pageCount,
});

adminRouter.get('/roles', async (req, res) => {
  const rows = await db.all('SELECT * FROM roles ORDER BY sort, name');
  const pages = await effectivePagesAll(rows.map((r) => r.id));
  res.json({ roles: rows.map((r) => adminRole(r, pages[r.id].length)) });
});

const slugify = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

async function codeInUse(code, exceptId) {
  return (await db.all('SELECT id, code_hash FROM roles')).some((r) => r.id !== exceptId && verifySecret(code, r.code_hash));
}

adminRouter.post('/roles', async (req, res) => {
  const name = String(req.body?.name ?? '').trim().slice(0, 80);
  if (name.length < 1) return res.status(400).json({ error: 'Bitte gib einen Rollennamen an.' });
  let id = slugify(name) || 'rolle';
  while (await db.get('SELECT 1 AS ok FROM roles WHERE id = ?', id)) id += '-2';
  const code = normalizeCode(req.body?.code) || randomCode();
  if (code.length < 6) return res.status(400).json({ error: 'Der Zugangscode braucht mindestens 6 Zeichen.' });
  if (await codeInUse(code)) return res.status(409).json({ error: 'Dieser Code wird bereits für eine andere Rolle verwendet.' });
  const now = Date.now();
  const sort = ((await db.get('SELECT MAX(sort) AS m FROM roles')).m || 0) + 10;
  await db.run(`INSERT INTO roles (id, name, short_name, tier, sort, tagline, description, code_hash, code_placeholder, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
  id, name, String(req.body?.shortName || name).trim().slice(0, 40), req.body?.tier === 'haupt' ? 'haupt' : 'neben', sort,
  String(req.body?.tagline ?? '').slice(0, 80), String(req.body?.description ?? '').slice(0, 600), hashSecret(code), now, now);
  res.json({ id, code });
});

adminRouter.put('/roles/:id', async (req, res) => {
  const r = await db.get('SELECT * FROM roles WHERE id = ?', req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const b = req.body || {};
  const str = (v, fallback, max = 600) => (v === undefined ? fallback : String(v).slice(0, max));
  const active = b.active === undefined ? r.active : (b.active ? 1 : 0);
  const sort = b.sort !== undefined && Number.isFinite(Number(b.sort)) ? Number(b.sort) : r.sort;
  await db.run(`UPDATE roles SET name = ?, short_name = ?, tier = ?, sort = ?, tagline = ?, quote = ?, quote_ref = ?, description = ?, active = ?, updated_at = ? WHERE id = ?`,
    str(b.name, r.name, 80) || r.name, str(b.shortName, r.short_name, 40) || r.short_name, ['haupt', 'neben'].includes(b.tier) ? b.tier : r.tier,
    sort, str(b.tagline, r.tagline, 80), str(b.quote, r.quote, 300), str(b.quoteRef, r.quote_ref, 60), str(b.description, r.description, 600), active, Date.now(), r.id);
  if (!active) await revokeRoleSessions(r.id);
  res.json({ ok: true });
});

adminRouter.put('/roles/:id/code', async (req, res) => {
  const r = await db.get('SELECT id FROM roles WHERE id = ?', req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const code = normalizeCode(req.body?.code) || randomCode();
  if (code.length < 6) return res.status(400).json({ error: 'Der Zugangscode braucht mindestens 6 Zeichen.' });
  if (await codeInUse(code, r.id)) return res.status(409).json({ error: 'Dieser Code wird bereits für eine andere Rolle verwendet. Jede Rolle braucht einen eigenen Code.' });
  await db.run('UPDATE roles SET code_hash = ?, code_placeholder = 0, code_version = code_version + 1, updated_at = ? WHERE id = ?', hashSecret(code), Date.now(), r.id);
  await revokeRoleSessions(r.id);
  res.json({ ok: true, code });
});

adminRouter.put('/roles/:id/portrait', async (req, res) => {
  const r = await db.get('SELECT id FROM roles WHERE id = ?', req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const m = String(req.body?.dataUrl ?? '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return res.status(400).json({ error: 'Bitte lade ein JPG-, PNG- oder WebP-Bild hoch.' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 3 * 1024 * 1024) return res.status(413).json({ error: 'Das Bild ist zu groß (max. 3 MB).' });
  const now = Date.now();
  await db.batch([
    ['INSERT INTO portraits (role_id, mime, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(role_id) DO UPDATE SET mime = excluded.mime, data = excluded.data, updated_at = excluded.updated_at',
      [r.id, m[1], new Uint8Array(buf), now]],
    ['UPDATE roles SET portrait = ?, updated_at = ? WHERE id = ?', [String(now), now, r.id]],
  ]);
  res.json({ ok: true });
});

adminRouter.delete('/roles/:id/portrait', async (req, res) => {
  await db.batch([
    ['DELETE FROM portraits WHERE role_id = ?', [req.params.id]],
    ['UPDATE roles SET portrait = NULL WHERE id = ?', [req.params.id]],
  ]);
  res.json({ ok: true });
});

/* ---------- Seitenzuordnung ---------- */
adminRouter.get('/roles/:id/pages', async (req, res) => {
  const r = await db.get('SELECT id, name FROM roles WHERE id = ?', req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const det = detectedFor(r.id);
  const overrides = Object.fromEntries((await overridesFor(r.id)).map((o) => [o.page, o.mode]));
  const effective = new Set(await effectivePages(r.id));
  const pages = [];
  for (let p = 1; p <= script.pageCount; p++) {
    pages.push({ page: p, detected: !!det.reasons[p], reasons: det.reasons[p] || [], override: overrides[p] || null, assigned: effective.has(p), scenes: sceneOfPage(p) });
  }
  res.json({ role: r, pages, scenes: script.scenes.map((s) => ({ id: s.id, number: s.number, title: s.title, pages: s.pages })) });
});

adminRouter.put('/roles/:id/pages', async (req, res) => {
  const r = await db.get('SELECT id FROM roles WHERE id = ?', req.params.id);
  if (!r) return res.status(404).json({ error: 'Rolle nicht gefunden.' });
  const pages = (Array.isArray(req.body?.pages) ? req.body.pages : [req.body?.page]).map(Number).filter((p) => p >= 1 && p <= script.pageCount);
  const assign = req.body?.assign; // true | false | 'reset'
  const det = new Set(detectedFor(r.id).detectedPages);
  const now = Date.now();
  await db.batch(pages.map((p) => ((assign === 'reset' || (assign === true && det.has(p)) || (assign === false && !det.has(p)))
    ? ['DELETE FROM role_page_overrides WHERE role_id = ? AND page = ?', [r.id, p]]
    : ['INSERT INTO role_page_overrides (role_id, page, mode, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(role_id, page) DO UPDATE SET mode = excluded.mode, updated_at = excluded.updated_at',
      [r.id, p, assign ? 'add' : 'remove', now]])));
  res.json({ ok: true, pages: await effectivePages(r.id) });
});

adminRouter.get('/script.pdf', (req, res) => {
  res.set('Content-Type', 'application/pdf');
  res.send(fullPdf());
});

/* ---------- Vollständigkeitsprüfung ---------- */
adminRouter.get('/completeness', async (req, res) => {
  const roles = await db.all('SELECT id, name, short_name, active FROM roles ORDER BY sort');
  const pagesAll = await effectivePagesAll(roles.map((r) => r.id));
  const eff = Object.fromEntries(roles.map((r) => [r.id, new Set(pagesAll[r.id])]));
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
  res.json({
    pageCount: script.pageCount,
    sceneCount: scenes.length,
    totalDialogue: scenes.reduce((n, s) => n + s.dialogueCount, 0),
    roles: roles.map((r) => ({ id: r.id, name: r.name, active: !!r.active, pages: pagesAll[r.id], lines: script.roles.find((x) => x.id === r.id)?.dialogueCount || 0 })),
    scenes,
    warnings,
    generatedAt: script.generatedAt,
  });
});

/* ---------- Team ---------- */
adminRouter.get('/users', async (req, res) => {
  const users = await db.all(`SELECT u.id, u.name, u.department, u.active, u.created_at AS createdAt, u.last_login AS lastLogin,
      (SELECT COUNT(*) FROM availability a WHERE a.user_id = u.id) AS entries,
      (SELECT COUNT(*) FROM recurring r WHERE r.user_id = u.id) AS rules
    FROM users u ORDER BY u.name COLLATE NOCASE`);
  res.json({ users, departments: DEPARTMENTS });
});

adminRouter.post('/users', async (req, res) => {
  const name = cleanName(req.body?.name);
  if (name.length < 2 || name.length > 60) return res.status(400).json({ error: 'Bitte gib einen Namen an.' });
  if (await db.get('SELECT 1 AS ok FROM users WHERE name_key = ?', nameKey(name))) return res.status(409).json({ error: 'Dieser Name existiert bereits.' });
  const password = String(req.body?.password || randomCode().toLowerCase());
  const dept = DEPARTMENTS[req.body?.department] ? req.body.department : 'sonstiges';
  const info = await db.run('INSERT INTO users (name, name_key, department, password_hash, created_at) VALUES (?, ?, ?, ?, ?)', name, nameKey(name), dept, hashSecret(password), Date.now());
  res.json({ id: info.lastId, password });
});

adminRouter.put('/users/:id', async (req, res) => {
  const u = await db.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'Person nicht gefunden.' });
  const name = req.body?.name !== undefined ? cleanName(req.body.name) : u.name;
  if (name.length < 2 || name.length > 60) return res.status(400).json({ error: 'Ungültiger Name.' });
  if (await db.get('SELECT id FROM users WHERE name_key = ? AND id != ?', nameKey(name), u.id)) return res.status(409).json({ error: 'Dieser Name existiert bereits.' });
  const dept = DEPARTMENTS[req.body?.department] ? req.body.department : u.department;
  const active = req.body?.active === undefined ? u.active : (req.body.active ? 1 : 0);
  await db.run('UPDATE users SET name = ?, name_key = ?, department = ?, active = ? WHERE id = ?', name, nameKey(name), dept, active, u.id);
  if (!active) await revokeUserSessions(u.id);
  res.json({ ok: true });
});

adminRouter.post('/users/:id/password', async (req, res) => {
  const u = await db.get('SELECT id FROM users WHERE id = ?', Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'Person nicht gefunden.' });
  const password = String(req.body?.password || randomCode().toLowerCase());
  if (password.length < 8) return res.status(400).json({ error: 'Mindestens 8 Zeichen.' });
  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashSecret(password), u.id);
  await revokeUserSessions(u.id);
  res.json({ ok: true, password });
});

/** Doppelte Profile zusammenführen: Einträge von "from" gehen auf "into" über, danach wird "from" gelöscht. */
adminRouter.post('/users/merge', async (req, res) => {
  const from = Number(req.body?.from), into = Number(req.body?.into);
  if (!from || !into || from === into) return res.status(400).json({ error: 'Bitte zwei verschiedene Profile wählen.' });
  await db.batch([
    [`INSERT INTO availability (user_id, date, status, note, updated_at)
      SELECT ?, date, status, note, updated_at FROM availability WHERE user_id = ? AND true
      ON CONFLICT(user_id, date) DO NOTHING`, [into, from]],
    ['DELETE FROM availability WHERE user_id = ?', [from]],
    ['UPDATE recurring SET user_id = ? WHERE user_id = ?', [into, from]],
    ['DELETE FROM users WHERE id = ?', [from]],
  ]);
  await revokeUserSessions(from);
  res.json({ ok: true });
});

adminRouter.delete('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  await revokeUserSessions(id);
  await db.batch([
    ['DELETE FROM availability WHERE user_id = ?', [id]],
    ['DELETE FROM recurring WHERE user_id = ?', [id]],
    ['DELETE FROM users WHERE id = ?', [id]],
  ]);
  res.json({ ok: true });
});

/* ---------- Kalender-Gesamtübersicht & Drehtag-Finder ---------- */
adminRouter.get('/calendar', async (req, res) => {
  const { from, to } = req.query;
  if (!rangeOk(from, to, 120)) return res.status(400).json({ error: 'Bitte wähle einen Zeitraum von höchstens 120 Tagen.' });
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const dept = String(req.query.department ?? '');
  const users = (await db.all('SELECT id, name, department, active FROM users ORDER BY name COLLATE NOCASE'))
    .filter((u) => (!q || u.name.toLowerCase().includes(q)) && (!dept || u.department === dept));
  const ids = users.map((u) => u.id);
  const days = await effectiveForUsers(ids, from, to);
  const rules = ids.length ? (await db.all(`SELECT * FROM recurring WHERE user_id IN (${ids.map(() => '?').join(',')})`, ...ids)).map(parseRule) : [];
  res.json({ users: users.map((u) => ({ ...u, days: days[u.id], rules: rules.filter((r) => r.user_id === u.id) })) });
});

adminRouter.post('/finder', async (req, res) => {
  const { from, to } = req.body || {};
  const userIds = (Array.isArray(req.body?.userIds) ? req.body.userIds : []).map(Number).filter(Boolean);
  if (!userIds.length) return res.status(400).json({ error: 'Bitte wähle mindestens eine Person.' });
  if (!rangeOk(from, to, 370)) return res.status(400).json({ error: 'Ungültiger Zeitraum (höchstens ein Jahr).' });
  const weekdays = (Array.isArray(req.body?.weekdays) ? req.body.weekdays : []).map(Number).filter((d) => d >= 1 && d <= 7);
  res.json(await findShootingDays(userIds, from, to, { weekdays }));
});
