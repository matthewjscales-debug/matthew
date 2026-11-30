/* Audio-Übungsmodus: Text-to-Speech liest die anderen Figuren, Pausen für die eigenen Dialoge. */
import { esc, icons } from './core.js';
import { renderStage } from './practice.js';

const synth = window.speechSynthesis;

function voicesReady() {
  return new Promise((resolve) => {
    if (!synth) return resolve([]);
    const v = synth.getVoices();
    if (v.length) return resolve(v);
    synth.addEventListener('voiceschanged', () => resolve(synth.getVoices()), { once: true });
    setTimeout(() => resolve(synth.getVoices()), 1500);
  });
}

// Lange Texte in Sätze teilen (Chrome bricht sehr lange Äußerungen sonst ab).
const chunks = (t) => (t.match(/[^.!?…]+[.!?…]*\s*/g) || [t]).reduce((acc, s) => {
  if (acc.length && (acc[acc.length - 1] + s).length < 180) acc[acc.length - 1] += s; else acc.push(s);
  return acc;
}, []).map((s) => s.trim()).filter(Boolean);

// Regieanweisungen in Klammern werden nicht mitgesprochen.
const speakable = (t) => t.replace(/\([^)]*\)/g, ' ').replace(/->\s*\S+/g, ' ').replace(/\s+/g, ' ').trim();

