/* Originalgetreue Drehbuchansicht: rendert die unveränderten PDF-Seiten mit pdf.js. */
import * as pdfjsLib from '/vendor/pdfjs/pdf.min.mjs';
import { icons, esc } from './core.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';

export function loadPdf(url) {
  return pdfjsLib.getDocument({
    url,
    isEvalSupported: false,
    standardFontDataUrl: '/vendor/pdfjs/standard_fonts/',
  }).promise;
}

/**
 * @param {HTMLElement} root
 * @param {{url:string, pages:{page:number, label:string}[], downloadUrl?:string, total:number}} opts
 */
export async function createViewer(root, { url, pages, downloadUrl, total }) {
  root.innerHTML = `
    <div class="viewer-wrap">
      <div class="viewer-bar">
        <button class="btn btn-sm btn-icon" data-z="-" aria-label="Verkleinern">${icons.minus}</button>
        <span class="zoom" aria-live="polite">100%</span>
        <button class="btn btn-sm btn-icon" data-z="+" aria-label="Vergrößern">${icons.plus}</button>
        <button class="btn btn-sm" data-z="fit">Breite</button>
        <button class="btn btn-sm" data-z="page">Ganze Seite</button>
        <label class="sr-only" for="jump">Zu Seite springen</label>
        <select class="select" id="jump" style="height:34px;width:auto;min-width:150px;font-size:13px">
          ${pages.map((p, i) => `<option value="${i}">Originalseite ${p.page} von ${total}</option>`).join('')}
        </select>
        <span class="spacer"></span>
        ${downloadUrl ? `<a class="btn btn-sm" href="${esc(downloadUrl)}">${icons.download} PDF</a>` : ''}
        <button class="btn btn-sm btn-icon" data-fs aria-label="Vollbild">${icons.expand}</button>
      </div>
      <div class="pages"></div>
    </div>`;
  const wrap = root.querySelector('.viewer-wrap');
  const host = root.querySelector('.pages');
  const zoomLabel = root.querySelector('.zoom');

  const doc = await loadPdf(url);
  const first = await doc.getPage(1);
  const base = first.getViewport({ scale: 1 });
  let mode = 'fit';
  let zoom = 1;

  const sheets = pages.map((p, i) => {
    const el = document.createElement('figure');
    el.className = 'sheet';
    el.style.margin = '0';
    el.dataset.index = i;
    el.innerHTML = `<figcaption class="sheet-meta"><b>Originalseite ${p.page}</b><span>von ${total}</span>${p.label ? `<span>· ${esc(p.label)}</span>` : ''}</figcaption>
      <div class="sheet-paper loading"><canvas aria-label="Drehbuch, Originalseite ${p.page}"></canvas></div>`;
    host.append(el);
    return { el, paper: el.querySelector('.sheet-paper'), canvas: el.querySelector('canvas'), rendered: 0, task: null };
  });

  const fitScale = () => {
    const w = Math.min(host.clientWidth - 8, 920);
    if (mode === 'page') {
      const h = (document.fullscreenElement ? window.innerHeight : window.innerHeight - 160) - 60;
      return Math.min(w / base.width, h / base.height);
    }
    return w / base.width;
  };
  const scale = () => (mode === 'free' ? zoom : fitScale() * zoom);

  function layout() {
    const s = scale();
    zoomLabel.textContent = `${Math.round((s / (96 / 72)) * 100)}%`;
    for (const sh of sheets) {
      sh.paper.style.width = `${Math.floor(base.width * s)}px`;
      sh.paper.style.height = `${Math.floor(base.height * s)}px`;
      sh.canvas.style.width = '100%';
      sh.canvas.style.height = '100%';
      if (sh.rendered && Math.abs(sh.rendered - s) > 0.001) sh.dirty = true;
    }
    sheets.forEach((sh) => { if (sh.visible) render(sh); });
  }

  async function render(sh) {
    const s = scale();
    if (sh.rendered === s && !sh.dirty) return;
    const i = Number(sh.el.dataset.index);
    const page = await doc.getPage(i + 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const vp = page.getViewport({ scale: s * dpr });
    const off = document.createElement('canvas');
    off.width = Math.floor(vp.width);
    off.height = Math.floor(vp.height);
    sh.task?.cancel?.();
    sh.task = page.render({ canvasContext: off.getContext('2d'), viewport: vp });
    try { await sh.task.promise; } catch { return; }
    sh.canvas.width = off.width;
    sh.canvas.height = off.height;
    sh.canvas.getContext('2d').drawImage(off, 0, 0);
    sh.rendered = s;
    sh.dirty = false;
    sh.paper.classList.remove('loading');
  }

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const sh = sheets[Number(e.target.dataset.index)];
      sh.visible = e.isIntersecting;
      if (e.isIntersecting) render(sh);
    }
  }, { rootMargin: '600px 0px' });
  sheets.forEach((sh) => io.observe(sh.el));

  const setZoom = (z) => {
    if (z === 'fit' || z === 'page') { mode = z; zoom = 1; }
    else {
      if (mode !== 'free') { zoom = scale(); mode = 'free'; }
      zoom = Math.max(0.4, Math.min(5, z === '+' ? zoom * 1.2 : z === '-' ? zoom / 1.2 : z));
    }
    layout();
  };

  root.querySelector('.viewer-bar').addEventListener('click', (e) => {
    const z = e.target.closest('[data-z]')?.dataset.z;
    if (z) setZoom(z);
    if (e.target.closest('[data-fs]')) {
      if (document.fullscreenElement) document.exitFullscreen();
      else wrap.requestFullscreen?.().catch(() => wrap.classList.toggle('fs'));
    }
  });
  root.querySelector('#jump').addEventListener('change', (e) => goTo(Number(e.target.value)));
  host.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(e.deltaY < 0 ? '+' : '-');
  }, { passive: false });
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 150); });
  document.addEventListener('fullscreenchange', () => setTimeout(layout, 60));

  function goTo(index) {
    const sh = sheets[index];
    if (!sh) return;
    const scroller = wrap.matches(':fullscreen') || wrap.classList.contains('fs') ? wrap : window;
    const top = sh.el.getBoundingClientRect().top + (scroller === window ? window.scrollY : wrap.scrollTop) - 140;
    scroller.scrollTo({ top, behavior: 'smooth' });
  }

  layout();
  return {
    goToPage(original) { const i = pages.findIndex((p) => p.page === original); if (i >= 0) { root.querySelector('#jump').value = i; goTo(i); } },
    relayout: layout,
  };
}
