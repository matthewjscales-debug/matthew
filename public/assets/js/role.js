import { $, $$, api, chrome, esc, icons, toast } from './core.js';

const roleId = decodeURIComponent(location.pathname.split('/').pop());
const base = `/role/${encodeURIComponent(roleId)}`;

await chrome('characters');
const app = $('#app');

let ov;
try {
  ov = await api(`${base}/overview`);
} catch (err) {
  location.replace(`/rolle/${encodeURIComponent(roleId)}`);
  throw err;
}
const R = ov.role;
document.title = `${R.name} – Rollenbereich – Michael Garcia`;

const VIEWS = [
  ['uebersicht', 'Übersicht'],
  ['drehbuch', 'Mein Drehbuch'],
  ['proben', 'Schauspielmodus'],
  ['audio', 'Audio-Übung'],
  ['vorbereitung', 'Vorbereitung'],
  ['drehorte', 'Drehorte'],
  ['notizen', 'Notizen'],
];

app.innerHTML = `
  <aside class="role-side">
    <div class="role-side-head">
      <img src="${esc(R.portrait)}" alt="">
      <div><span class="eyebrow label-red">Rollenbereich</span><h2>${esc(R.name)}</h2></div>
    </div>
    <nav class="role-nav" aria-label="Rollenbereich">
      ${VIEWS.map(([k, l], i) => `<a href="#${k}" data-view="${k}"><small>${String(i + 1).padStart(2, '0')}</small>${l}</a>`).join('')}
    </nav>
    <div class="role-side-foot">
      ${ov.viaAdmin ? '<span class="badge warn">Admin-Vorschau</span>' : ''}
      <button class="btn btn-sm" data-lock>${icons.lock} Rollenbereich verlassen</button>
    </div>
  </aside>
  <div class="role-main">
    ${VIEWS.map(([k]) => `<section class="role-view" id="v-${k}" hidden></section>`).join('')}
  </div>`;

$('[data-lock]').addEventListener('click', async () => {
  await api('/roles/lock', { method: 'POST' }).catch(() => {});
  location.href = '/figuren';
});

const sceneLabel = (id) => {
  const s = ov.scenes.find((x) => x.id === id);
  return s ? `Szene ${s.number} – ${s.title}` : '';
};
const pageLabel = (p) => (ov.pages.find((x) => x.page === p)?.scenes || []).map(sceneLabel).join(' / ');
const myPages = new Set(ov.pages.map((p) => p.page));
const refHtml = (ref) => [].concat(ref).map((p) => myPages.has(p)
  ? `<button class="page-ref" data-goto="${p}" title="Originalseite öffnen">S. ${p}</button>`
  : `<span class="page-ref" title="Diese Seite gehört nicht zu deinem Rollenauszug">S. ${p}</span>`).join('');

/* ---------- Views ---------- */
const loaded = {};
let viewer, practice, audio, scenesCache, namesCache;

async function scenesData() {
  if (!scenesCache) scenesCache = (await api(`${base}/scenes`)).scenes;
  return scenesCache;
}
async function names() {
  if (!namesCache) namesCache = (await api(`${base}/locations`)).names;
  return namesCache;
}