export async function createAudio(root, { scenes, roleId, names }) {
  if (!scenes.length) {
    root.innerHTML = '<div class="empty-state">Für diese Rolle sind noch keine Szenen freigegeben.</div>';
    return;
  }
  if (!synth) {
    root.innerHTML = '<div class="empty-state">Dein Browser unterstützt keine Sprachausgabe. Bitte nutze einen aktuellen Chrome, Edge oder Safari.</div>';
    return;
  }
  const all = await voicesReady();
  const german = all.filter((v) => /^de(-|_|$)/i.test(v.lang));
  const voices = german.length ? german : all;
  const speakersOf = (scene) => [...new Set(scene.elements.filter((e) => e.type === 'dialogue').flatMap((e) => e.speakers))].filter((s) => s !== roleId);
  const everyone = [...new Set(scenes.flatMap(speakersOf))];
  const assign = {};
  const PITCH = [1, 0.82, 1.18, 0.92, 1.1, 0.75, 1.25];
  everyone.forEach((s, i) => { assign[s] = { voice: voices.length ? i % voices.length : -1, pitch: PITCH[i % PITCH.length] }; });
  const narratorVoice = { voice: voices.length ? (everyone.length % voices.length) : -1, pitch: 1 };

  const st = { scene: 0, idx: 0, playing: false, token: 0, rate: 1, pauseMode: 'auto', pauseFactor: 1, directions: false, showOwn: false, waitResolve: null };

  root.innerHTML = `
    <div class="audio-grid">
      <aside class="stack">
        <div class="side-block">
          <span class="eyebrow">Szene</span>
          <select class="select" data-k="scene" style="margin-top:10px">
            ${scenes.map((s, i) => `<option value="${i}">Szene ${s.number} – ${esc(s.title)}</option>`).join('')}
          </select>
          <div class="transport" style="margin-top:18px">
            <button class="btn btn-primary big-play" data-a="play" aria-label="Abspielen">${icons.play}</button>
            <button class="btn btn-icon" data-a="stop" aria-label="Stopp">${icons.stop}</button>
            <button class="btn btn-icon" data-a="restart" aria-label="Szene erneut abspielen">${icons.replay}</button>
            <button class="btn btn-icon" data-a="prev" aria-label="Vorherige Zeile">${icons.prev}</button>
            <button class="btn btn-icon" data-a="next" aria-label="Nächste Zeile">${icons.next}</button>
          </div>
          <p class="countdown" aria-live="polite" style="margin-top:14px"></p>
        </div>
        <div class="side-block stack">
          <label class="field"><span>Geschwindigkeit <b class="rate-v mono">1.0×</b></span><input class="range" type="range" min="0.6" max="1.6" step="0.1" value="1" data-k="rate"></label>
          <label class="field"><span>Pause für deinen Text</span>
            <select class="select" data-k="pauseMode">
              <option value="auto">Automatisch (nach Textlänge)</option>
              <option value="manual">Warten, bis ich „Weiter“ drücke</option>
            </select></label>
          <label class="field pause-f"><span>Pausenlänge <b class="pf-v mono">1.0×</b></span><input class="range" type="range" min="0.6" max="2.5" step="0.1" value="1" data-k="pauseFactor"></label>
          <label class="check"><input type="checkbox" data-k="directions"> Regieanweisungen vorlesen</label>
          <label class="check"><input type="checkbox" data-k="showOwn"> Eigenen Text anzeigen</label>
          <button class="btn btn-sm hide" data-a="continue">Weiter (Leertaste)</button>
        </div>
        <div class="side-block">
          <span class="eyebrow">Stimmen</span>
          ${voices.length ? '' : '<p class="muted" style="font-size:13px">Keine Systemstimmen gefunden.</p>'}
          <div class="voices">
            ${everyone.map((s) => `<div class="voice-row"><b>${esc(names[s] || s)}</b>
              <select class="select" data-voice="${esc(s)}" style="height:36px;font-size:12px">${voices.map((v, i) => `<option value="${i}" ${assign[s].voice === i ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>`).join('')}
          </div>
          <p class="muted" style="font-size:12px;margin:12px 0 0">Mit einer Stimme unterscheiden sich die Figuren über die Tonhöhe. Natürlichere Stimmen gibt es z. B. in Chrome/Edge („Google Deutsch“, „Microsoft … Online (Natural)“).</p>
        </div>
      </aside>
      <article class="stage audio-stage"></article>
    </div>`;

  const stage = root.querySelector('.audio-stage');
  const countdown = root.querySelector('.countdown');
  const contBtn = root.querySelector('[data-a=continue]');
  const playBtn = root.querySelector('[data-a=play]');

  const scene = () => scenes[st.scene];
  const elementsOf = () => scene().elements;

  function draw() {
    stage.innerHTML = renderStage(scene(), roleId, { idPrefix: 'au' });
    applyOwnVisibility();
    stage.querySelectorAll('.el').forEach((el) => { el.style.cursor = 'pointer'; el.title = 'Ab hier abspielen'; });
  }
  function applyOwnVisibility() {
    stage.querySelectorAll('[data-mine] .line').forEach((l) => {
      l.classList.toggle('hidden-line', !st.showOwn);
      l.textContent = l.dataset.text;
    });
  }
  function mark(i, cls) {
    stage.querySelectorAll('.speaking, .waiting').forEach((x) => x.classList.remove('speaking', 'waiting'));
    const el = stage.querySelector(`#au-${i}`);
    if (el && cls) { el.classList.add(cls); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }

  function speak(text, who, token) {
    return new Promise((resolve) => {
      const parts = chunks(speakable(text));
      const cfg = who === 'narrator' ? narratorVoice : assign[who] || narratorVoice;
      let n = 0;
      const nextPart = () => {
        if (token !== st.token) return resolve(false);
        if (n >= parts.length) return resolve(true);
        const u = new SpeechSynthesisUtterance(parts[n++]);
        if (cfg.voice >= 0 && voices[cfg.voice]) { u.voice = voices[cfg.voice]; u.lang = voices[cfg.voice].lang; } else u.lang = 'de-DE';
        u.rate = st.rate;
        u.pitch = cfg.pitch;
        u.onend = nextPart;
        u.onerror = () => resolve(false);
        synth.speak(u);
      };
      if (!parts.length) return resolve(true);
      nextPart();
    });
  }

  function wait(ms, token, ownTurn = false) {
    return new Promise((resolve) => {
      const end = Date.now() + ms;
      const tick = () => {
        if (token !== st.token) return resolve(false);
        const left = end - Date.now();
        if (left <= 0) { if (ownTurn) countdown.textContent = ''; return resolve(true); }
        if (ownTurn) countdown.textContent = `Dein Text … ${Math.ceil(left / 1000)} s`;
        setTimeout(tick, ownTurn ? 100 : Math.min(left, 100));
      };
      tick();
    });
  }
  function waitManual(token) {
    contBtn.classList.remove('hide');
    countdown.textContent = 'Dein Text – danach „Weiter“ oder Leertaste';
    return new Promise((resolve) => {
      st.waitResolve = () => { st.waitResolve = null; contBtn.classList.add('hide'); countdown.textContent = ''; resolve(token === st.token); };
    });
  }

  async function run() {
    const token = ++st.token;
    st.playing = true;
    playBtn.innerHTML = icons.pause;
    playBtn.setAttribute('aria-label', 'Pause');
    const list = elementsOf();
    while (st.idx < list.length && token === st.token) {
      const e = list[st.idx];
      if (e.type === 'dialogue') {
        const mine = e.speakers.includes(roleId);
        if (mine) {
          mark(st.idx, 'waiting');
          const words = speakable(e.text).split(/\s+/).filter(Boolean).length;
          const ok = st.pauseMode === 'manual'
            ? await waitManual(token)
            : await wait(Math.max(1500, (words / 2.3) * 1000 * st.pauseFactor / st.rate + 600), token, true);
          if (!ok) return;
        } else {
          mark(st.idx, 'speaking');
          const who = e.speakers[0];
          if (!(await speak(e.text, who, token))) return;
          await wait(250, token);
        }
      } else if (e.type === 'action' && st.directions) {
        mark(st.idx, 'speaking');
        if (!(await speak(e.text, 'narrator', token))) return;
      }
      if (token !== st.token) return;
      st.idx++;
    }
    if (token === st.token) stop(false);
  }

  function stop(reset = true) {
    st.token++;
    synth.cancel();
    st.playing = false;
    st.waitResolve?.();
    contBtn.classList.add('hide');
    countdown.textContent = '';
    playBtn.innerHTML = icons.play;
    playBtn.setAttribute('aria-label', 'Abspielen');
    if (reset) { st.idx = 0; mark(-1); }
  }

  function pause() {
    st.token++;
    synth.cancel();
    st.playing = false;
    st.waitResolve?.();
    playBtn.innerHTML = icons.play;
    playBtn.setAttribute('aria-label', 'Fortsetzen');
    countdown.textContent = 'Pausiert';
  }

  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'play') st.playing ? pause() : run();
    if (a === 'stop') stop();
    if (a === 'restart') { stop(); run(); }
    if (a === 'next' || a === 'prev') {
      const was = st.playing; pause();
      st.idx = Math.max(0, Math.min(elementsOf().length - 1, st.idx + (a === 'next' ? 1 : -1)));
      mark(st.idx, 'waiting');
      if (was) run();
    }
    if (a === 'continue') st.waitResolve?.();
    const el = e.target.closest('.audio-stage .el');
    if (el && !a) { const was = st.playing; pause(); st.idx = Number(el.dataset.i); mark(st.idx, 'waiting'); if (was) run(); }
  });
  root.addEventListener('change', (e) => {
    const k = e.target.dataset.k;
    if (k === 'scene') { stop(); st.scene = Number(e.target.value); draw(); }
    if (k === 'pauseMode') { st.pauseMode = e.target.value; root.querySelector('.pause-f').classList.toggle('hide', st.pauseMode !== 'auto'); }
    if (k === 'directions') st.directions = e.target.checked;
    if (k === 'showOwn') { st.showOwn = e.target.checked; applyOwnVisibility(); }
    const v = e.target.dataset.voice;
    if (v) assign[v].voice = Number(e.target.value);
  });
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (k === 'rate') { st.rate = Number(e.target.value); root.querySelector('.rate-v').textContent = `${st.rate.toFixed(1)}×`; }
    if (k === 'pauseFactor') { st.pauseFactor = Number(e.target.value); root.querySelector('.pf-v').textContent = `${st.pauseFactor.toFixed(1)}×`; }
  });
  document.addEventListener('keydown', (e) => {
    if (root.closest('[hidden]') || e.target.closest('input, textarea, select')) return;
    if (e.key === ' ' && st.waitResolve) { e.preventDefault(); st.waitResolve(); }
  });
  window.addEventListener('pagehide', () => synth.cancel());

  draw();
  return {
    stop: () => stop(false),
    selectScene(id) { const i = scenes.findIndex((s) => s.id === id); if (i >= 0) { stop(); st.scene = i; root.querySelector('[data-k=scene]').value = i; draw(); } },
  };
}
