import { $, api, esc, icons } from './core.js';

document.body.insertAdjacentHTML('afterbegin', '<div class="grain" aria-hidden="true"></div><div class="vignette" aria-hidden="true"></div>');

const next = new URLSearchParams(location.search).get('weiter');
const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';

const info = await api('/auth/me');
const departments = info.departments || {};

$('#app').innerHTML = `
  <section class="hero">
    <div class="hero-bg"></div>
    <div class="letterbox top"></div><div class="letterbox bottom"></div>
    <div>
      <p class="eyebrow">Ein Kurzfilm von Joshua A. Lommatzsch &amp; Mats L. Laude</p>
      <h1 class="hero-title"><span class="rgb" data-text="Michael Garcia">Michael Garcia</span></h1>
      <div class="mirror" aria-hidden="true">Michael Garcia</div>
      <p class="quote hero-tagline">Er sieht, was geschehen wird. Und glaubt, er kann es ändern.</p>
      <div class="hero-meta">
        <button class="btn btn-primary" data-open="login">Eintreten ${icons.arrow}</button>
        <button class="btn" data-open="register">Neu im Team</button>
      </div>
    </div>
    <div class="scene-strip" aria-hidden="true">
      <span><b>61</b>Seiten</span><span><b>14</b>Szenen</span><span><b>12</b>Rollen</span><span><b>11</b>Drehorte</span><span><b>1</b>Schicksal</span>
    </div>
  </section>

  <div class="entry" id="entry" role="dialog" aria-modal="true" aria-labelledby="entry-title">
    <div class="entry-card">
      <button class="btn btn-icon btn-ghost close-x" aria-label="Schließen" data-close>${icons.close}</button>
      <div class="seg" role="tablist">
        <button type="button" data-tab="login" aria-pressed="true">Anmelden</button>
        <button type="button" data-tab="register" aria-pressed="false">Neu im Team</button>
      </div>

      <form id="login" autocomplete="on">
        <div><span class="eyebrow">Persönlicher Zugang</span><h2 id="entry-title">Willkommen am Set.</h2>
        <p class="muted" style="margin:0">Melde dich mit deinem Namen und Passwort an.</p></div>
        <label class="field"><span>Name</span><input class="input" name="name" autocomplete="username" required></label>
        <label class="field"><span>Passwort</span><input class="input" name="password" type="password" autocomplete="current-password" required></label>
        <div class="form-error" aria-live="polite"></div>
        <button class="btn btn-primary" type="submit">Anmelden ${icons.arrow}</button>
      </form>

      <form id="register" class="hide" autocomplete="on">
        <div><span class="eyebrow">Teil des Filmteams</span><h2>Profil anlegen.</h2>
        <p class="muted" style="margin:0">Für Cast und Crew. Den Team-Einladungscode bekommst du von der Produktion.</p></div>
        <label class="field"><span>Vor- und Nachname</span><input class="input" name="name" autocomplete="name" required minlength="2" maxlength="60"></label>
        <label class="field"><span>Bereich</span><select class="select" name="department">
          ${Object.entries(departments).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('')}
        </select></label>
        <label class="field"><span>Passwort (mind. 8 Zeichen)</span><input class="input" name="password" type="password" autocomplete="new-password" required minlength="8"></label>
        <label class="field"><span>Team-Einladungscode</span><input class="input" name="teamCode" autocomplete="off" autocapitalize="characters" required></label>
        <div class="form-error" aria-live="polite"></div>
        <button class="btn btn-primary" type="submit">Profil anlegen ${icons.arrow}</button>
      </form>
      <p class="muted" style="font-size:12px;margin:22px 0 0">Produktionsleitung? <a href="/admin" style="text-decoration:underline">Zum Admin-Bereich</a></p>
    </div>
  </div>`;

const entry = $('#entry');
const show = (tab) => {
  entry.classList.add('open');
  for (const b of entry.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  $('#login').classList.toggle('hide', tab !== 'login');
  $('#register').classList.toggle('hide', tab !== 'register');
  setTimeout(() => $(`#${tab} input`).focus(), 120);
};
document.addEventListener('click', (e) => {
  const o = e.target.closest('[data-open]'); if (o) show(o.dataset.open);
  const t = e.target.closest('[data-tab]'); if (t) show(t.dataset.tab);
  if (e.target === entry || e.target.closest('[data-close]')) entry.classList.remove('open');
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') entry.classList.remove('open'); });

for (const id of ['login', 'register']) {
  const form = $('#' + id);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      await api(`/auth/${id}`, { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      location.href = target;
    } catch (err) {
      form.querySelector('.form-error').textContent = err.message;
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      btn.disabled = false;
    }
  });
}
if (next) show('login');
