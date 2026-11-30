/* Interaktiver Schauspielmodus – separate Textdarstellung mit exaktem Originalwortlaut. */
import { esc, icons } from './core.js';

export function renderStage(scene, roleId, { idPrefix = 'el' } = {}) {
  let lastPage = null;
  const out = [];
  scene.elements.forEach((e, i) => {
    if (e.page !== lastPage) {
      out.push(`<div class="el-page" data-pagemark>Originalseite ${e.page}</div>`);
      lastPage = e.page;
    }
    if (e.type === 'action') {
      out.push(`<p class="el el-action" id="${idPrefix}-${i}" data-i="${i}">${esc(e.text)}</p>`);
    } else if (e.type === 'dialogue') {
      const mine = e.speakers?.includes(roleId);
      out.push(`<div class="el el-dlg ${mine ? 'mine' : ''}" id="${idPrefix}-${i}" data-i="${i}" ${mine ? 'data-mine' : ''}>
        <div class="el-cue">${esc(e.cue)}</div>
        ${(e.paren || []).map((p) => `<div class="el-paren">${esc(p)}</div>`).join('')}
        <div class="el-dialogue"><span class="line" data-text="${esc(e.text)}">${esc(e.text)}</span></div>
      </div>`);
    } else if (e.type === 'end') {
      out.push(`<p class="el el-cue" id="${idPrefix}-${i}" data-i="${i}">${esc(e.text)}</p>`);
    }
  });
  return `<div class="stage-head"><span>${esc(scene.heading)}</span><small>Originalseiten ${scene.pages.join(', ')}</small></div>${out.join('')}`;
}

const hintOf = (t) => t.split(/(\s+)/).map((w) => (/\s/.test(w) || !w ? w : w[0] + '·'.repeat(Math.max(0, Math.min(w.length - 1, 6))))).join('');

