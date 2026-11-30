import { Router } from 'express';
import { db, normalizeCode } from '../db.js';
import { verifySecret, rateLimit, registerFailure, clearFailures } from '../security.js';
import { requireUser, requireRole, currentUser, isAdmin, signedIn, noStore } from '../guards.js';
import { rotateSession } from '../session.js';
import { script, effectivePages, scenesForPages, practiceScenes, buildPdfForPages, sceneById } from '../script.js';
import { characterById } from '../data/characters.js';
import { portraitSvg } from '../portraits.js';

export const rolesRouter = Router();

/** roles.portrait enthält nur eine Versionsmarke; das Bild selbst liegt in der Tabelle portraits. */
export const publicRole = (r) => ({
  id: r.id,
  name: r.name,
  shortName: r.short_name,
  tier: r.tier,
  tagline: r.tagline,
  quote: r.quote,
  quoteRef: r.quote_ref,
  description: r.description,
  portrait: `/portraits/${r.id}?v=${encodeURIComponent(r.portrait || 'konzept')}`,
});

/** Charakterkarten – nur für angemeldete Teammitglieder. Keine Codes, keine Drehbuchinhalte. */
rolesRouter.get('/roles', requireUser, async (req, res) => {
  const rows = await db.all('SELECT * FROM roles WHERE active = 1 ORDER BY sort, name');
  res.json({ roles: rows.map(publicRole), unlocked: req.session.role?.id || null });
});

/** Zugangscode für genau eine Rolle prüfen. Codes funktionieren nie rollenübergreifend. */
rolesRouter.post('/roles/:roleId/unlock', requireUser, async (req, res) => {
  const { roleId } = req.params;
  const key = `unlock:${req.ip}`;
  const limit = rateLimit(key, 10);
  if (!limit.ok) return res.status(429).json({ error: `Zu viele Fehlversuche. Bitte in ${Math.ceil(limit.retryAfter / 60)} Minuten erneut versuchen.` });
  const role = await db.get('SELECT id, code_hash, code_version, active FROM roles WHERE id = ?', roleId);
  const ok = role && role.active === 1 && verifySecret(normalizeCode(req.body?.code), role.code_hash);
  if (!ok) {
    registerFailure(key);
    return res.status(401).json({ error: 'Dieser Code öffnet diese Rolle nicht.' });
  }
  clearFailures(key);
  req.session.role = { id: role.id, v: role.code_version };
  await rotateSession(req, res);
  res.json({ ok: true, redirect: `/rolle/${role.id}` });
});

/** Rollenbereich verlassen (Teamanmeldung bleibt bestehen). */
rolesRouter.post('/roles/lock', async (req, res) => {
  delete req.session.role;
  if (req.sessionId) await req.saveSession();
  res.json({ ok: true });
});

/* ---------- Geschützter Rollenbereich ---------- */
const role = Router({ mergeParams: true });
role.use(requireRole, noStore);

const loadRole = (id) => db.get('SELECT * FROM roles WHERE id = ?', id);
const isMine = (e, id) => e.type === 'dialogue' && e.speakers?.includes(id);

role.get('/overview', async (req, res) => {
  const r = await loadRole(req.params.roleId);
  const pages = await effectivePages(r.id);
  const scenes = scenesForPages(pages);
  const practice = await practiceScenes(r.id, pages);
  const lines = practice.flatMap((s) => s.elements.filter((e) => isMine(e, r.id)));
  const ch = characterById[r.id];
  const user = await currentUser(req);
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
      lines: practice.find((x) => x.id === s.id)?.elements.filter((e) => isMine(e, r.id)).length || 0,
      cast: script.roles.filter((x) => x.scenes.includes(s.id)).map((x) => x.id),
    })),
    viaAdmin: isAdmin(req) && req.session.role?.id !== r.id,
    user: user?.name || null,
  });
});

/** Original-Drehbuchseiten als PDF – ausschließlich die freigegebenen Seiten dieser Rolle. */
role.get('/pages.pdf', async (req, res) => {
  const pages = await effectivePages(req.params.roleId);
  if (!pages.length) return res.status(404).json({ error: 'Für diese Rolle sind noch keine Seiten freigegeben.' });
  const buf = await buildPdfForPages(pages);
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="Michael-Garcia_${req.params.roleId}_Drehbuchseiten.pdf"`);
  res.set('X-Original-Pages', pages.join(','));
  res.send(buf);
});

role.get('/scenes', async (req, res) => {
  res.json({ scenes: await practiceScenes(req.params.roleId), roleId: req.params.roleId });
});

role.get('/prep', (req, res) => {
  res.json({ sections: characterById[req.params.roleId]?.prep || [] });
});

role.get('/locations', async (req, res) => {
  const pages = await effectivePages(req.params.roleId);
  const groups = {};
  for (const s of scenesForPages(pages)) {
    const g = (groups[s.location.key] ||= { key: s.location.key, name: s.location.name, scenes: [] });
    g.scenes.push({
      id: s.id, number: s.number, title: s.title, heading: s.heading, setting: s.setting, detail: s.location.detail,
      pages: s.pages.filter((p) => pages.includes(p)),
      cast: script.roles.filter((x) => x.scenes.includes(s.id)).map((x) => x.id),
    });
  }
  const names = Object.fromEntries((await db.all('SELECT id, short_name FROM roles')).map((r) => [r.id, r.short_name]));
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

role.get('/notes', async (req, res) => {
  res.json({ notes: await db.all('SELECT id, category, scene_id AS sceneId, title, body, created_at AS createdAt, updated_at AS updatedAt FROM role_notes WHERE role_id = ? ORDER BY updated_at DESC', req.params.roleId) });
});
role.post('/notes', async (req, res) => {
  const n = cleanNote(req.body);
  if (!n.title && !n.body) return res.status(400).json({ error: 'Die Notiz ist leer.' });
  const now = Date.now();
  const info = await db.run('INSERT INTO role_notes (role_id, category, scene_id, title, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    req.params.roleId, n.category, n.scene_id, n.title, n.body, now, now);
  res.json({ id: info.lastId });
});
role.put('/notes/:id', async (req, res) => {
  const n = cleanNote(req.body);
  const info = await db.run('UPDATE role_notes SET category = ?, scene_id = ?, title = ?, body = ?, updated_at = ? WHERE id = ? AND role_id = ?',
    n.category, n.scene_id, n.title, n.body, Date.now(), Number(req.params.id), req.params.roleId);
  if (!info.changes) return res.status(404).json({ error: 'Notiz nicht gefunden.' });
  res.json({ ok: true });
});
role.delete('/notes/:id', async (req, res) => {
  await db.run('DELETE FROM role_notes WHERE id = ? AND role_id = ?', Number(req.params.id), req.params.roleId);
  res.json({ ok: true });
});

rolesRouter.use('/role/:roleId', role);

/* ---------- Porträts (aus der Datenbank, sonst Konzeptbild) ---------- */
export async function portraitHandler(req, res) {
  if (!(await signedIn(req))) return res.status(401).end();
  const r = await db.get('SELECT id, name, portrait FROM roles WHERE id = ?', req.params.roleId);
  if (!r) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=86400');
  if (r.portrait) {
    const img = await db.get('SELECT mime, data FROM portraits WHERE role_id = ?', r.id);
    if (img) return res.type(img.mime).send(Buffer.from(img.data));
  }
  res.type('image/svg+xml').send(portraitSvg(r.id, r.name));
}
