import { db } from './db.js';

export const STATUSES = ['available', 'maybe', 'unavailable'];
const DAY = 86400000;

export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const toMs = (s) => Date.parse(s + 'T00:00:00Z');
const toStr = (ms) => new Date(ms).toISOString().slice(0, 10);
/** ISO-Wochentag: 1 = Montag … 7 = Sonntag */
export const isoWeekday = (s) => ((new Date(toMs(s)).getUTCDay() + 6) % 7) + 1;
const mondayOf = (ms) => ms - (((new Date(ms).getUTCDay() + 6) % 7) * DAY);

export function* eachDay(from, to) {
  for (let t = toMs(from); t <= toMs(to); t += DAY) yield toStr(t);
}

export function rangeOk(from, to, maxDays = 400) {
  return isDate(from) && isDate(to) && toMs(to) >= toMs(from) && (toMs(to) - toMs(from)) / DAY <= maxDays;
}

export function parseRule(row) {
  return { ...row, weekdays: row.weekdays.split(',').map(Number) };
}

export function ruleMatches(rule, date) {
  if (date < rule.start_date) return false;
  if (rule.end_date && date > rule.end_date) return false;
  if (!rule.weekdays.includes(isoWeekday(date))) return false;
  if (rule.interval_weeks > 1) {
    const weeks = Math.round((mondayOf(toMs(date)) - mondayOf(toMs(rule.start_date))) / (7 * DAY));
    if (weeks % rule.interval_weeks !== 0) return false;
  }
  return true;
}

/** Effektive Verfügbarkeit eines Nutzers je Tag. Manuelle Einträge haben Vorrang (Ausnahmen). */
export function effectiveForUser(userId, from, to) {
  const manual = new Map(db.prepare('SELECT date, status, note FROM availability WHERE user_id = ? AND date BETWEEN ? AND ?')
    .all(userId, from, to).map((r) => [r.date, r]));
  const rules = db.prepare('SELECT * FROM recurring WHERE user_id = ? ORDER BY updated_at DESC').all(userId).map(parseRule);
  const days = {};
  for (const d of eachDay(from, to)) {
    const m = manual.get(d);
    const rule = rules.find((r) => ruleMatches(r, d));
    if (m) days[d] = { status: m.status, source: 'manual', note: m.note, overridesRule: rule ? rule.id : null };
    else if (rule) days[d] = { status: rule.status, source: 'recurring', ruleId: rule.id, note: rule.note };
  }
  return days;
}

/**
 * Drehtag-Finder: bewertet jeden Tag im Zeitraum für die ausgewählten Personen.
 *  ideal     – alle verfügbar
 *  possible  – niemand verhindert, aber Unsicherheiten / fehlende Angaben
 *  conflict  – mindestens eine Person nicht verfügbar
 */
export function findShootingDays(userIds, from, to, { weekdays } = {}) {
  const users = userIds.map((id) => db.prepare('SELECT id, name, department FROM users WHERE id = ?').get(id)).filter(Boolean);
  const per = Object.fromEntries(users.map((u) => [u.id, effectiveForUser(u.id, from, to)]));
  const days = [];
  for (const d of eachDay(from, to)) {
    if (weekdays?.length && !weekdays.includes(isoWeekday(d))) continue;
    const people = users.map((u) => {
      const e = per[u.id][d];
      return { id: u.id, name: u.name, department: u.department, status: e?.status || 'none', source: e?.source || null };
    });
    const count = (s) => people.filter((p) => p.status === s).length;
    const available = count('available');
    const maybe = count('maybe');
    const unavailable = count('unavailable');
    const none = count('none');
    const category = unavailable > 0 ? 'conflict' : available === people.length ? 'ideal' : 'possible';
    // Punkte: verfügbar 3, unsicher 1, keine Angabe 0.5, nicht verfügbar −5
    const score = available * 3 + maybe * 1 + none * 0.5 - unavailable * 5;
    days.push({ date: d, weekday: isoWeekday(d), category, available, maybe, unavailable, none, score, people });
  }
  const order = { ideal: 0, possible: 1, conflict: 2 };
  const ranked = [...days].sort((a, b) => order[a.category] - order[b.category] || b.score - a.score || a.date.localeCompare(b.date));
  return { users, days, ranked };
}
