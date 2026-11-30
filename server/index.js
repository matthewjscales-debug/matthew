import express from 'express';
import path from 'node:path';
import { config } from './config.js';
import { initDb, db, dbKind } from './db.js';
import { sessionMiddleware } from './session.js';
import { csrfGuard, signedIn, isAdmin, hasRoleAccess } from './guards.js';
import { authRouter } from './routes/auth.js';
import { rolesRouter, portraitHandler } from './routes/roles.js';
import { calendarRouter } from './routes/calendar.js';
import { adminRouter } from './routes/admin.js';

await initDb();

export const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy);

app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob:",
      "worker-src 'self' blob:",
      "connect-src 'self'",
      "media-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  });
  if (config.cookieSecure) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});

/* ---------- Statische Dateien (ohne Drehbuchinhalte, vor der Session-Prüfung) ---------- */
const pub = path.join(config.root, 'public');
const pdfjs = path.join(config.root, 'node_modules', 'pdfjs-dist');
app.use('/vendor/pdfjs', express.static(path.join(pdfjs, 'build'), { maxAge: '7d', index: false }));
app.use('/vendor/pdfjs/standard_fonts', express.static(path.join(pdfjs, 'standard_fonts'), { maxAge: '7d' }));
app.use('/assets', express.static(path.join(pub, 'assets'), { maxAge: '1h' }));
app.get('/healthz', (req, res) => res.json({ ok: true, storage: dbKind }));

app.use(express.json({ limit: '5mb' }));
app.use(sessionMiddleware);

/* ---------- API ---------- */
const api = express.Router();
api.use(csrfGuard);
api.use('/auth', authRouter);
api.use('/', rolesRouter);
api.use('/calendar', calendarRouter);
api.use('/admin', adminRouter);
api.use((req, res) => res.status(404).json({ error: 'Nicht gefunden.' }));
app.use('/api', api);

app.get('/portraits/:roleId', portraitHandler);

/* ---------- Seiten (serverseitig geschützt) ---------- */
const page = (file) => (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.join(pub, file));
};
const needLogin = (file) => async (req, res) => {
  if (!(await signedIn(req))) return res.redirect(302, `/?weiter=${encodeURIComponent(req.originalUrl)}`);
  page(file)(req, res);
};

app.get('/', async (req, res) => page((await signedIn(req)) ? 'home.html' : 'welcome.html')(req, res));
app.get('/figuren', needLogin('characters.html'));
app.get('/kalender', needLogin('calendar.html'));
app.get('/film', needLogin('about.html'));
app.get('/admin', page('admin.html'));
app.get('/rolle/:roleId', async (req, res) => {
  if (!(await signedIn(req))) return res.redirect(302, `/?weiter=${encodeURIComponent(req.originalUrl)}`);
  const exists = await db.get('SELECT 1 AS ok FROM roles WHERE id = ? AND active = 1', req.params.roleId);
  if (!exists && !isAdmin(req)) return page('404.html')(req, res.status(404));
  page((await hasRoleAccess(req, req.params.roleId)) ? 'role.html' : 'gate.html')(req, res);
});

app.use((req, res) => page('404.html')(req, res.status(404)));

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Interner Fehler.' });
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(config.root, 'server', 'index.js')) {
  app.listen(config.port, () => {
    console.log(`Michael Garcia – Portal läuft auf http://localhost:${config.port}`);
  });
}
