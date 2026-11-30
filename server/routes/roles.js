import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { db, normalizeCode } from '../db.js';
import { config } from '../config.js';
import { verifySecret, rateLimit, registerFailure, clearFailures } from '../security.js';
import { requireUser, requireRole, currentUser, isAdmin, noStore } from '../guards.js';
import { rotateSession } from '../session.js';
import { script, effectivePages, scenesForPages, practiceScenes, buildPdfForPages, detectedFor, sceneById } from '../script.js';
import { characterById } from '../data/characters.js';
import { portraitSvg } from '../portraits.js';

export const rolesRouter = Router();

const publicRole = (r) => ({
  id: r.id,
  name: r.name,
  shortName: r.short_name,
  tier: r.tier,
  tagline: r.tagline,
  quote: r.quote,
  quoteRef: r.quote_ref,
  description: r.description,
  portrait: `/portraits/${r.id}?v=${encodeURIComponent(r.portrait || 'default')}`,
});

/** Charakterkarten – nur für angemeldete Teammitglieder. Keine Codes, keine Drehbuchinhalte. */
rolesRouter.get('/roles', requireUser, (req, res) => {
  const rows = db.prepare('SELECT * FROM roles WHERE active = 1 ORDER BY sort, name').all();
  res.json({ roles: rows.map(publicRole), unlocked: req.session.role?.id || null });
});

/** Zugangscode für genau eine Rolle prüfen. Codes funktionieren nie rollenübergreifend. */
rolesRouter.post('/roles/:roleId/unlock', requireUser, (req, res) => {
  const { roleId } = req.params;
  const key = `unlock:${req.ip}`;
  const limit = rateLimit(key, 10);
  if (!limit.ok) return res.status(429).json({ error: `Zu viele Fehlversuche. Bitte in ${Math.ceil(limit.retryAfter / 60)} Minuten erneut versuchen.` });
  const role = db.prepare('SELECT id, code_hash, code_version, active FROM roles WHERE id = ?').get(roleId);
  const ok = role && role.active === 1 && verifySecret(normalizeCode(req.body?.code), role.code_hash);
  if (!ok) {
    registerFailure(key);
    return res.status(401).json({ error: 'Dieser Code öffnet diese Rolle nicht.' });
  }
  clearFailures(key);
  req.session.role = { id: role.id, v: role.code_version };
  rotateSession(req, res);
  res.json({ ok: true, redirect: `/rolle/${role.id}` });
});

/** Rollenbereich verlassen (Teamanmeldung bleibt bestehen). */
rolesRouter.post('/roles/lock', (req, res) => {
  delete req.session.role;
  if (req.sessionId) req.saveSession();
  res.json({ ok: true });
});

/* ---------- Geschützter Rollenbereich ---------- */
const role = Router({ mergeParams: true });
role.use(requireRole, noStore);

const loadRole = (id) => db.prepare('SELECT * FROM roles WHERE id = ?').get(id);

role.get('/overview', (req, res) => {
  const r = loadRole(req.params.roleId);
  const pages = effectivePages(r.id);
  const scenes = scenesForPages(pages);
  const practice = practiceScenes(r.id);
  const lines = practice.flatMap((s) => s.elements.filter((e) => e.type === 'dialogue' && e.speakers?.includes(r.id)));
  const ch = characterById[r.id];
  res.json({
    role: { ...publicRole(r), aliases: ch?.aliases || [r.short_name] },
    stats: {
      scenes: scenes.length,
      pages: pages.length,
      lines: lines.length,
      words: lines.reduce((n, l) => n + l.text.split(/\s+/).filter(Boolean).length, 0),
      totalPages: script.pageCount,
    },
    pages: pages.map((p) => ({ page: p, scenes: scenes.filter((s) => s.pages.includes(p)).map((s) => s.id) })),
    scenes: scenes.map((s) => ({
      id: s.id, number: s.number, heading: s.heading, title: s.title, location: s.location, setting: s.setting,
      pages: s.pages.filter((p) => pages.includes(p)),
      lines: practice.find((x) => x.id === s.id)?.elements.filter((e) => e.type === 'dialogue' && e.speakers?.includes(r.id)).length || 0,
      cast: script.roles.filter((x) => x.scenes.includes(s.id)).map((x) => x.id),
    })),
    viaAdmin: isAdmin(req) && req.session.role?.id !== r.id,
    user: currentUser(req)?.name || null,
  });
});

