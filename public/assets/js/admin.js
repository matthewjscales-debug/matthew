import { $, $$, api, chrome, footer, esc, toast, icons, isoDate, fmtDate, STATUS_LABEL, WEEKDAYS } from './core.js';

const info = await api('/auth/me');
const app = $('#app');

if (!info.admin) {
  document.body.insertAdjacentHTML('afterbegin', '<div class="grain" aria-hidden="true"></div><div class="vignette" aria-hidden="true"></div>');
  app.innerHTML = `
    <section class="hero compact"><div class="hero-bg"></div>
      <div style="width:min(420px,100%)">
        <span class="eyebrow label-red">Produktion</span>
        <h1 class="display" style="font-size:clamp(40px,6vw,72px);margin:14px 0 26px">Admin-Bereich</h1>
        <form id="login" class="stack" style="text-align:left">
          <label class="field"><span>Admin-Passwort</span><input class="input" type="password" name="password" autocomplete="current-password" required autofocus></label>
          <div class="form-error" aria-live="polite"></div>
          <button class="btn btn-primary" type="submit">Anmelden ${icons.arrow}</button>
          <a class="muted" href="/" style="font-size:13px;text-align:center">Zurück zur Website</a>
        </form>
      </div>
    </section>`;
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/admin/login', { method: 'POST', body: { password: e.target.password.value } }); location.reload(); }
    catch (err) { $('.form-error').textContent = err.message; }
  });
} else {

await chrome('admin');
const TABS = [
  ['uebersicht', 'Übersicht'], ['rollen', 'Rollen & Codes'], ['seiten', 'Seitenzuordnung'], ['pruefung', 'Vollständigkeit'],
  ['team', 'Team'], ['kalender', 'Kalender'], ['finder', 'Drehtag-Finder'], ['einstellungen', 'Einstellungen'],
];
app.innerHTML = `
  <section class="section" style="padding-top:clamp(36px,5vw,64px)">
    <div class="wrap">
      <div class="section-head"><div><span class="eyebrow label-red">Produktion</span><h1 class="h-section" style="margin-top:10px">Verwaltung</h1></div>
        <button class="btn btn-sm" id="admin-out">Admin abmelden</button></div>
      <nav class="admin-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}">${l}</button>`).join('')}</nav>
      ${TABS.map(([k]) => `<div class="tab-panel" id="t-${k}" hidden></div>`).join('')}
    </div>
  </section>`;
footer();
$('#admin-out').addEventListener('click', async () => { await api('/admin/logout', { method: 'POST' }); location.href = '/'; });

const status = await api('/admin/status');
const DEPTS = status.departments;
const loaded = {};

const views = {
  async uebersicht(el) {
    const s = await api('/admin/status');
    const warn = [];
    if (s.storage !== 'turso') warn.push('Die Daten liegen in einer lokalen Datei auf dem Server. Bei kostenlosem Hosting (z. B. Render Free) gehen sie beim Neustart verloren. Verbinde eine kostenlose Turso-Datenbank (siehe README).');
    if (s.adminPasswordPlaceholder) warn.push('Das Admin-Passwort ist noch der Platzhalter. Bitte unter „Einstellungen“ ändern.');
    if (s.teamCodePlaceholder) warn.push('Der Team-Einladungscode ist noch der Platzhalter (CREW-2026). Bitte unter „Einstellungen“ ändern.');
    if (s.placeholderRoles.length) warn.push(`Platzhalter-Zugangscodes aktiv für: ${s.placeholderRoles.map((r) => esc(r.name)).join(', ')}. Bitte unter „Rollen & Codes“ eigene Codes vergeben.`);
    el.innerHTML = `
      ${warn.map((w) => `<div class="alert">${w}</div>`).join('') || '<div class="alert ok">Alle Zugangsdaten sind individuell gesetzt.</div>'}
      <div class="stat-row" style="margin-top:28px">
        <div class="stat"><b>${s.roles}</b><span>Aktive Rollen</span></div>
        <div class="stat"><b>${s.users}</b><span>Teammitglieder</span></div>
        <div class="stat"><b>${s.pageCount}</b><span>Drehbuchseiten</span></div>
      </div>
      <div class="tiles" style="margin-top:28px">
        ${[['rollen', 'Rollen & Codes', 'Codes ändern, Porträts tauschen, Rollen anlegen oder deaktivieren.'], ['seiten', 'Seitenzuordnung', 'Originalseiten pro Rolle prüfen und anpassen.'], ['pruefung', 'Vollständigkeit', 'Prüfen, ob jede Szene und jeder Dialog zugeordnet ist.'], ['finder', 'Drehtag-Finder', 'Gemeinsame Drehtage für ausgewählte Personen finden.']]
          .map(([k, t, d]) => `<button class="tile" data-goto-tab="${k}" style="text-align:left;cursor:pointer;color:inherit"><span class="eyebrow">${icons.arrow}</span><h3>${t}</h3><p>${d}</p></button>`).join('')}
      </div>`;
  },

  async rollen(el) {
    const { roles } = await api('/admin/roles');
    el.innerHTML = `
      <p class="muted" style="max-width:70ch">Zugangscodes werden nur als Hash gespeichert und können deshalb nicht angezeigt, sondern nur neu gesetzt werden. Nach einer Änderung verlieren alle offenen Sitzungen dieser Rolle sofort den Zugang. Jeder Code gilt immer nur für eine Rolle.</p>
      <div id="role-list" style="margin-top:22px">
      ${roles.map((r) => `
        <form class="role-admin" data-id="${esc(r.id)}">
          <div class="stack">
            <img src="${esc(r.portrait)}" alt="">
            <label class="btn btn-sm" style="cursor:pointer">Bild hochladen<input type="file" accept="image/jpeg,image/png,image/webp" data-upload hidden></label>
            ${r.hasPortrait ? '<button class="btn btn-sm btn-ghost" type="button" data-reset-portrait>Konzeptbild</button>' : ''}
          </div>
          <div class="stack">
            <div class="row" style="justify-content:space-between">
              <div class="row"><b class="h-sub">${esc(r.name)}</b>
                ${r.active ? '<span class="badge ok">aktiv</span>' : '<span class="badge off">deaktiviert</span>'}
                ${r.codePlaceholder ? '<span class="badge warn">Platzhalter-Code</span>' : ''}
                <span class="badge">${r.pages} Seiten</span></div>
              <a class="btn btn-sm" href="/rolle/${esc(r.id)}">${icons.eye} Ansehen</a>
            </div>
            <div class="grid2">
              <label class="field"><span>Name</span><input class="input" name="name" value="${esc(r.name)}"></label>
              <label class="field"><span>Kurzname</span><input class="input" name="shortName" value="${esc(r.shortName)}"></label>
              <label class="field"><span>Untertitel</span><input class="input" name="tagline" value="${esc(r.tagline)}"></label>
              <label class="field"><span>Art</span><select class="select" name="tier"><option value="haupt" ${r.tier === 'haupt' ? 'selected' : ''}>Rolle</option><option value="neben" ${r.tier !== 'haupt' ? 'selected' : ''}>Nebenrolle</option></select></label>
              <label class="field" style="grid-column:1/-1"><span>Zitat (wörtlich aus dem Drehbuch)</span><input class="input" name="quote" value="${esc(r.quote)}"></label>
              <label class="field"><span>Zitat-Fundstelle</span><input class="input" name="quoteRef" value="${esc(r.quoteRef)}"></label>
              <label class="field"><span>Reihenfolge</span><input class="input" type="number" name="sort" value="${r.sort}"></label>
              <label class="field" style="grid-column:1/-1"><span>Beschreibung</span><textarea class="textarea" name="description" style="min-height:80px">${esc(r.description)}</textarea></label>
            </div>
            <div class="row">
              <button class="btn btn-primary btn-sm" type="submit">Speichern</button>
              <button class="btn btn-sm" type="button" data-toggle>${r.active ? 'Deaktivieren' : 'Aktivieren'}</button>
            </div>
            <div class="row" style="padding-top:14px;border-top:1px solid var(--line)">
              <input class="input" name="newCode" placeholder="Neuer Zugangscode (mind. 6 Zeichen)" style="max-width:300px;font-family:var(--f-type);text-transform:uppercase" autocomplete="off">
              <button class="btn btn-sm" type="button" data-code>Code setzen</button>
              <button class="btn btn-sm btn-ghost" type="button" data-gen>Zufallscode erzeugen</button>
              <span class="mono code-out" style="color:var(--amber)"></span>
            </div>
          </div>
        </form>`).join('')}
      </div>
      <form id="new-role" class="panel stack" style="margin-top:28px">
        <h3 class="h-sub">Neue Rolle hinzufügen</h3>
        <div class="row">
          <input class="input" name="name" placeholder="Name der Rolle" required style="max-width:280px">
          <select class="select" name="tier" style="max-width:180px"><option value="neben">Nebenrolle</option><option value="haupt">Rolle</option></select>
          <input class="input" name="code" placeholder="Zugangscode (leer = zufällig)" style="max-width:260px">
          <button class="btn btn-primary btn-sm" type="submit">Anlegen</button>
        </div>
        <p class="muted" style="font-size:13px;margin:0">Neue Rollen haben zunächst keine Seiten. Ordne sie unter „Seitenzuordnung“ zu.</p>
      </form>`;

    el.onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      try {
        if (f.id === 'new-role') {
          const r = await api('/admin/roles', { method: 'POST', body: Object.fromEntries(new FormData(f)) });
          alert(`Rolle angelegt. Zugangscode: ${r.code}\n\nBitte jetzt notieren, er wird nicht wieder angezeigt.`);
        } else {
          const body = Object.fromEntries(new FormData(f));
          delete body.newCode;
          await api(`/admin/roles/${f.dataset.id}`, { method: 'PUT', body });
          toast('Gespeichert.');
        }
        loaded.rollen = false; await views.rollen(el);
      } catch (err) { toast(err.message, 'err'); }
    };
    el.onclick = async (e) => {
      const f = e.target.closest('form.role-admin');
      if (!f) return;
      const id = f.dataset.id;
      try {
        if (e.target.closest('[data-gen]')) { f.newCode.value = randomCode(); }
        if (e.target.closest('[data-code]')) {
          if (!confirm('Neuen Code setzen? Die Person mit dem alten Code verliert sofort den Zugang.')) return;
          const r = await api(`/admin/roles/${id}/code`, { method: 'PUT', body: { code: f.newCode.value } });
          f.querySelector('.code-out').textContent = `Neuer Code: ${r.code}`;
          f.newCode.value = '';
          toast('Code geändert. Bitte notieren und an die Person weitergeben.');
        }
        if (e.target.closest('[data-toggle]')) {
          const active = !f.querySelector('.badge.ok');
          await api(`/admin/roles/${id}`, { method: 'PUT', body: { active } });
          loaded.rollen = false; await views.rollen(el);
        }
        if (e.target.closest('[data-reset-portrait]')) {
          await api(`/admin/roles/${id}/portrait`, { method: 'DELETE' });
          await views.rollen(el);
        }
      } catch (err) { toast(err.message, 'err'); }
    };
    el.onchange = async (e) => {
      if (!e.target.matches('[data-upload]')) return;
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 25 * 1024 * 1024) return toast('Das Bild ist größer als 25 MB.', 'err');
      try {
        const dataUrl = await shrinkImage(file);
        await api(`/admin/roles/${e.target.closest('form').dataset.id}/portrait`, { method: 'PUT', body: { dataUrl } });
        toast('Bild ersetzt.');
        await views.rollen(el);
      } catch (err) { toast(err.message, 'err'); }
    };
  },

  async seiten(el) {
    const { roles } = await api('/admin/roles');
    el.innerHTML = `
      <div class="row" style="margin-bottom:16px">
        <label class="field" style="min-width:260px"><span>Rolle</span><select class="select" id="pg-role">${roles.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select></label>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="pg-reset">Auf automatische Erkennung zurücksetzen</button>
      </div>
      <div class="legend" style="margin:0 0 18px">
        <span><i class="dot available"></i>automatisch erkannt & zugeordnet</span>
        <span><i class="dot maybe"></i>manuell hinzugefügt</span>
        <span><i class="dot unavailable"></i>erkannt, aber manuell entfernt</span>
        <span>Klick auf eine Seite schaltet die Zuordnung um. ${icons.eye.replace('<svg', '<svg style="width:14px;height:14px;display:inline"')} öffnet die Großansicht.</span>
      </div>
      <p class="muted summary" style="font-size:13px"></p>
      <div class="thumbs" id="thumbs"></div>
      <div class="modal" id="preview"><div class="panel" style="max-height:calc(100svh - 32px);overflow:auto;position:relative">
        <button class="btn btn-icon btn-ghost close-x" data-close>${icons.close}</button><canvas id="preview-c" style="background:#fff;margin-top:30px"></canvas></div></div>`;
    const { loadPdf } = await import('./viewer.js');
    const doc = await loadPdf('/api/admin/script.pdf');
    const thumbs = $('#thumbs', el);
    const canvases = [];
    for (let p = 1; p <= doc.numPages; p++) {
      thumbs.insertAdjacentHTML('beforeend', `<button class="thumb" data-page="${p}"><span class="tl"><b>S. ${p}</b><span data-eye="${p}" title="Großansicht">${icons.eye.replace('<svg', '<svg style="width:14px;height:14px"')}</span></span><canvas></canvas><span class="why"></span></button>`);
      canvases.push(thumbs.lastElementChild.querySelector('canvas'));
    }
    (async () => {
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const vp = page.getViewport({ scale: 0.32 });
        const c = canvases[p - 1];
        c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      }
    })();
    let data;
    let seq = 0;
    let busy = false;
    const refresh = async () => {
      // Nur die Antwort zur zuletzt gewählten Rolle übernehmen (Schutz vor überholten Antworten)
      const mine = ++seq;
      const roleId = $('#pg-role', el).value;
      const next = await api(`/admin/roles/${encodeURIComponent(roleId)}/pages`);
      if (mine !== seq) return;
      data = next;
      for (const p of data.pages) {
        const b = thumbs.querySelector(`[data-page="${p.page}"]`);
        b.classList.toggle('on', p.assigned);
        b.classList.toggle('manual', p.override === 'add');
        b.classList.toggle('removed', p.override === 'remove');
        const sc = data.scenes.filter((s) => p.scenes.includes(s.id)).map((s) => `Sz. ${s.number}`).join(', ');
        b.querySelector('.why').textContent = [sc, p.override === 'add' ? 'manuell hinzugefügt' : p.override === 'remove' ? 'manuell entfernt' : p.reasons.join(', ')].filter(Boolean).join(' · ');
      }
      const n = data.pages.filter((p) => p.assigned).map((p) => p.page);
      $('.summary', el).textContent = `${data.role.name}: ${n.length} Seiten zugeordnet${n.length ? ` (S. ${n.join(', ')})` : ''}.`;
    };
    $('#pg-role', el).addEventListener('change', refresh);
    $('#pg-reset', el).addEventListener('click', async () => {
      if (!confirm('Alle manuellen Änderungen dieser Rolle verwerfen?')) return;
      await api(`/admin/roles/${encodeURIComponent(data.role.id)}/pages`, { method: 'PUT', body: { pages: data.pages.map((p) => p.page), assign: 'reset' } });
      refresh();
    });
    thumbs.addEventListener('click', async (e) => {
      const eye = e.target.closest('[data-eye]');
      if (eye) {
        e.stopPropagation();
        const page = await doc.getPage(Number(eye.dataset.eye));
        const vp = page.getViewport({ scale: Math.min(1.6, (innerWidth - 80) / 595) * (devicePixelRatio || 1) });
        const c = $('#preview-c', el);
        c.width = vp.width; c.height = vp.height; c.style.width = `${vp.width / (devicePixelRatio || 1)}px`;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        $('#preview', el).classList.add('open');
        return;
      }
      const b = e.target.closest('[data-page]');
      if (!b || busy || !data || data.role.id !== $('#pg-role', el).value) return;
      busy = true;
      try {
        const p = data.pages.find((x) => x.page === Number(b.dataset.page));
        await api(`/admin/roles/${encodeURIComponent(data.role.id)}/pages`, { method: 'PUT', body: { page: p.page, assign: !p.assigned } });
        await refresh();
      } catch (err) { toast(err.message, 'err'); } finally { busy = false; }
    });
    $('#preview', el).addEventListener('click', (e) => { if (e.target.id === 'preview' || e.target.closest('[data-close]')) e.currentTarget.classList.remove('open'); });
    await refresh();
  },

  async pruefung(el) {
    const c = await api('/admin/completeness');
    const errors = c.warnings.filter((w) => w.level === 'error').length;
    el.innerHTML = `
      <div class="stat-row" style="margin-bottom:24px">
        <div class="stat"><b>${c.pageCount}</b><span>Seiten</span></div>
        <div class="stat"><b>${c.sceneCount}</b><span>Szenen</span></div>
        <div class="stat"><b>${c.totalDialogue}</b><span>Dialogblöcke</span></div>
        <div class="stat"><b>${errors}</b><span>Fehler</span></div>
      </div>
      ${errors ? '' : '<div class="alert ok">Jeder Dialog ist der sprechenden Rolle auf der richtigen Originalseite zugeordnet.</div>'}
      ${c.warnings.map((w) => `<div class="alert ${w.level === 'error' ? 'error' : w.level === 'info' ? 'info' : ''}">${esc(w.text)}</div>`).join('')}
      <h3 class="h-sub" style="margin:36px 0 14px">Szenen × Rollen</h3>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Szene</th><th>Seiten</th><th>Drehort</th><th>Dialoge</th>${c.roles.map((r) => `<th title="${esc(r.name)}">${esc(r.name.split(' ')[0])}</th>`).join('')}</tr></thead>
        <tbody>${c.scenes.map((s) => `<tr><td><b>${s.number}</b> ${esc(s.heading.replace(/^SZENE \d+:\s*/, ''))}</td><td class="mono">${s.pages[0]}–${s.pages.at(-1)}</td><td>${esc(s.location)}</td><td>${s.dialogueCount}</td>
          ${c.roles.map((r) => { const sp = s.speakers.includes(r.id); const as = s.assigned.includes(r.id); return `<td title="${sp ? 'spricht' : as ? 'zugeordnet' : ''}">${sp ? '●' : as ? '○' : ''}</td>`; }).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <p class="muted" style="font-size:12px;margin-top:10px">● spricht in der Szene · ○ Seiten der Szene sind der Rolle zugeordnet · Analyse vom ${new Date(c.generatedAt).toLocaleString('de-DE')}</p>
      <h3 class="h-sub" style="margin:36px 0 14px">Rollen</h3>
      <div class="table-wrap"><table class="data"><thead><tr><th>Rolle</th><th>Status</th><th>Dialogblöcke</th><th>Seiten</th></tr></thead>
      <tbody>${c.roles.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.active ? '<span class="badge ok">aktiv</span>' : '<span class="badge off">aus</span>'}</td><td>${r.lines}</td><td class="mono" style="font-size:12px">${r.pages.join(', ') || '–'}</td></tr>`).join('')}</tbody></table></div>`;
  },

  async team(el) {
    const { users } = await api('/admin/users');
    el.innerHTML = `
      <div class="row" style="margin-bottom:16px"><input class="input" id="u-q" placeholder="Name suchen" style="max-width:260px"><span style="flex:1"></span></div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Name</th><th>Bereich</th><th>Status</th><th>Einträge</th><th>Letzter Login</th><th></th></tr></thead>
        <tbody>${users.map((u) => `<tr data-id="${u.id}" data-name="${esc(u.name.toLowerCase())}">
          <td><input class="input" value="${esc(u.name)}" data-f="name" style="height:34px;min-width:160px"></td>
          <td><select class="select" data-f="department" style="height:34px;min-width:150px">${Object.entries(DEPTS).map(([k, v]) => `<option value="${k}" ${u.department === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
          <td><button class="badge ${u.active ? 'ok' : 'off'}" data-act="toggle" style="cursor:pointer;background:none">${u.active ? 'aktiv' : 'gesperrt'}</button></td>
          <td class="mono">${u.entries} · ${u.rules} ↻</td>
          <td>${u.lastLogin ? new Date(u.lastLogin).toLocaleDateString('de-DE') : '–'}</td>
          <td><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn btn-sm" data-act="save">Speichern</button><button class="btn btn-sm btn-ghost" data-act="pw">Passwort</button><button class="btn btn-sm btn-ghost" data-act="del">Löschen</button></div></td>
        </tr>`).join('') || '<tr><td colspan="6" class="muted">Noch niemand registriert. Teile den Team-Einladungscode mit Cast und Crew.</td></tr>'}</tbody>
      </table></div>
      <div class="split" style="margin-top:28px;align-items:start;gap:20px">
        <form id="u-new" class="panel stack"><h3 class="h-sub">Person anlegen</h3>
          <div class="row"><input class="input" name="name" placeholder="Name" required style="max-width:220px"><select class="select" name="department" style="max-width:200px">${Object.entries(DEPTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
          <button class="btn btn-sm btn-primary" type="submit">Anlegen</button></div>
          <p class="muted" style="font-size:12px;margin:0">Ein Startpasswort wird erzeugt und einmalig angezeigt.</p></form>
        <form id="u-merge" class="panel stack"><h3 class="h-sub">Doppelte Profile zusammenführen</h3>
          <div class="row"><select class="select" name="from" style="max-width:200px">${users.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select><span class="muted">→</span>
          <select class="select" name="into" style="max-width:200px">${users.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select>
          <button class="btn btn-sm" type="submit">Zusammenführen</button></div>
          <p class="muted" style="font-size:12px;margin:0">Einträge des linken Profils gehen auf das rechte über, danach wird das linke gelöscht.</p></form>
      </div>`;
    $('#u-q', el).addEventListener('input', (e) => { const q = e.target.value.toLowerCase(); $$('tr[data-id]', el).forEach((tr) => { tr.hidden = !tr.dataset.name.includes(q); }); });
    el.onclick = async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      const tr = e.target.closest('tr[data-id]');
      if (!act || !tr) return;
      const id = tr.dataset.id;
      try {
        if (act === 'save') { await api(`/admin/users/${id}`, { method: 'PUT', body: { name: $('[data-f=name]', tr).value, department: $('[data-f=department]', tr).value } }); toast('Gespeichert.'); }
        if (act === 'toggle') { await api(`/admin/users/${id}`, { method: 'PUT', body: { active: !e.target.classList.contains('ok') } }); await views.team(el); }
        if (act === 'pw' && confirm('Neues Passwort erzeugen? Die Person wird abgemeldet.')) { const r = await api(`/admin/users/${id}/password`, { method: 'POST', body: {} }); alert(`Neues Passwort: ${r.password}`); }
        if (act === 'del' && confirm('Diese Person mit allen Kalendereinträgen löschen?')) { await api(`/admin/users/${id}`, { method: 'DELETE' }); await views.team(el); }
      } catch (err) { toast(err.message, 'err'); }
    };
    el.onsubmit = async (e) => {
      e.preventDefault();
      try {
        if (e.target.id === 'u-new') { const r = await api('/admin/users', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); alert(`Profil angelegt.\nStartpasswort: ${r.password}`); }
        if (e.target.id === 'u-merge') { if (!confirm('Profile wirklich zusammenführen?')) return; await api('/admin/users/merge', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Zusammengeführt.'); }
        await views.team(el);
      } catch (err) { toast(err.message, 'err'); }
    };
  },

  async kalender(el) {
    const now = new Date();
    const from = isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
    const to = isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    el.innerHTML = `
      <div class="row" style="margin-bottom:16px;align-items:end">
        <label class="field"><span>Von</span><input class="input" type="date" id="c-from" value="${from}" style="height:38px"></label>
        <label class="field"><span>Bis</span><input class="input" type="date" id="c-to" value="${to}" style="height:38px"></label>
        <label class="field"><span>Name</span><input class="input" id="c-q" placeholder="Suchen" style="height:38px"></label>
        <label class="field"><span>Bereich</span><select class="select" id="c-dept" style="height:38px"><option value="">Alle</option>${Object.entries(DEPTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <div class="row" style="gap:4px"><button class="btn btn-sm" data-shift="-1">${icons.prev}</button><button class="btn btn-sm" data-shift="1">${icons.next}</button></div>
      </div>
      <div class="legend" style="margin:0 0 14px"><span><i class="dot available"></i>V = verfügbar</span><span><i class="dot maybe"></i>? = unsicher</span><span><i class="dot unavailable"></i>× = nicht verfügbar</span><span><i class="hatch"></i>aus Wiederholung</span></div>
      <div id="matrix"></div>`;
    const draw = async () => {
      const f = $('#c-from', el).value, t = $('#c-to', el).value;
      try {
        const { users } = await api(`/admin/calendar?from=${f}&to=${t}&q=${encodeURIComponent($('#c-q', el).value)}&department=${$('#c-dept', el).value}`);
        const days = [];
        for (let d = new Date(f + 'T12:00:00'); isoDate(d) <= t; d.setDate(d.getDate() + 1)) days.push(isoDate(d));
        const SYM = { available: 'V', maybe: '?', unavailable: '×' };
        $('#matrix', el).innerHTML = `<div class="table-wrap"><table class="data matrix">
          <thead><tr><th class="name">Name</th>${days.map((d) => { const wd = new Date(d + 'T12:00:00').getDay(); return `<th class="day ${wd === 0 || wd === 6 ? 'we' : ''}">${WEEKDAYS[(wd + 6) % 7]}<br>${d.slice(8)}.${d.slice(5, 7)}</th>`; }).join('')}</tr></thead>
          <tbody>
            ${users.map((u) => `<tr><td class="name"><b style="font-weight:500">${esc(u.name)}</b><br><span class="muted" style="font-size:11px">${esc(DEPTS[u.department] || '')}${u.rules.length ? ` · ${u.rules.length} ↻` : ''}</span></td>
              ${days.map((d) => { const e = u.days[d]; return `<td class="cell ${e ? e.status : ''} ${e?.source === 'recurring' ? 'recurring' : ''}" title="${esc(u.name)} · ${fmtDate(d)}: ${e ? STATUS_LABEL[e.status] + (e.source === 'recurring' ? ' (Wiederholung)' : '') + (e.note ? ' – ' + e.note : '') : 'keine Angabe'}">${e ? SYM[e.status] : ''}</td>`; }).join('')}</tr>`).join('')}
            <tr class="sum"><td class="name">Verfügbar</td>${days.map((d) => `<td>${users.filter((u) => u.days[d]?.status === 'available').length}/${users.length}</td>`).join('')}</tr>
          </tbody></table></div>
          ${users.length ? '' : '<p class="muted" style="margin-top:14px">Keine Personen gefunden.</p>'}`;
      } catch (err) { toast(err.message, 'err'); }
    };
    el.addEventListener('change', draw);
    let qt; $('#c-q', el).addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(draw, 250); });
    el.addEventListener('click', (e) => {
      const s = e.target.closest('[data-shift]');
      if (!s) return;
      const f = new Date($('#c-from', el).value + 'T12:00:00');
      const n = new Date(f.getFullYear(), f.getMonth() + Number(s.dataset.shift), 1);
      $('#c-from', el).value = isoDate(n);
      $('#c-to', el).value = isoDate(new Date(n.getFullYear(), n.getMonth() + 1, 0));
      draw();
    });
    await draw();
  },

  async finder(el) {
    const { users } = await api('/admin/users');
    const now = new Date();
    el.innerHTML = `
      <div class="split" style="align-items:start;gap:28px;grid-template-columns:minmax(260px,360px) 1fr">
        <form id="f-form" class="panel stack">
          <h3 class="h-sub">Drehtag-Finder</h3>
          <p class="muted" style="font-size:13px;margin:0">Wähle die Personen, die am Drehtag dabei sein müssen.</p>
          <input class="input" id="f-q" placeholder="Person suchen" style="height:38px">
          <div class="row" style="gap:6px"><button type="button" class="btn btn-sm" data-sel="all">Alle</button><button type="button" class="btn btn-sm" data-sel="none">Keine</button>
            <select class="select" id="f-dept" style="height:34px;max-width:180px"><option value="">+ Bereich wählen</option>${Object.entries(DEPTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
          <div class="pick-list">${users.filter((u) => u.active).map((u) => `<label class="check" data-name="${esc(u.name.toLowerCase())}" data-dept="${u.department}"><input type="checkbox" value="${u.id}"> ${esc(u.name)} <span class="muted" style="font-size:11px">${esc(DEPTS[u.department] || '')}</span></label>`).join('') || '<p class="muted">Noch keine Teammitglieder.</p>'}</div>
          <div class="row"><label class="field" style="flex:1"><span>Von</span><input class="input" type="date" name="from" value="${isoDate(now)}" style="height:38px"></label>
          <label class="field" style="flex:1"><span>Bis</span><input class="input" type="date" name="to" value="${isoDate(new Date(now.getFullYear(), now.getMonth() + 2, now.getDate()))}" style="height:38px"></label></div>
          <div class="field"><span>Nur diese Wochentage (optional)</span><div class="weekday-picks">${WEEKDAYS.map((d, i) => `<button type="button" class="chip" data-wd="${i + 1}" aria-pressed="false">${d}</button>`).join('')}</div></div>
          <button class="btn btn-primary" type="submit">Drehtage finden ${icons.arrow}</button>
        </form>
        <div id="f-out"><div class="empty-state">Wähle Personen und einen Zeitraum.</div></div>
      </div>`;
    const form = $('#f-form', el);
    $('#f-q', el).addEventListener('input', (e) => { const q = e.target.value.toLowerCase(); $$('.pick-list label', el).forEach((l) => { l.hidden = !l.dataset.name.includes(q); }); });
    $('#f-dept', el).addEventListener('change', (e) => { $$(`.pick-list label[data-dept="${e.target.value}"] input`, el).forEach((i) => { i.checked = true; }); e.target.value = ''; });
    form.addEventListener('click', (e) => {
      const s = e.target.closest('[data-sel]');
      if (s) $$('.pick-list input', el).forEach((i) => { i.checked = s.dataset.sel === 'all'; });
      const wd = e.target.closest('[data-wd]');
      if (wd) wd.setAttribute('aria-pressed', String(wd.getAttribute('aria-pressed') !== 'true'));
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {
        userIds: $$('.pick-list input:checked', el).map((i) => Number(i.value)),
        from: form.from.value, to: form.to.value,
        weekdays: $$('[data-wd][aria-pressed="true"]', form).map((c) => Number(c.dataset.wd)),
      };
      try {
        const r = await api('/admin/finder', { method: 'POST', body });
        const ideal = r.ranked.filter((d) => d.category === 'ideal');
        const possible = r.ranked.filter((d) => d.category === 'possible');
        const pill = (p) => `<span title="${STATUS_LABEL[p.status]}${p.source === 'recurring' ? ' (Wiederholung)' : ''}"><i class="dot ${p.status === 'none' ? 'clear' : p.status}"></i>${esc(p.name)}</span>`;
        const dayRow = (d) => `<div class="finder-day ${d.category}">
            <div><div class="date">${fmtDate(d.date, { weekday: 'long', day: '2-digit', month: 'long' })}</div><span class="muted" style="font-size:12px">${d.date.slice(0, 4)}</span></div>
            <div class="mono" style="font-size:12px">${d.available}/${d.people.length} verfügbar${d.maybe ? `<br>${d.maybe} unsicher` : ''}${d.none ? `<br>${d.none} ohne Angabe` : ''}${d.unavailable ? `<br><span style="color:var(--no)">${d.unavailable} verhindert</span>` : ''}</div>
            <div class="people-pills">${d.people.filter((p) => d.category === 'ideal' || p.status !== 'available').map(pill).join('') || '<span>Alle verfügbar</span>'}</div>
          </div>`;
        $('#f-out', el).innerHTML = `
          <div class="stat-row"><div class="stat"><b>${ideal.length}</b><span>Alle verfügbar</span></div><div class="stat"><b>${possible.length}</b><span>Möglich (unsicher)</span></div><div class="stat"><b>${r.days.length - ideal.length - possible.length}</b><span>Mit Konflikt</span></div></div>
          <div class="heat" aria-label="Zeitraum">${r.days.map((d) => `<i class="${d.category}" title="${fmtDate(d.date)}: ${d.available}/${d.people.length} verfügbar"></i>`).join('')}</div>
          <h3 class="h-sub" style="margin-bottom:12px">Beste Drehtage</h3>
          <div class="finder-results">${r.ranked.slice(0, 12).map(dayRow).join('')}</div>
          ${r.ranked.length > 12 ? `<details style="margin-top:18px"><summary class="btn btn-sm">Alle ${r.ranked.length} Tage anzeigen</summary><div class="finder-results" style="margin-top:12px">${r.ranked.slice(12).map(dayRow).join('')}</div></details>` : ''}
          <p class="muted" style="font-size:12px;margin-top:14px">Rangfolge: erst Tage, an denen alle verfügbar sind, dann Tage ohne Absage (mit Unsicherheiten oder fehlenden Angaben), zuletzt Tage mit Konflikten.</p>`;
      } catch (err) { toast(err.message, 'err'); }
    });
  },

  async einstellungen(el) {
    el.innerHTML = `
      <div class="split" style="align-items:start;gap:20px">
        <form id="s-pw" class="panel stack"><h3 class="h-sub">Admin-Passwort</h3>
          <label class="field"><span>Neues Passwort (mind. 10 Zeichen)</span><input class="input" type="password" name="password" autocomplete="new-password" required minlength="10"></label>
          <button class="btn btn-primary btn-sm" type="submit">Ändern</button></form>
        <form id="s-team" class="panel stack"><h3 class="h-sub">Team-Einladungscode</h3>
          <p class="muted" style="font-size:13px;margin:0">Mit diesem Code können sich Cast und Crew ein persönliches Profil anlegen. Er öffnet keine Rollenbereiche.</p>
          <label class="field"><span>Neuer Code (mind. 6 Zeichen)</span><input class="input" name="code" required minlength="6" style="font-family:var(--f-type);text-transform:uppercase" autocomplete="off"></label>
          <button class="btn btn-primary btn-sm" type="submit">Ändern</button><span class="mono out" style="color:var(--amber)"></span></form>
      </div>`;
    el.onsubmit = async (e) => {
      e.preventDefault();
      try {
        if (e.target.id === 's-pw') { await api('/admin/settings/password', { method: 'PUT', body: { password: e.target.password.value } }); toast('Admin-Passwort geändert.'); e.target.reset(); }
        if (e.target.id === 's-team') { const r = await api('/admin/settings/team-code', { method: 'PUT', body: { code: e.target.code.value } }); $('.out', e.target).textContent = `Neuer Team-Code: ${r.code}`; e.target.reset(); }
      } catch (err) { toast(err.message, 'err'); }
    };
  },
};

/** Bild im Browser auf max. 900×1200 px verkleinern (JPEG) – schnell und datenbankfreundlich. */
async function shrinkImage(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('Dieses Bildformat kann nicht gelesen werden. Bitte JPG oder PNG verwenden.'); }
  const scale = Math.min(1, 900 / bmp.width, 1200 / bmp.height);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

function randomCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(8));
  const s = [...r].map((b) => a[b % a.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

async function show(tab) {
  if (!views[tab]) tab = 'uebersicht';
  $$('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $$('.tab-panel').forEach((p) => { p.hidden = p.id !== `t-${tab}`; });
  const el = $(`#t-${tab}`);
  if (!loaded[tab] || ['uebersicht', 'pruefung'].includes(tab)) {
    loaded[tab] = true;
    el.innerHTML = '<div class="spinner"></div>';
    try { await views[tab](el); } catch (err) { el.innerHTML = `<div class="alert error">${esc(err.message)}</div>`; loaded[tab] = false; }
  }
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab], [data-goto-tab]');
  if (t) { const k = t.dataset.tab || t.dataset.gotoTab; history.replaceState(null, '', `#${k}`); show(k); }
});
show(location.hash.slice(1) || 'uebersicht');
}
