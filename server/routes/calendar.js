import { Router } from 'express';
import { db } from '../db.js';
import { currentUser, noStore } from '../guards.js';
import { STATUSES, isDate, rangeOk, effectiveForUser, parseRule } from '../calendar.js';

/** Eigener Kalender – jede Person sieht und bearbeitet ausschließlich die eigenen Einträge. */
export const calendarRouter = Router();
calendarRouter.use(noStore, (req, res, next) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Bitte melde dich mit deinem persönlichen Profil an.' });
  req.user = user;
  next();
});

calendarRouter.get('/', (req, res) => {
  const { from, to } = req.query;
  if (!rangeOk(from, to, 120)) return res.status(400).json({ error: 'Ungültiger Zeitraum.' });
  const rules = db.prepare('SELECT * FROM recurring WHERE user_id = ? ORDER BY created_at').all(req.user.id).map(parseRule);
  res.json({ days: effectiveForUser(req.user.id, from, to), rules });
});

calendarRouter.get('/entries', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  res.json({
    entries: db.prepare('SELECT date, status, note FROM availability WHERE user_id = ? AND date >= ? ORDER BY date LIMIT 500').all(req.user.id, today),
  });
});

/** Mehrere Tage auf einmal setzen oder löschen (status = "clear"). */
calendarRouter.put('/days', (req, res) => {
  const dates = Array.isArray(req.body?.dates) ? [...new Set(req.body.dates)].filter(isDate) : [];
  const status = req.body?.status;
  const note = String(req.body?.note ?? '').slice(0, 200);
  if (!dates.length || dates.length > 400) return res.status(400).json({ error: 'Bitte wähle mindestens einen Tag.' });
  if (status !== 'clear' && !STATUSES.includes(status)) return res.status(400).json({ error: 'Unbekannter Status.' });
  const now = Date.now();
  const del = db.prepare('DELETE FROM availability WHERE user_id = ? AND date = ?');
  const up = db.prepare(`INSERT INTO availability (user_id, date, status, note, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id, date) DO UPDATE SET status = excluded.status, note = excluded.note, updated_at = excluded.updated_at`);
  db.exec('BEGIN');
  try {
    for (const d of dates) status === 'clear' ? del.run(req.user.id, d) : up.run(req.user.id, d, status, note, now);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ ok: true });
});

function cleanRule(b) {
  const weekdays = [...new Set((Array.isArray(b?.weekdays) ? b.weekdays : []).map(Number))].filter((d) => d >= 1 && d <= 7).sort();
  if (!weekdays.length) return { error: 'Bitte wähle mindestens einen Wochentag.' };
  if (!STATUSES.includes(b?.status)) return { error: 'Unbekannter Status.' };
  if (!isDate(b?.startDate)) return { error: 'Bitte gib ein Startdatum an.' };
  const endDate = b?.endDate ? String(b.endDate) : null;
  if (endDate && (!isDate(endDate) || endDate < b.startDate)) return { error: 'Das Enddatum muss nach dem Startdatum liegen.' };
  const interval = [1, 2, 3, 4].includes(Number(b?.intervalWeeks)) ? Number(b.intervalWeeks) : 1;
  return { weekdays: weekdays.join(','), status: b.status, start_date: b.startDate, end_date: endDate, interval_weeks: interval, note: String(b?.note ?? '').slice(0, 200) };
}

calendarRouter.post('/rules', (req, res) => {
  const r = cleanRule(req.body);
  if (r.error) return res.status(400).json(r);
  const now = Date.now();
  const info = db.prepare('INSERT INTO recurring (user_id, weekdays, status, start_date, end_date, interval_weeks, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(req.user.id, r.weekdays, r.status, r.start_date, r.end_date, r.interval_weeks, r.note, now, now);
  res.json({ id: Number(info.lastInsertRowid) });
});

calendarRouter.put('/rules/:id', (req, res) => {
  const r = cleanRule(req.body);
  if (r.error) return res.status(400).json(r);
  const info = db.prepare('UPDATE recurring SET weekdays = ?, status = ?, start_date = ?, end_date = ?, interval_weeks = ?, note = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(r.weekdays, r.status, r.start_date, r.end_date, r.interval_weeks, r.note, Date.now(), Number(req.params.id), req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Wiederholung nicht gefunden.' });
  res.json({ ok: true });
});

calendarRouter.delete('/rules/:id', (req, res) => {
  db.prepare('DELETE FROM recurring WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});
