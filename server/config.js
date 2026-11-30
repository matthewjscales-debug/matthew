import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  root,
  port: Number(process.env.PORT || 3000),
  dataDir: path.resolve(root, process.env.DATA_DIR || 'data'),
  scriptPdf: path.resolve(root, process.env.SCRIPT_PDF || 'private/drehbuch.pdf'),
  scriptJson: path.join(root, 'server', 'data', 'script.json'),
  // Cookies nur über HTTPS senden. Hinter einem HTTPS-Proxy (Render, Railway, Fly …) auf "true" lassen.
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production',
  trustProxy: process.env.TRUST_PROXY ?? (process.env.NODE_ENV === 'production' ? '1' : ''),
  sessionDays: 14,
  // Platzhalter – werden nur beim allerersten Start verwendet und müssen im Admin-Bereich geändert werden.
  placeholders: {
    adminPassword: 'regie-admin-2026',
    teamCode: 'CREW-2026',
  },
};
