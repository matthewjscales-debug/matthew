/** Daten überstehen einen Neustart (neuer Prozess, gleiche Datenbank). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-restart-'));
const port = 4300 + Math.floor(Math.random() * 500);
const base = `http://127.0.0.1:${port}`;

async function start() {
  const p = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, DATA_DIR: dataDir, PORT: String(port), NODE_ENV: 'test' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(base + '/healthz')).ok) return p; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server startet nicht');
}

test('Profil, Kalender und Notizen bleiben nach Neustart erhalten', async () => {
  let srv = await start();
  const h = { 'X-Portal': '1', 'content-type': 'application/json' };
  let r = await fetch(base + '/api/auth/register', { method: 'POST', headers: h, body: JSON.stringify({ name: 'Neustart Test', password: 'passwort123', teamCode: 'CREW-2026' }) });
  let cookie = r.headers.get('set-cookie').split(';')[0];
  await fetch(base + '/api/calendar/days', { method: 'PUT', headers: { ...h, cookie }, body: JSON.stringify({ dates: ['2027-01-05'], status: 'maybe' }) });
  r = await fetch(base + '/api/roles/riah/unlock', { method: 'POST', headers: { ...h, cookie }, body: JSON.stringify({ code: 'POPCORN-0505' }) });
  cookie = r.headers.get('set-cookie').split(';')[0];
  await fetch(base + '/api/role/riah/notes', { method: 'POST', headers: { ...h, cookie }, body: JSON.stringify({ title: 'bleibt', body: 'x' }) });
  srv.kill();
  await new Promise((r) => setTimeout(r, 300));

  srv = await start();
  try {
    // Sitzung gilt weiter, Daten sind da
    const days = await (await fetch(base + '/api/calendar?from=2027-01-01&to=2027-01-31', { headers: { cookie } })).json();
    assert.equal(days.days['2027-01-05'].status, 'maybe');
    const notes = await (await fetch(base + '/api/role/riah/notes', { headers: { cookie } })).json();
    assert.equal(notes.notes[0].title, 'bleibt');
  } finally {
    srv.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
