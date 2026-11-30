/**
 * Qualitätskontrolle: Zugangscodes, Rollentrennung, Originalseiten, Notizen, Kalender.
 * Ausführen: npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-test-'));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = 'test';

let server, base;
before(async () => {
  const { app } = await import('../server/index.js');
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server?.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

/** Minimaler Client mit Cookie-Speicher */
function client() {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      redirect: 'manual',
      headers: { 'X-Portal': '1', ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return res;
  };
  return {
    get: (u) => call('GET', u),
    post: (u, b) => call('POST', u, b ?? {}),
    put: (u, b) => call('PUT', u, b ?? {}),
    del: (u) => call('DELETE', u),
  };
}

async function member(name) {
  const c = client();
  const r = await c.post('/api/auth/register', { name, password: 'passwort123', teamCode: 'crew-2026', department: 'schauspiel' });
  assert.equal(r.status, 200, await r.text());
  return c;
}

test('Ohne Anmeldung sind Rollen, Seiten und Kalender geschützt', async () => {
  const c = client();
  assert.equal((await c.get('/api/roles')).status, 401);
  assert.equal((await c.get('/api/role/michael/pages.pdf')).status, 401);
  assert.equal((await c.get('/api/calendar?from=2026-12-01&to=2026-12-31')).status, 401);
  assert.equal((await c.get('/rolle/michael')).status, 302);
});

test('Registrierung braucht den Team-Code', async () => {
  const r = await client().post('/api/auth/register', { name: 'Fremd', password: 'passwort123', teamCode: 'FALSCH' });
  assert.equal(r.status, 403);
});

test('Jeder Code öffnet ausschließlich seine eigene Rolle', async () => {
  const c = await member('Darsteller Eins');
  assert.equal((await c.post('/api/roles/riah/unlock', { code: 'VISION-1307' })).status, 401, 'Michael-Code darf Riah nicht öffnen');
  assert.equal((await c.post('/api/roles/michael/unlock', { code: 'vision 1307' })).status, 401);
  assert.equal((await c.post('/api/roles/michael/unlock', { code: 'vision-1307' })).status, 200);
  assert.equal((await c.get('/api/role/michael/overview')).status, 200);
  for (const url of ['/api/role/riah/overview', '/api/role/riah/pages.pdf', '/api/role/riah/scenes', '/api/role/riah/notes', '/api/admin/roles']) {
    assert.ok([403].includes((await c.get(url)).status), url);
  }
  const html = await (await c.get('/rolle/riah')).text();
  assert.match(html, /gate\.js/);
});

test('Ausgelieferte Seiten = exakt die Rollenseiten, unverändert aus dem Original', async () => {
  const c = await member('Darsteller Zwei');
  await c.post('/api/roles/tierarzt/unlock', { code: 'PLATTE-4311' });
  const res = await c.get('/api/role/tierarzt/pages.pdf');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-original-pages'), '43,44,45,46,47,48');
  const { PDFDocument } = await import('pdf-lib');
  const extract = await PDFDocument.load(new Uint8Array(await res.arrayBuffer()));
  const original = await PDFDocument.load(fs.readFileSync(path.resolve('private/drehbuch.pdf')));
  assert.equal(extract.getPageCount(), 6);
  extract.getPages().forEach((p, i) => {
    const o = original.getPage(42 + i);
    assert.deepEqual(p.getSize(), o.getSize());
  });
  const ov = await (await c.get('/api/role/tierarzt/overview')).json();
  assert.equal(ov.stats.pages, 6);
  assert.equal(ov.stats.lines, 5);
});

test('Schauspielmodus enthält den exakten Originalwortlaut', async () => {
  const c = await member('Darsteller Drei');
  await c.post('/api/roles/riah/unlock', { code: 'POPCORN-0505' });
  const { scenes } = await (await c.get('/api/role/riah/scenes')).json();
  const all = scenes.flatMap((s) => s.elements).filter((e) => e.type === 'dialogue' && e.speakers.includes('riah')).map((e) => e.text);
  assert.ok(all.includes('Du bist nicht allein.'));
  assert.ok(all.includes('Kann ich sie mal was fragen?'));
  assert.ok(scenes.every((s) => s.id !== 's11'), 'Riah kommt in Szene 11 nicht vor');
});

test('Notizen sind privat pro Rolle', async () => {
  const a = await member('Notiz A');
  await a.post('/api/roles/elijah/unlock', { code: 'OBERARZT-1503' });
  const r = await a.post('/api/role/elijah/notes', { title: 'Geheim', body: 'Nur für Elijah' });
  assert.equal(r.status, 200);
  const b = await member('Notiz B');
  await b.post('/api/roles/t/unlock', { code: 'GLEIS-2445' });
  assert.equal((await b.get('/api/role/elijah/notes')).status, 403);
  const own = await (await b.get('/api/role/t/notes')).json();
  assert.equal(own.notes.length, 0);
});

