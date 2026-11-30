import { db } from './db.js';

/** Aktiver, angemeldeter Teamnutzer (oder null). */
export function currentUser(req) {
  if (!req.session.userId) return null;
  const u = db.prepare('SELECT id, name, department, active FROM users WHERE id = ?').get(req.session.userId);
  return u && u.active ? u : null;
}

export const isAdmin = (req) => req.session.admin === true;

/** Prüft, ob die Sitzung Zugang zur Rolle hat (Code-Version muss aktuell sein, Rolle aktiv). */
export function hasRoleAccess(req, roleId) {
  if (isAdmin(req)) return !!db.prepare('SELECT 1 FROM roles WHERE id = ?').get(roleId);
  const r = req.session.role;
  if (!r || r.id !== roleId) return false;
  const role = db.prepare('SELECT code_version, active FROM roles WHERE id = ?').get(roleId);
  return !!role && role.active === 1 && role.code_version === r.v;
}

export function requireUser(req, res, next) {
  if (currentUser(req) || isAdmin(req)) return next();
  res.status(401).json({ error: 'Bitte melde dich an.' });
}

export function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(403).json({ error: 'Nur für die Produktionsleitung.' });
}

export function requireRole(req, res, next) {
  if (!currentUser(req) && !isAdmin(req)) return res.status(401).json({ error: 'Bitte melde dich an.' });
  if (hasRoleAccess(req, req.params.roleId)) return next();
  res.status(403).json({ error: 'Kein Zugang zu diesem Rollenbereich.' });
}

/** Einfacher CSRF-Schutz: schreibende API-Aufrufe müssen einen eigenen Header senden. */
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Portal') === '1') return next();
  res.status(403).json({ error: 'Ungültige Anfrage.' });
}

export const noStore = (req, res, next) => {
  res.set('Cache-Control', 'no-store, private');
  next();
};