export function createPractice(root, { scenes, roleId, roleName }) {
  const state = { scene: 0, mode: 'read', hint: false, cursor: 0, revealedAt: -1 };
  if (!scenes.length) {
    root.innerHTML = '<div class="empty-state">Für diese Rolle sind noch keine Szenen freigegeben. Die Produktion ordnet die Drehbuchseiten im Admin-Bereich zu.</div>';
    return { selectScene() {} };
  }

  root.innerHTML = `
    <div class="scene-chips" role="tablist" aria-label="Szenen">
      ${scenes.map((s, i) => `<button class="chip" data-scene="${i}" aria-pressed="${i === 0}">Szene ${s.number} <small>${esc(s.title)}</small></button>`).join('')}
    </div>
    <div class="practice-bar">
      <div class="seg" role="group" aria-label="Modus">
        <button data-mode="read" aria-pressed="true">Lesen</button>
        <button data-mode="learn" aria-pressed="false">Textlernen</button>
        <button data-mode="play" aria-pressed="false">Spielmodus</button>
      </div>
      <span class="learn-tools hide row">
        <button class="btn btn-sm" data-act="reveal-all">Alle aufdecken</button>
        <button class="btn btn-sm" data-act="hide-all">Alle verdecken</button>
        <label class="check"><input type="checkbox" data-act="hint"> Anfangsbuchstaben</label>
      </span>
      <span class="spacer" style="flex:1"></span>
      <button class="btn btn-sm" data-act="prev-scene">${icons.prev} Szene</button>
      <button class="btn btn-sm" data-act="next-scene">Szene ${icons.next}</button>
      <button class="btn btn-sm" data-act="fs">${icons.expand} Vollbild</button>
    </div>
    <p class="muted mode-help" style="font-size:13px;margin:-4px 0 18px"></p>
    <div class="pwrap">
      <article class="stage" aria-live="polite"></article>
      <div class="play-controls hide">
        <button class="btn btn-sm" data-act="restart">${icons.replay} Neu</button>
        <button class="btn btn-sm" data-act="back">${icons.prev} Zurück</button>
        <button class="btn btn-sm btn-primary" data-act="step">Weiter ${icons.next}</button>
        <span class="mono muted step-info" style="font-size:11px;min-width:70px;text-align:center"></span>
      </div>
      <div class="progress hide"><i style="width:0"></i></div>
    </div>`;

  const stage = root.querySelector('.stage');
  const help = root.querySelector('.mode-help');
  const HELP = {
    read: `Die vollständige Szene. Deine Dialoge (${roleName}) sind markiert.`,
    learn: 'Deine Dialoge sind verdeckt. Sprich sie laut und tippe dann auf eine Zeile, um sie aufzudecken.',
    play: 'Die Szene läuft Schritt für Schritt. Bei deinem Einsatz sprichst du selbst; „Weiter“ zeigt dann deinen Originaltext. Tastatur: Leertaste / → weiter, ← zurück.',
  };

  function els() { return [...stage.querySelectorAll('.el')]; }

  function draw() {
    const scene = scenes[state.scene];
    stage.innerHTML = renderStage(scene, roleId);
    root.querySelectorAll('[data-scene]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.scene) === state.scene)));
    root.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
    root.querySelector('.learn-tools').classList.toggle('hide', state.mode !== 'learn');
    root.querySelector('.play-controls').classList.toggle('hide', state.mode !== 'play');
    root.querySelector('.progress').classList.toggle('hide', state.mode !== 'play');
    help.textContent = HELP[state.mode];
    if (state.mode === 'learn') stage.querySelectorAll('[data-mine] .line').forEach((l) => hideLine(l));
    if (state.mode === 'play') { state.cursor = 0; state.revealedAt = -1; drawPlay(); }
  }

  function hideLine(l) {
    l.classList.add('hidden-line');
    l.classList.remove('revealed');
    if (state.hint) { l.classList.add('hint'); l.textContent = hintOf(l.dataset.text); }
    else { l.classList.remove('hint'); l.textContent = l.dataset.text; }
    l.setAttribute('role', 'button');
    l.setAttribute('tabindex', '0');
    l.setAttribute('aria-label', 'Verdeckter Text – zum Aufdecken tippen');
  }
  function showLine(l) {
    l.classList.remove('hidden-line', 'hint');
    l.textContent = l.dataset.text;
    l.classList.add('revealed');
    l.removeAttribute('aria-label');
  }

  function drawPlay() {
    const list = els();
    list.forEach((el, i) => {
      el.classList.toggle('future', i > state.cursor);
      el.classList.toggle('current', i === state.cursor);
      const line = el.querySelector('.line');
      if (line && el.hasAttribute('data-mine')) {
        if (i < state.cursor || (i === state.cursor && state.revealedAt === i)) showLine(line);
        else { hideLine(line); line.classList.remove('hidden-line'); line.innerHTML = '<span class="cue-prompt">Dein Einsatz</span>'; }
      }
    });
    stage.querySelectorAll('[data-pagemark]').forEach((m) => {
      const nextEl = m.nextElementSibling;
      m.classList.toggle('future', !!nextEl && nextEl.classList.contains('future'));
    });
    const cur = list[state.cursor];
    cur?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    root.querySelector('.progress i').style.width = `${((state.cursor + 1) / list.length) * 100}%`;
    root.querySelector('.step-info').textContent = `${state.cursor + 1} / ${list.length}`;
    const stepBtn = root.querySelector('[data-act=step]');
    const awaiting = cur?.hasAttribute('data-mine') && state.revealedAt !== state.cursor;
    stepBtn.innerHTML = awaiting ? `Text zeigen ${icons.eye}` : state.cursor >= list.length - 1 ? 'Szene beendet' : `Weiter ${icons.next}`;
  }

  function step(dir = 1) {
    const list = els();
    const cur = list[state.cursor];
    if (dir > 0) {
      if (cur?.hasAttribute('data-mine') && state.revealedAt !== state.cursor) { state.revealedAt = state.cursor; }
      else if (state.cursor < list.length - 1) { state.cursor++; state.revealedAt = -1; }
    } else if (state.cursor > 0) { state.cursor--; state.revealedAt = state.cursor; }
    drawPlay();
  }

  root.addEventListener('click', (e) => {
    const sc = e.target.closest('[data-scene]');
    if (sc) { state.scene = Number(sc.dataset.scene); draw(); return; }
    const md = e.target.closest('[data-mode]');
    if (md) { state.mode = md.dataset.mode; draw(); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'reveal-all') stage.querySelectorAll('[data-mine] .line').forEach(showLine);
    if (act === 'hide-all') stage.querySelectorAll('[data-mine] .line').forEach(hideLine);
    if (act === 'prev-scene' && state.scene > 0) { state.scene--; draw(); }
    if (act === 'next-scene' && state.scene < scenes.length - 1) { state.scene++; draw(); }
    if (act === 'step') step(1);
    if (act === 'back') step(-1);
    if (act === 'restart') { state.cursor = 0; state.revealedAt = -1; drawPlay(); }
    if (act === 'fs') {
      const w = root.querySelector('.pwrap');
      if (document.fullscreenElement) document.exitFullscreen();
      else w.requestFullscreen?.().catch(() => {});
    }
    const hidden = e.target.closest('.line.hidden-line');
    if (hidden && state.mode === 'learn') showLine(hidden);
    else if (state.mode === 'learn') {
      const shown = e.target.closest('[data-mine] .line.revealed');
      if (shown) hideLine(shown);
    }
  });
  root.querySelector('[data-act=hint]').addEventListener('change', (e) => {
    state.hint = e.target.checked;
    stage.querySelectorAll('[data-mine] .line.hidden-line').forEach(hideLine);
  });
  root.addEventListener('keydown', (e) => {
    if (e.target.matches('.line.hidden-line') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); showLine(e.target); }
  });
  const onKey = (e) => {
    if (state.mode !== 'play' || root.closest('[hidden]')) return;
    if (e.target.closest('input, textarea, select')) return;
    if (e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  };
  document.addEventListener('keydown', onKey);

  draw();
  return { selectScene(id) { const i = scenes.findIndex((s) => s.id === id); if (i >= 0) { state.scene = i; draw(); } } };
}
