#!/usr/bin/env node
/**
 * Drehbuchanalyse – liest das Original-PDF (private/drehbuch.pdf) und erzeugt
 * server/data/script.json mit Szenen, Elementen (Handlung, Dialog), Drehorten
 * und der automatisch erkannten Präsenz jeder Rolle pro Seite.
 *
 * Aufruf:  npm run analyze
 *
 * Das PDF selbst wird dabei NICHT verändert. Die Darstellung im Portal nutzt
 * immer die Originalseiten; script.json dient nur der Zuordnung und dem
 * interaktiven Schauspielmodus (exakter Originalwortlaut).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ROLE_DEFINITIONS, MANUAL_PRESENCE, LOCATIONS } from './script-config.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pdfPath = process.argv[2] || path.join(root, 'private', 'drehbuch.pdf');
const outPath = path.join(root, 'server', 'data', 'script.json');

const CHAR_W = 7.2; // Courier 12pt
const COL = { action: 85, dialogue: 172, cue: 244 };

async function readLines() {
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({
    data,
    standardFontDataUrl: path.join(root, 'node_modules', 'pdfjs-dist', 'standard_fonts') + '/',
    verbosity: 0,
  }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const tc = await page.getTextContent();
    const rows = new Map();
    for (const it of tc.items) {
      if (!it.str) continue;
      const x = it.transform[4];
      const y = Math.round(it.transform[5]);
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x, str: it.str, font: it.fontName });
    }
    const lines = [];
    for (const [y, items] of [...rows.entries()].sort((a, b) => b[0] - a[0])) {
      items.sort((a, b) => a.x - b.x);
      // Monospace-Rekonstruktion: Position -> Spalte
      let text = '';
      const startX = items[0].x;
      for (const it of items) {
        const col = Math.round((it.x - startX) / CHAR_W);
        if (text.length < col) text += ' '.repeat(col - text.length);
        text += it.str;
      }
      text = text.replace(/\s+$/, '');
      if (!text.trim()) continue;
      if (/^Michael Garcia\s+Seite \d+ von \d+$/.test(text.replace(/\s+/g, ' ').trim())) continue; // Fußzeile
      lines.push({ y, x: startX, text, bold: items.some((i) => i.font !== items[0].font) ? false : null });
    }
    pages.push({ n, lines });
  }
  return { pageCount: doc.numPages, pages };
}

function classify(line) {
  const t = line.text.trim();
  if (/^SZENE\s+\d+/i.test(t) && line.x < COL.action + 5) return 'heading';
  if (t === 'ENDE' && line.x >= COL.cue - 20) return 'end';
  if (line.x >= COL.cue - 20 && /^[A-ZÄÖÜ .&']+$/.test(t)) return 'cue';
  if (line.x > COL.dialogue + 10 && /^\(.*\)$/.test(t)) return 'paren';
  if (line.x >= COL.dialogue - 5 && line.x < COL.cue - 20) return 'dialogue';
  if (line.x >= COL.cue - 20 && t === 'ENDE') return 'end';
  return 'action';
}

function cueToRoles(cue) {
  const ids = [];
  for (const part of cue.split('&').map((s) => s.trim())) {
    const def = ROLE_DEFINITIONS.find((r) => r.cues.includes(part.replace(/\s+/g, ' ')));
    if (def) ids.push(def.id);
    else throw new Error(`Unbekannter Sprecher im Drehbuch: "${part}" – bitte in tools/script-config.js ergänzen.`);
  }
  return ids;
}

function buildElements(pages) {
  const elements = [];
  let cur = null;
  const push = () => { if (cur) { cur.text = cur.text.trim(); elements.push(cur); } cur = null; };
  for (const page of pages) {
    if (page.n === 1) continue; // Titelseite
    let prevY = null;
    for (const line of page.lines) {
      const type = classify(line);
      const gap = prevY === null ? 999 : prevY - line.y;
      prevY = line.y;
      const t = line.text.trim();
      if (type === 'heading') { push(); elements.push({ type: 'heading', page: page.n, text: t }); continue; }
      if (type === 'end') { push(); elements.push({ type: 'end', page: page.n, text: t }); continue; }
      if (type === 'cue') {
        push();
        cur = { type: 'dialogue', page: page.n, pages: [page.n], cue: t.replace(/\s+/g, ' '), speakers: cueToRoles(t.replace(/\s+/g, ' ')), paren: [], text: '' };
        continue;
      }
      if (type === 'paren' && cur && cur.type === 'dialogue' && !cur.text) { cur.paren.push(t); continue; }
      if (type === 'dialogue' || (type === 'paren' && cur && cur.type === 'dialogue')) {
        if (cur && cur.type === 'dialogue') {
          if (!cur.pages.includes(page.n)) cur.pages.push(page.n);
          cur.text += (cur.text ? ' ' : '') + t;
          continue;
        }
      }
      // Handlung / Regieanweisung: Absatz endet bei größerem Zeilenabstand oder Seitenwechsel
      if (cur && cur.type === 'action' && gap <= 20 && cur.pages[cur.pages.length - 1] === page.n) {
        cur.text += ' ' + t;
        continue;
      }
      push();
      cur = { type: 'action', page: page.n, pages: [page.n], text: t };
    }
    // Absätze nicht über Seitengrenzen verbinden (Originalseiten bleiben Referenz)
    if (cur && cur.type === 'action') push();
  }
  push();
  return elements;
}

function mentionRegex(def) {
  return new RegExp(def.mentions.map((m) => `(?<![\\p{L}])${m}(?![\\p{L}])`).join('|'), 'u');
}

function analyze({ pageCount, pages }) {
  const elements = buildElements(pages);
  const scenes = [];
  let scene = null;
  for (const el of elements) {
    if (el.type === 'heading') {
      const m = el.text.match(/^SZENE\s+(\d+):\s*\(?(.+?)\)?$/i);
      const number = Number(m[1]);
      const loc = LOCATIONS[number];
      scene = { id: `s${number}`, number, heading: el.text, title: loc.title, location: loc.location, setting: loc.setting, startPage: el.page, endPage: el.page, elements: [] };
      scenes.push(scene);
      continue;
    }
    if (!scene) continue;
    scene.elements.push(el);
    const last = (el.pages || [el.page]).at(-1);
    if (last > scene.endPage) scene.endPage = last;
  }
  // Leere Szenen (z. B. Szene 0) enden an der nächsten Szenenüberschrift
  scenes.forEach((s, i) => {
    const next = scenes[i + 1];
    if (next && next.startPage - 1 > s.endPage && s.elements.length === 0) s.endPage = next.startPage - 1;
    if (next && next.startPage > s.endPage + 1) s.endPage = next.startPage - 1;
    s.pages = [];
    for (let p = s.startPage; p <= s.endPage; p++) s.pages.push(p);
  });

  // Präsenz pro Rolle und Seite
  const presence = {};
  for (const def of ROLE_DEFINITIONS) presence[def.id] = {};
  const add = (role, page, reason) => {
    const pp = (presence[role][page] ||= []);
    if (!pp.includes(reason)) pp.push(reason);
  };
  for (const s of scenes) {
    for (const el of s.elements) {
      if (el.type === 'dialogue') {
        for (const r of el.speakers) for (const p of el.pages) add(r, p, 'spricht');
      }
      if (el.type === 'action') {
        for (const def of ROLE_DEFINITIONS) {
          if (mentionRegex(def).test(el.text)) add(def.id, el.page, 'in Regieanweisung');
        }
      }
    }
  }
  // Lücken innerhalb einer Szene schließen (Figur ist durchgehend im Bild)
  for (const def of ROLE_DEFINITIONS) {
    for (const s of scenes) {
      const hits = s.pages.filter((p) => presence[def.id][p]);
      if (hits.length < 2) continue;
      for (let p = hits[0]; p <= hits.at(-1); p++) if (!presence[def.id][p]) add(def.id, p, 'durchgehend in der Szene');
    }
  }
  for (const m of MANUAL_PRESENCE) add(m.role, m.page, m.reason);

  const roles = ROLE_DEFINITIONS.map((def) => {
    const pagesFor = Object.keys(presence[def.id]).map(Number).sort((a, b) => a - b);
    const sceneIds = scenes.filter((s) => s.pages.some((p) => pagesFor.includes(p))).map((s) => s.id);
    const lines = scenes.flatMap((s) => s.elements.filter((e) => e.type === 'dialogue' && e.speakers.includes(def.id)));
    return {
      id: def.id,
      detectedPages: pagesFor,
      reasons: presence[def.id],
      scenes: sceneIds,
      dialogueCount: lines.length,
      wordCount: lines.reduce((n, l) => n + l.text.split(/\s+/).filter(Boolean).length, 0),
    };
  });

  // Seiten ohne erkannte Figur (Kontrolle im Admin-Bereich)
  const covered = new Set(roles.flatMap((r) => r.detectedPages));
  const uncoveredPages = [];
  for (let p = 2; p <= pageCount; p++) if (!covered.has(p)) uncoveredPages.push(p);

  return {
    title: 'Michael Garcia',
    authors: ['Joshua A. Lommatzsch', 'Mats L. Laude'],
    pageCount,
    generatedAt: new Date().toISOString(),
    scenes,
    roles,
    uncoveredPages,
  };
}

const result = analyze(await readLines());
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(result, null, 1));
console.log(`Drehbuch analysiert: ${result.pageCount} Seiten, ${result.scenes.length} Szenen.`);
for (const r of result.roles) console.log(`  ${r.id.padEnd(12)} Seiten: ${r.detectedPages.join(', ')}  | Szenen: ${r.scenes.join(', ')} | Dialoge: ${r.dialogueCount}`);
console.log(`  Seiten ohne Figur: ${result.uncoveredPages.join(', ') || '–'}`);
