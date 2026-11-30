import { db } from './db.js';

/** Aktiver, angemeldeter Teamnutzer (oder null). Wird pro Anfrage zwischengespeichert. */
export async function currentUser(req) {
  if (req._user !== undefined) return req._user;
  let u = null;
  if (req.session.userId) {
    u = await db.get('SELECT id, name, department, active FROM users WHERE id = ?', req.session.userId);
    if (!u || !u.active) u = null;
  }
  req._user = u;
  return u;
}

export const isAdmin = (req) => req.session.admin === true;
export const signedIn = async (req) => isAdmin(req) || !!(await currentUser(req));

/** Prüft, ob die Sitzung Zugang zur Rolle hat (Code-Version muss aktuell sein, Rolle aktiv). */
export async function hasRoleAccess(req, roleId) {
  if (isAdmin(req)) return !!(await db.get('SELECT 1 AS ok FROM roles WHERE id = ?', roleId));
  const r = req.session.role;
  if (!r || r.id !== roleId) return false;
  const role = await db.get('SELECT code_version, active FROM roles WHERE id = ?', roleId);
  return !!role && role.active === 1 && role.code_version === r.v;
}

export async function requireUser(req, res, next) {
  if (await signedIn(req)) return next();
  res.status(401).json({ error: 'Bitte melde dich an.' });
}

export function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(403).json({ error: 'Nur für die Produktionsleitung.' });
}

export async function requireRole(req, res, next) {
  if (!(await signedIn(req))) return res.status(401).json({ error: 'Bitte melde dich an.' });
  if (await hasRoleAccess(req, req.params.roleId)) return next();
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