/** Original-Drehbuchseiten als PDF – ausschließlich die freigegebenen Seiten dieser Rolle. */
role.get('/pages.pdf', async (req, res, next) => {
  try {
    const pages = effectivePages(req.params.roleId);
    if (!pages.length) return res.status(404).json({ error: 'Für diese Rolle sind noch keine Seiten freigegeben.' });
    const buf = await buildPdfForPages(pages);
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="Michael-Garcia_${req.params.roleId}_Drehbuchseiten.pdf"`);
    res.set('X-Original-Pages', pages.join(','));
    res.send(buf);
  } catch (e) { next(e); }
});

role.get('/scenes', (req, res) => {
  res.json({ scenes: practiceScenes(req.params.roleId), roleId: req.params.roleId });
});

role.get('/prep', (req, res) => {
  const ch = characterById[req.params.roleId];
  res.json({ sections: ch?.prep || [] });
});

role.get('/locations', (req, res) => {
  const pages = effectivePages(req.params.roleId);
  const scenes = scenesForPages(pages);
  const groups = {};
  for (const s of scenes) {
    const g = (groups[s.location.key] ||= { key: s.location.key, name: s.location.name, scenes: [] });
    g.scenes.push({
      id: s.id, number: s.number, title: s.title, heading: s.heading, setting: s.setting, detail: s.location.detail,
      pages: s.pages.filter((p) => pages.includes(p)),
      cast: script.roles.filter((x) => x.scenes.includes(s.id)).map((x) => x.id),
    });
  }
  const names = Object.fromEntries(db.prepare('SELECT id, short_name FROM roles').all().map((r) => [r.id, r.short_name]));
  res.json({ locations: Object.values(groups), names });
});

/* Notizen – gehören ausschließlich zum Rollenbereich. */
const NOTE_CATS = ['gedanken', 'interpretation', 'emotion', 'dialog', 'frage', 'regie'];
const cleanNote = (b) => ({
  category: NOTE_CATS.includes(b?.category) ? b.category : 'gedanken',
  scene_id: b?.sceneId && sceneById[b.sceneId] ? b.sceneId : null,
  title: String(b?.title ?? '').slice(0, 140),
  body: String(b?.body ?? '').slice(0, 20000),
});

role.get('/notes', (req, res) => {
  res.json({ notes: db.prepare('SELECT id, category, scene_id AS sceneId, title, body, created_at AS createdAt, updated_at AS updatedAt FROM role_notes WHERE role_id = ? ORDER BY updated_at DESC').all(req.params.roleId) });
});
role.post('/notes', (req, res) => {
  const n = cleanNote(req.body);
  if (!n.title && !n.body) return res.status(400).json({ error: 'Die Notiz ist leer.' });
  const now = Date.now();
  const info = db.prepare('INSERT INTO role_notes (role_id, category, scene_id, title, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(req.params.roleId, n.category, n.scene_id, n.title, n.body, now, now);
  res.json({ id: Number(info.lastInsertRowid) });
});
role.put('/notes/:id', (req, res) => {
  const n = cleanNote(req.body);
  const info = db.prepare('UPDATE role_notes SET category = ?, scene_id = ?, title = ?, body = ?, updated_at = ? WHERE id = ? AND role_id = ?')
    .run(n.category, n.scene_id, n.title, n.body, Date.now(), Number(req.params.id), req.params.roleId);
  if (!info.changes) return res.status(404).json({ error: 'Notiz nicht gefunden.' });
  res.json({ ok: true });
});
role.delete('/notes/:id', (req, res) => {
  db.prepare('DELETE FROM role_notes WHERE id = ? AND role_id = ?').run(Number(req.params.id), req.params.roleId);
  res.json({ ok: true });
});

rolesRouter.use('/role/:roleId', role);

/* ---------- Porträts ---------- */
export function portraitHandler(req, res) {
  if (!currentUser(req) && !isAdmin(req)) return res.status(401).end();
  const r = db.prepare('SELECT id, name, portrait FROM roles WHERE id = ?').get(req.params.roleId);
  if (!r) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=86400');
  if (r.portrait) {
    const file = path.join(config.dataDir, 'portraits', path.basename(r.portrait));
    if (fs.existsSync(file)) return res.sendFile(file);
  }
  res.type('image/svg+xml').send(portraitSvg(r.id, r.name));
}

export { detectedFor };
