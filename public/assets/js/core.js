/* Gemeinsame Hilfen für alle Seiten */

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export async function api(path, { method = 'GET', body, raw = false } = {}) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: { 'X-Portal': '1', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (raw) {
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Fehler beim Laden.');
    return res;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Etwas ist schiefgelaufen.');
    err.status = res.status;
    throw err;
  }
  return data;
}

export function toast(msg, type = 'ok') {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box); }
  const t = document.createElement('div');
  t.className = `toast ${type === 'err' ? 'err' : ''}`;
  t.textContent = msg;
  box.append(t);
  setTimeout(() => t.remove(), 3800);
}

export const icons = {
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="4.5" y="10.5" width="15" height="10" rx="1"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
  open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="4.5" y="10.5" width="15" height="10" rx="1"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 12h15M13 6l6 6-6 6"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 7h18M3 12h18M3 17h18"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 5l14 14M19 5L5 19"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z"/></svg>',
  replay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 5l7 7-7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 12h14"/></svg>',
  expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
};

let mePromise;
export const me = () => (mePromise ||= api('/auth/me'));

/** Kopfzeile, Navigation, Film-Korn. */
export async function chrome(active) {
  document.body.insertAdjacentHTML('afterbegin', '<div class="grain" aria-hidden="true"></div><div class="vignette" aria-hidden="true"></div>');
  const info = await me().catch(() => ({}));
  const links = [
    ['home', '/', 'Home'],
    ['calendar', '/kalender', 'Production Calendar'],
    ['characters', '/figuren', 'Characters'],
    ['about', '/film', 'About the Film'],
  ];
  if (info.admin) links.push(['admin', '/admin', 'Admin']);
  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = `
    <div class="wrap">
      <a class="brand" href="/"><b>Michael Garcia</b><i></i></a>
      <nav class="nav" aria-label="Hauptnavigation">
        ${links.map(([k, href, label]) => `<a href="${href}" ${k === active ? 'aria-current="page"' : ''}>${label}</a>`).join('')}
      </nav>
      <div class="user-chip">
        <span>${esc(info.user?.name || (info.admin ? 'Produktion' : ''))}</span>
        <button class="btn btn-sm" data-logout>Abmelden</button>
      </div>
      <button class="btn btn-icon btn-ghost menu-btn" aria-label="Menü" aria-expanded="false">${icons.menu}</button>
    </div>`;
  document.body.prepend(header);
  header.querySelector('.menu-btn').addEventListener('click', (e) => {
    const open = header.classList.toggle('open');
    e.currentTarget.setAttribute('aria-expanded', String(open));
  });
  header.querySelector('[data-logout]').addEventListener('click', logout);
  return info;
}

export async function logout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  location.href = '/';
}

export function footer() {
  document.body.insertAdjacentHTML('beforeend', `
    <footer class="footer"><div class="wrap">
      <span class="eyebrow">Michael Garcia · Kurzfilm · Drehbuch: Joshua A. Lommatzsch & Mats L. Laude</span>
      <span class="eyebrow">Internes Produktionsportal · vertraulich</span>
    </div></footer>`);
}

export const fmtDate = (iso, opts = { weekday: 'short', day: '2-digit', month: 'short' }) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', opts);
export const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const pad2 = (n) => String(n).padStart(2, '0');

export const STATUS_LABEL = { available: 'Verfügbar', maybe: 'Noch unsicher', unavailable: 'Nicht verfügbar', none: 'Keine Angabe' };
export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/** Modal für den Rollen-Zugangscode */
export function openGate(role, { onClose } = {}) {
  let modal = $('#gate-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'gate-modal';
    modal.className = 'modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);
  }
  modal.innerHTML = `
    <div class="modal-panel">
      <button class="btn btn-icon btn-ghost close-x" aria-label="Schließen" data-close>${icons.close}</button>
      <div class="modal-media"><img src="${esc(role.portrait)}" alt=""></div>
      <div class="modal-body">
        <span class="eyebrow label-red">Geschützter Rollenbereich</span>
        <h2>${esc(role.name)}</h2>
        ${role.quote ? `<p class="quote">„${esc(role.quote)}“</p>` : `<p class="muted">${esc(role.description)}</p>`}
        <form autocomplete="off">
          <label class="field"><span>Persönlicher Zugangscode</span>
            <input class="input input-code" name="code" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" required aria-describedby="gate-err">
          </label>
          <div class="form-error" id="gate-err" aria-live="polite"></div>
          <button class="btn btn-primary" type="submit">Rolle öffnen ${icons.arrow}</button>
          <p class="muted" style="font-size:12px;margin:4px 0 0">Jeder Code öffnet ausschließlich diese eine Rolle. Den Code erhältst du von der Produktion.</p>
        </form>
      </div>
    </div>`;
  const close = () => { modal.classList.remove('open'); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) close(); }, { once: false });
  const form = modal.querySelector('form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const res = await api(`/roles/${encodeURIComponent(role.id)}/unlock`, { method: 'POST', body: { code: form.code.value } });
      location.href = res.redirect;
    } catch (err) {
      $('#gate-err', modal).textContent = err.message;
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      form.code.select();
      btn.disabled = false;
    }
  });
  requestAnimationFrame(() => { modal.classList.add('open'); setTimeout(() => form.code.focus(), 80); });
}

/** Charakterkarte */
export function cardHtml(r, i, unlocked) {
  const small = r.tier !== 'haupt';
  return `
    <button class="card ${small ? 'small' : ''} ${unlocked === r.id ? 'unlocked' : ''}" style="--i:${i}" data-role="${esc(r.id)}" aria-label="${esc(r.name)} – Rollenbereich öffnen">
      <img src="${esc(r.portrait)}" alt="" loading="lazy">
      <span class="card-num">${pad2(i + 1)}</span>
      <span class="card-tier">${small ? 'Nebenrolle' : 'Rolle'}</span>
      <span class="card-body">
        <span class="card-tag">${esc(r.tagline)}</span>
        <span class="card-name">${esc(r.name)}</span>
        <span class="card-quote">${r.quote ? `„${esc(r.quote)}“` : esc(r.description)}</span>
        <span class="card-access">${unlocked === r.id ? `<span>Geöffnet</span>${icons.arrow}` : `<span>Persönlicher Zugang</span>${icons.lock}`}</span>
      </span>
    </button>`;
}

export async function renderCast(container, { split = true } = {}) {
  const [{ roles, unlocked }, info] = await Promise.all([api('/roles'), me()]);
  const isAdminView = !!info.admin;
  const main = roles.filter((r) => r.tier === 'haupt');
  const side = roles.filter((r) => r.tier !== 'haupt');
  container.innerHTML = split
    ? `<div class="cast">${main.map((r, i) => cardHtml(r, i, unlocked)).join('')}</div>
       ${side.length ? `<div class="section-head" style="margin:72px 0 26px"><div><span class="eyebrow">Nebenrollen</span></div></div>
       <div class="cast small">${side.map((r, i) => cardHtml(r, i + main.length, unlocked)).join('')}</div>` : ''}`
    : `<div class="cast">${roles.map((r, i) => cardHtml(r, i, unlocked)).join('')}</div>`;
  container.addEventListener('click', (e) => {
    const card = e.target.closest('[data-role]');
    if (!card) return;
    const role = roles.find((r) => r.id === card.dataset.role);
    if (unlocked === role.id || isAdminView) location.href = `/rolle/${role.id}`;
    else openGate(role);
  });
  return roles;
}