const render = {
  async uebersicht(el) {
    const s = ov.stats;
    el.innerHTML = `
      <div class="dash-hero">
        <div class="dash-portrait"><img src="${esc(R.portrait)}" alt="Porträt ${esc(R.name)}"></div>
        <div>
          <span class="eyebrow label-red">${esc(R.tagline || 'Rolle')}</span>
          <h1 class="dash-name">${esc(R.name)}</h1>
          ${R.quote ? `<p class="quote">„${esc(R.quote)}“ <span class="page-ref">${esc(R.quoteRef)}</span></p>` : ''}
          <p class="muted" style="max-width:56ch;margin-top:14px">${esc(R.description)}</p>
          ${R.aliases?.length > 1 ? `<p class="eyebrow" style="margin-top:18px">Im Drehbuch: ${R.aliases.map(esc).join(' · ')}</p>` : ''}
        </div>
      </div>
      <div class="stat-row">
        <div class="stat"><b>${s.scenes}</b><span>Szenen</span></div>
        <div class="stat"><b>${s.pages}</b><span>Drehbuchseiten</span></div>
        <div class="stat"><b>${s.lines}</b><span>Dialogeinsätze</span></div>
        <div class="stat"><b>${s.words}</b><span>Wörter Text</span></div>
      </div>

      <div class="view-head" style="margin-top:56px"><div><span class="eyebrow">Deine Szenen</span><h2 class="h-sub" style="margin-top:8px">In diesen Szenen spielst du.</h2></div></div>
      <div class="scene-list">
        ${ov.scenes.length ? '' : '<p class="muted" style="padding:18px 6px">Noch keine Szenen freigegeben.</p>'}
        ${ov.scenes.map((sc) => `
          <div class="scene-row">
            <span class="n">SZ ${String(sc.number).padStart(2, '0')}</span>
            <span class="t">${esc(sc.title)}</span>
            <span class="m">${esc(sc.location.name)} · ${esc(sc.setting)}</span>
            <span class="m">S. ${sc.pages.join(', ')}</span>
            <span class="m">${sc.lines ? `${sc.lines} Einsätze` : 'ohne Text'}</span>
          </div>`).join('')}
      </div>

      <div class="view-head" style="margin-top:56px"><div><span class="eyebrow">Vorbereitung</span><h2 class="h-sub" style="margin-top:8px">Was dir hier zur Verfügung steht.</h2></div></div>
      <div class="tiles">
        ${[
          ['drehbuch', 'Mein Drehbuch', `Deine ${s.pages} Originalseiten, unverändert aus dem Drehbuch, mit Zoom.`],
          ['proben', 'Schauspielmodus', 'Lesen, Textlernen mit verdeckten Zeilen, Spielmodus Schritt für Schritt.'],
          ['audio', 'Audio-Übung', 'Die anderen Figuren werden vorgelesen, du sprichst deine Einsätze.'],
          ['vorbereitung', 'Vorbereitung', 'Charakterzüge, Ziele, Beziehungen, getrennt nach Drehbuch und Interpretation.'],
          ['drehorte', 'Drehorte', 'Deine Szenen nach Drehort sortiert.'],
          ['notizen', 'Notizen', 'Private Notizen, nur in diesem Rollenbereich sichtbar.'],
        ].map(([k, t, d]) => `<a class="tile" href="#${k}"><span class="eyebrow">${icons.arrow}</span><h3>${t}</h3><p>${d}</p></a>`).join('')}
      </div>`;
  },

  async drehbuch(el) {
    el.innerHTML = `
      <div class="view-head"><div>
        <span class="eyebrow label-red">Originalformat</span>
        <h1>Mein Drehbuch</h1>
        <p>Nur die Seiten, auf denen ${esc(R.shortName)} vorkommt: ${ov.stats.pages} von ${ov.stats.totalPages}. Die Seiten kommen unverändert aus dem Original-PDF, mit Schrift, Abständen, Rändern und Seitenzahlen.</p>
      </div></div>
      <div id="viewer-host"><div class="spinner"></div></div>`;
    if (!ov.pages.length) {
      $('#viewer-host').innerHTML = '<div class="empty-state">Für diese Rolle sind noch keine Drehbuchseiten freigegeben. Die Produktion ordnet sie im Admin-Bereich zu.</div>';
      return;
    }
    const { createViewer } = await import('./viewer.js');
    viewer = await createViewer($('#viewer-host'), {
      url: `/api${base}/pages.pdf`,
      downloadUrl: `/api${base}/pages.pdf?download=1`,
      total: ov.stats.totalPages,
      pages: ov.pages.map((p) => ({ page: p.page, label: pageLabel(p.page) })),
    });
  },

  async proben(el) {
    el.innerHTML = `
      <div class="view-head"><div>
        <span class="eyebrow label-red">Schauspielmodus</span>
        <h1>Proben</h1>
        <p>Eine interaktive Textansicht mit dem exakten Originalwortlaut, nur zum Üben. Die verbindliche Fassung bleibt „Mein Drehbuch“.</p>
      </div></div>
      <div id="practice-host"><div class="spinner"></div></div>`;
    const scenes = await scenesData();
    const { createPractice } = await import('./practice.js');
    practice = createPractice($('#practice-host'), { scenes, roleId, roleName: R.shortName });
  },

  async audio(el) {
    el.innerHTML = `
      <div class="view-head"><div>
        <span class="eyebrow label-red">Audio-Übung</span>
        <h1>Hör zu. Antworte.</h1>
        <p>Die Dialoge der anderen Figuren werden vorgelesen. An deinen Stellen entsteht eine Pause, in der du selbst sprichst. Klick auf eine Zeile, um ab dort zu starten.</p>
      </div></div>
      <div id="audio-host"><div class="spinner"></div></div>`;
    const [scenes, n] = await Promise.all([scenesData(), names()]);
    const { createAudio } = await import('./audio.js');
    audio = await createAudio($('#audio-host'), { scenes, roleId, names: n });
  },

  async vorbereitung(el) {
    const { sections } = await api(`${base}/prep`);
    el.innerHTML = `
      <div class="view-head"><div>
        <span class="eyebrow label-red">Charaktervorbereitung</span>
        <h1>${esc(R.shortName)} verstehen.</h1>
        <p>Links steht, was im Drehbuch belegt ist, mit Originalseite. Rechts stehen Interpretationsansätze, also Vorschläge und keine Drehbuchangaben.</p>
      </div></div>
      <div class="legend-row"><span><i></i>Im Drehbuch belegt</span><span><i class="dash"></i>Interpretationsansatz</span></div>
      <div class="prep-grid">
        ${sections.length ? '' : '<div class="empty-state">Für diese Rolle gibt es noch kein Vorbereitungsprofil. Halte deine eigene Lesart der Figur in den Notizen fest.</div>'}
        ${sections.map((s) => `
          <section class="prep-sec">
            <h3>${esc(s.title)}</h3>
            <div class="prep-col">
              <h4 class="eyebrow">Im Drehbuch</h4>
              ${s.facts.length ? `<ul>${s.facts.map((f) => `<li>${esc(f.text)} ${refHtml(f.ref)}</li>`).join('')}</ul>` : '<p class="empty">Keine weiteren Angaben im Drehbuch.</p>'}
            </div>
            <div class="prep-col ideas">
              <h4 class="eyebrow" style="color:var(--amber)">Interpretationsansatz</h4>
              ${s.ideas.length ? `<ul>${s.ideas.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="empty">Platz für deine eigene Lesart. Halte sie in deinen Notizen fest.</p>'}
            </div>
          </section>`).join('')}
      </div>`;
  },

  async drehorte(el) {
    const { locations, names: n } = await api(`${base}/locations`);
    namesCache = n;
    el.innerHTML = `
      <div class="view-head"><div>
        <span class="eyebrow label-red">Szenen nach Drehorten</span>
        <h1>Wo du drehst.</h1>
        <p>Deine Szenen nach Drehort gruppiert, abgeleitet aus Szenenüberschriften und Ortsangaben im Drehbuch. Szenen am selben Ort lassen sich gemeinsam vorbereiten.</p>
      </div></div>
      ${locations.length ? '' : '<div class="empty-state">Noch keine Szenen freigegeben.</div>'}
      <div class="loc-grid">
        ${locations.map((l, i) => `
          <article class="loc">
            <header class="loc-head" data-n="${String(i + 1).padStart(2, '0')}">
              <span class="eyebrow">${l.scenes.length} ${l.scenes.length === 1 ? 'Szene' : 'Szenen'}</span>
              <h3>${esc(l.name)}</h3>
            </header>
            ${l.scenes.map((s) => `
              <div class="loc-scene">
                <div class="top"><b>Szene ${s.number} · ${esc(s.title)}</b><span class="page-ref">${esc(s.setting)}</span></div>
                <p>${esc(s.detail)}</p>
                <p>Deine Seiten: ${refHtml(s.pages)}</p>
                <div class="cast-dots">${s.cast.map((c) => `<span class="${c === roleId ? 'me' : ''}">${esc(n[c] || c)}</span>`).join('')}</div>
                <div class="row" style="margin-top:8px">
                  <button class="btn btn-sm" data-practice="${s.id}">Proben</button>
                  <button class="btn btn-sm" data-listen="${s.id}">Anhören</button>
                </div>
              </div>`).join('')}
          </article>`).join('')}
      </div>`;
  },

  async notizen(el) {
    const scenes = ov.scenes;
    const CATS = { gedanken: 'Gedanken zur Rolle', interpretation: 'Interpretation', emotion: 'Emotionaler Ansatz', dialog: 'Hinweis zu einem Dialog', frage: 'Frage zur Szene', regie: 'Regiehinweis' };
    el.innerHTML = `
      <div class="view-head"><div>
        <span class="eyebrow label-red">Persönliche Notizen</span>
        <h1>Notizen</h1>
        <p class="lock-note">${icons.lock} Privat: Diese Notizen sind nur in diesem Rollenbereich gespeichert. Andere Rollen können sie nicht sehen.</p>
      </div>
      <button class="btn btn-primary" data-new>${icons.plus} Neue Notiz</button></div>
      <div class="notes-grid">
        <div class="note-list" aria-label="Notizen"></div>
        <form class="note-editor panel">
          <div class="row" style="display:grid">
            <label class="field"><span>Kategorie</span><select class="select" name="category">${Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
            <label class="field"><span>Szene (optional)</span><select class="select" name="sceneId"><option value="">Keine Szene</option>${scenes.map((s) => `<option value="${s.id}">Szene ${s.number} – ${esc(s.title)}</option>`).join('')}</select></label>
          </div>
          <label class="field"><span>Titel</span><input class="input" name="title" maxlength="140" placeholder="z. B. Michaels Atmung in Szene 4"></label>
          <label class="field"><span>Notiz</span><textarea class="textarea" name="body" rows="12" placeholder="Gedanken, Interpretationen, Fragen an die Regie …"></textarea></label>
          <div class="row"><button class="btn btn-primary" type="submit">Speichern</button><button class="btn btn-ghost" type="button" data-del>Löschen</button><span class="muted save-state" style="font-size:12px"></span></div>
        </form>
      </div>`;
    const list = $('.note-list', el);
    const form = $('.note-editor', el);
    let notes = [];
    let current = null;
    const fill = (n) => {
      current = n?.id ?? null;
      form.category.value = n?.category || 'gedanken';
      form.sceneId.value = n?.sceneId || '';
      form.title.value = n?.title || '';
      form.body.value = n?.body || '';
      $('[data-del]', form).classList.toggle('hide', !current);
      $('.save-state', form).textContent = n?.updatedAt ? `Zuletzt gespeichert: ${new Date(n.updatedAt).toLocaleString('de-DE')}` : '';
      $$('.note-item', list).forEach((b) => b.setAttribute('aria-current', String(Number(b.dataset.id) === current)));
    };
    const load = async () => {
      notes = (await api(`${base}/notes`)).notes;
      list.innerHTML = notes.length ? notes.map((n) => `
        <button class="note-item" data-id="${n.id}" type="button">
          <span class="eyebrow">${esc(CATS[n.category] || '')}${n.sceneId ? ' · ' + esc(sceneLabel(n.sceneId)) : ''}</span>
          <b>${esc(n.title || 'Ohne Titel')}</b><p>${esc(n.body)}</p>
        </button>`).join('') : '<div class="empty-state" style="padding:30px 16px">Noch keine Notizen.</div>';
      if (current) $$('.note-item', list).forEach((b) => b.setAttribute('aria-current', String(Number(b.dataset.id) === current)));
    };
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) fill(notes.find((n) => n.id === Number(b.dataset.id))); });
    $('[data-new]', el).addEventListener('click', () => { fill(null); form.title.focus(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form));
      try {
        if (current) await api(`${base}/notes/${current}`, { method: 'PUT', body });
        else current = (await api(`${base}/notes`, { method: 'POST', body })).id;
        await load();
        fill(notes.find((n) => n.id === current));
        toast('Notiz gespeichert.');
      } catch (err) { toast(err.message, 'err'); }
    });
    form.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); form.requestSubmit(); } });
    $('[data-del]', form).addEventListener('click', async () => {
      if (!current || !confirm('Diese Notiz endgültig löschen?')) return;
      await api(`${base}/notes/${current}`, { method: 'DELETE' });
      fill(null);
      await load();
      toast('Notiz gelöscht.');
    });
    await load();
    fill(notes[0] || null);
  },
};

async function show(view) {
  if (!render[view]) view = 'uebersicht';
  $$('.role-view').forEach((s) => { s.hidden = s.id !== `v-${view}`; });
  $$('.role-nav a').forEach((a) => a.setAttribute('aria-current', String(a.dataset.view === view)));
  document.body.classList.toggle('clean-paper', view === 'drehbuch');
  if (view !== 'audio') audio?.stop?.();
  const el = $(`#v-${view}`);
  const first = !loaded[view];
  if (first) {
    el.innerHTML = '<div class="spinner"></div>';
    loaded[view] = render[view](el).catch((err) => { el.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`; delete loaded[view]; });
    window.scrollTo({ top: 0 });
  }
  await loaded[view];
  if (!first && view === 'drehbuch') viewer?.relayout();
}

window.addEventListener('hashchange', () => show(location.hash.slice(1)));

document.addEventListener('click', async (e) => {
  const g = e.target.closest('[data-goto]');
  if (g) {
    e.preventDefault();
    location.hash = 'drehbuch';
    await show('drehbuch');
    setTimeout(() => viewer?.goToPage(Number(g.dataset.goto)), 300);
  }
  const p = e.target.closest('[data-practice]');
  if (p) { location.hash = 'proben'; await show('proben'); practice?.selectScene(p.dataset.practice); }
  const l = e.target.closest('[data-listen]');
  if (l) { location.hash = 'audio'; await show('audio'); audio?.selectScene(l.dataset.listen); }
});

show(location.hash.slice(1) || 'uebersicht');