test('Codewechsel sperrt alte Sitzungen sofort', async () => {
  const actor = await member('Code Wechsel');
  await actor.post('/api/roles/dieb/unlock', { code: 'TASCHE-1112' });
  assert.equal((await actor.get('/api/role/dieb/overview')).status, 200);
  const admin = client();
  assert.equal((await admin.post('/api/admin/login', { password: 'regie-admin-2026' })).status, 200);
  assert.equal((await admin.put('/api/admin/roles/dieb/code', { code: 'NEUER-CODE-9' })).status, 200);
  assert.equal((await actor.get('/api/role/dieb/overview')).status, 403);
  assert.equal((await actor.post('/api/roles/dieb/unlock', { code: 'TASCHE-1112' })).status, 401);
  assert.equal((await actor.post('/api/roles/dieb/unlock', { code: 'neuer-code-9' })).status, 200);
  // derselbe Code darf keiner zweiten Rolle gegeben werden
  assert.equal((await admin.put('/api/admin/roles/frau/code', { code: 'NEUER-CODE-9' })).status, 409);
});

test('Vollständigkeit: jeder Dialog ist der sprechenden Rolle zugeordnet', async () => {
  const admin = client();
  await admin.post('/api/admin/login', { password: 'regie-admin-2026' });
  const c = await (await admin.get('/api/admin/completeness')).json();
  assert.equal(c.pageCount, 61);
  assert.equal(c.sceneCount, 14);
  assert.equal(c.warnings.filter((w) => w.level === 'error').length, 0);
});

test('Kalender: Wiederholungen, Ausnahmen, Privatsphäre, Drehtag-Finder', async () => {
  const cam = await member('Kamera Max');
  // jeden Donnerstag nicht verfügbar
  assert.equal((await cam.post('/api/calendar/rules', { weekdays: [4], status: 'unavailable', startDate: '2026-12-01', note: 'Training' })).status, 200);
  // Ausnahme: 10.12. (Donnerstag) doch verfügbar
  assert.equal((await cam.put('/api/calendar/days', { dates: ['2026-12-10'], status: 'available' })).status, 200);
  const { days } = await (await cam.get('/api/calendar?from=2026-12-01&to=2026-12-31')).json();
  assert.equal(days['2026-12-03'].status, 'unavailable');
  assert.equal(days['2026-12-03'].source, 'recurring');
  assert.equal(days['2026-12-10'].status, 'available');
  assert.equal(days['2026-12-10'].source, 'manual');
  assert.equal(days['2026-12-17'].source, 'recurring');
  assert.equal(days['2026-12-04'], undefined);

  const ton = await member('Ton Leon');
  await ton.put('/api/calendar/days', { dates: ['2026-12-03', '2026-12-04', '2026-12-10'], status: 'available' });
  // normale Nutzer sehen keine fremden Einträge und keine Admin-Übersicht
  assert.equal((await ton.get('/api/admin/calendar?from=2026-12-01&to=2026-12-31')).status, 403);
  assert.equal((await ton.post('/api/admin/finder', {})).status, 403);
  const tonDays = (await (await ton.get('/api/calendar?from=2026-12-01&to=2026-12-31')).json()).days;
  assert.equal(tonDays['2026-12-17'], undefined, 'Wiederholungen von Max dürfen bei Leon nicht auftauchen');

  const admin = client();
  await admin.post('/api/admin/login', { password: 'regie-admin-2026' });
  const { users } = await (await admin.get('/api/admin/users')).json();
  const ids = users.filter((u) => ['Kamera Max', 'Ton Leon'].includes(u.name)).map((u) => u.id);
  const r = await (await admin.post('/api/admin/finder', { userIds: ids, from: '2026-12-01', to: '2026-12-31' })).json();
  assert.equal(r.ranked[0].date, '2026-12-10');
  assert.equal(r.ranked[0].category, 'ideal');
  assert.equal(r.days.find((d) => d.date === '2026-12-03').category, 'conflict');
});

test('Porträts werden in der Datenbank gespeichert und ausgeliefert', async () => {
  const admin = client();
  await admin.post('/api/admin/login', { password: 'regie-admin-2026' });
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqGeoBwAEhAGAhKmMIQAAAABJRU5ErkJggg==';
  assert.equal((await admin.put('/api/admin/roles/saxofonist/portrait', { dataUrl: `data:image/png;base64,${png}` })).status, 200);
  const img = await admin.get('/portraits/saxofonist');
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), Buffer.from(png, 'base64'));
  assert.equal((await admin.del('/api/admin/roles/saxofonist/portrait')).status, 200);
  assert.match((await admin.get('/portraits/saxofonist')).headers.get('content-type'), /svg/);
  assert.equal((await client().get('/portraits/saxofonist')).status, 401);
});
