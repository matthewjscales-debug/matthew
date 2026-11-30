import crypto from 'node:crypto';

/* ---------- Hashing (scrypt, pro Eintrag eigener Salt) ---------- */
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };

export function hashSecret(secret) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(secret), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifySecret(secret, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const [algo, n, saltB64, hashB64] = stored.split('$');
  if (algo !== 'scrypt') return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(String(secret), Buffer.from(saltB64, 'base64'), expected.length, { N: Number(n), r: SCRYPT.r, p: SCRYPT.p });
  return crypto.timingSafeEqual(expected, actual);
}

/* ---------- Rate-Limit für Code- und Passworteingaben ---------- */
const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;

export function rateLimit(key, max = 8) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.reset < now) {
    attempts.set(key, { count: 0, reset: now + WINDOW_MS });
    return { ok: true };
  }
  if (entry.count >= max) return { ok: false, retryAfter: Math.ceil((entry.reset - now) / 1000) };
  return { ok: true };
}
export function registerFailure(key) {
  const e = attempts.get(key);
  if (e) e.count += 1;
}
export function clearFailures(key) {
  attempts.delete(key);
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of attempts) if (v.reset < now) attempts.delete(k);
}, 60_000).unref();

/* ---------- Hilfen ---------- */
export function randomCode(prefix = '') {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let s = '';
  for (let i = 0; i < 8; i++) s += alphabet[bytes[i] % alphabet.length];
  return `${prefix}${s.slice(0, 4)}-${s.slice(4)}`;
}

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
