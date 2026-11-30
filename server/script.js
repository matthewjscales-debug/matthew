import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { config } from './config.js';
import { db } from './db.js';

export const script = JSON.parse(fs.readFileSync(config.scriptJson, 'utf8'));
const detected = Object.fromEntries(script.roles.map((r) => [r.id, r]));
const pdfBytes = fs.readFileSync(config.scriptPdf);

export const sceneById = Object.fromEntries(script.scenes.map((s) => [s.id, s]));

/** Automatisch erkannte Seiten + Gründe für eine Rolle (leer bei neu angelegten Rollen). */
export function detectedFor(roleId) {
  return detected[roleId] || { id: roleId, detectedPages: [], reasons: {}, scenes: [], dialogueCount: 0, wordCount: 0 };
}

export function overridesFor(roleId) {
  return db.all('SELECT page, mode FROM role_page_overrides WHERE role_id = ?', roleId);
}

/** Effektive Seiten aus erkannten Seiten und Overrides berechnen (synchron). */
export function computePages(roleId, overrides) {
  const set = new Set(detectedFor(roleId).detectedPages);
  for (const o of overrides) {
    if (o.mode === 'add') set.add(o.page);
    else set.delete(o.page);
  }
  return [...set].filter((p) => p >= 1 && p <= script.pageCount).sort((a, b) => a - b);
}

/** Effektive Seiten einer Rolle: erkannt ∪ manuell hinzugefügt − manuell entfernt. Immer sortiert. */
export async function effectivePages(roleId) {
  return computePages(roleId, await overridesFor(roleId));
}

/** Effektive Seiten aller Rollen mit einer einzigen Abfrage. */
export async function effectivePagesAll(roleIds) {
  const rows = await db.all('SELECT role_id, page, mode FROM role_page_overrides');
  return Object.fromEntries(roleIds.map((id) => [id, computePages(id, rows.filter((r) => r.role_id === id))]));
}

export function scenesForPages(pages) {
  const set = new Set(pages);
  return script.scenes.filter((s) => s.pages.some((p) => set.has(p)));
}

export function sceneOfPage(page) {
  return script.scenes.filter((s) => s.pages.includes(page)).map((s) => s.id);
}

/** Speaker-IDs pro Szene (wer spricht oder ist laut Erkennung anwesend). */
export function castOfScene(scene) {
  const ids = new Set();
  for (const r of script.roles) if (r.scenes.includes(scene.id)) ids.add(r.id);
  return [...ids];
}

/**
 * Szenen-Elemente für eine Rolle – nur Elemente, die auf freigegebenen Seiten stehen.
 * Wortlaut bleibt exakt wie im Drehbuch.
 */
export async function practiceScenes(roleId, knownPages) {
  const pages = new Set(knownPages || (await effectivePages(roleId)));
  return scenesForPages([...pages]).map((s) => ({
    id: s.id,
    number: s.number,
    heading: s.heading,
    title: s.title,
    location: s.location,
    pages: s.pages.filter((p) => pages.has(p)),
    elements: s.elements
      .filter((e) => (e.pages || [e.page]).some((p) => pages.has(p)))
      .map((e) => ({ type: e.type, page: e.page, cue: e.cue, speakers: e.speakers, paren: e.paren, text: e.text })),
  }));
}

/* ---------- Original-PDF-Auszüge ---------- */
const pdfCache = new Map(); // key -> Buffer

export async function buildPdfForPages(pages) {
  const key = pages.join(',');
  if (pdfCache.has(key)) return pdfCache.get(key);
  const src = await PDFDocument.load(pdfBytes);
  const out = await PDFDocument.create();
  // Seiten werden unverändert aus dem Original kopiert (Inhaltsströme, Schriften, Maße).
  const copied = await out.copyPages(src, pages.map((p) => p - 1));
  copied.forEach((p) => out.addPage(p));
  out.setTitle('Michael Garcia – Drehbuchauszug');
  out.setProducer('Michael Garcia Portal');
  const buf = Buffer.from(await out.save());
  if (pdfCache.size > 50) pdfCache.clear();
  pdfCache.set(key, buf);
  return buf;
}

export const fullPdf = () => pdfBytes;
