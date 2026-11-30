import { Router } from 'express';
import { db, getSetting, normalizeCode } from '../db.js';
import { hashSecret, verifySecret, rateLimit, registerFailure, clearFailures } from '../security.js';
import { currentUser, isAdmin } from '../guards.js';
import { rotateSession } from '../session.js';

export const DEPARTMENTS = {
  schauspiel: 'Schauspiel',
  regie: 'Regie',
  kamera: 'Kamera',
  ton: 'Ton',
  licht: 'Licht',
  produktion: 'Produktion',
  maske: 'Maske & Kostüm',
  ausstattung: 'Ausstattung',
  sonstiges: 'Weitere Crew',
};

export const nameKey = (n) => n.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
export const cleanName = (n) => String(n ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');

export const authRouter = Router();

authRouter.get('/me', async (req, res) => {
  const user = await currentUser(req);
  res.json({
    user: user ? { id: user.id, name: user.name, department: user.department } : null,
    role: req.session.role?.id || null,
    admin: isAdmin(req),
    departments: DEPARTMENTS,
  });
});

authRouter.post('/register', async (req, res) => {
  const key = `register:${req.ip}`;
  const limit = rateLimit(key, 10);
  if (!limit.ok) return res.status(429).json({ error: `Zu viele Versuche. Bitte in ${Math.ceil(limit.retryAfter / 60)} Minuten erneut versuchen.` });
  const name = cleanName(req.body?.name);
  const password = String(req.body?.password ?? '');
  const department = DEPARTMENTS[req.body?.department] ? req.body.department : 'sonstiges';
  if (name.length < 2 || name.length > 60) return res.status(400).json({ error: 'Bitte gib deinen Namen an (2–60 Zeichen).' });
  if (password.length < 8) return res.status(400).json({ error: 'Das Passwort braucht mindestens 8 Zeichen.' });
  if (!verifySecret(normalizeCode(req.body?.teamCode), await getSetting('team_code_hash'))) {
    registerFailure(key);
    return res.status(403).json({ error: 'Der Team-Einladungscode ist nicht korrekt.' });
  }
  if (await db.get('SELECT 1 AS ok FROM users WHERE name_key = ?', nameKey(name))) {
    return res.status(409).json({ error: 'Dieser Name ist bereits registriert. Bitte melde dich an oder ergänze z. B. deinen Nachnamen.' });
  }
  const now = Date.now();
  const info = await db.run('INSERT INTO users (name, name_key, department, password_hash, created_at, last_login) VALUES (?, ?, ?, ?, ?, ?)',
    name, nameKey(name), department, hashSecret(password), now, now);
  clearFailures(key);
  req.session.userId = info.lastId;
  await rotateSession(req, res);
  res.json({ ok: true });
});

authRouter.post('/login', async (req, res) => {
  const name = cleanName(req.body?.name);
  const key = `login:${req.ip}:${nameKey(name)}`;
  const limit = rateLimit(key, 8);
  if (!limit.ok) return res.status(429).json({ error: `Zu viele Versuche. Bitte in ${Math.ceil(limit.retryAfter / 60)} Minuten erneut versuchen.` });
  const user = await db.get('SELECT id, password_hash, active FROM users WHERE name_key = ?', nameKey(name));
  const ok = user && verifySecret(String(req.body?.password ?? ''), user.password_hash);
  if (!ok) {
    registerFailure(key);
    return res.status(401).json({ error: 'Name oder Passwort stimmen nicht.' });
  }
  if (!user.active) return res.status(403).json({ error: 'Dein Zugang ist deaktiviert. Bitte wende dich an die Produktion.' });
  clearFailures(key);
  await db.run('UPDATE users SET last_login = ? WHERE id = ?', Date.now(), user.id);
  req.session.userId = user.id;
  await rotateSession(req, res);
  res.json({ ok: true });
});

authRouter.post('/logout', async (req, res) => {
  await req.destroySession();
  res.json({ ok: true });
});

authRouter.put('/password', async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ error: 'Bitte melde dich an.' });
  const row = await db.get('SELECT password_hash FROM users WHERE id = ?', user.id);
  if (!verifySecret(String(req.body?.current ?? ''), row.password_hash)) return res.status(403).json({ error: 'Das aktuelle Passwort stimmt nicht.' });
  const next = String(req.body?.next ?? '');
  if (next.length < 8) return res.status(400).json({ error: 'Das neue Passwort braucht mindestens 8 Zeichen.' });
  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashSecret(next), user.id);
  res.json({ ok: true });
});

authRouter.put('/profile', async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ error: 'Bitte melde dich an.' });
  const department = DEPARTMENTS[req.body?.department] ? req.body.department : user.department;
  await db.run('UPDATE users SET department = ? WHERE id = ?', department, user.id);
  res.json({ ok: true });
});
