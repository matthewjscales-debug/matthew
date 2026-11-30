import { $, api, chrome, openGate, esc } from './core.js';

/* Direkter URL-Aufruf ohne Zugang: Rolle wird nur mit Code geöffnet. */
await chrome('characters');
const roleId = decodeURIComponent(location.pathname.split('/').pop());
const { roles } = await api('/roles');
const role = roles.find((r) => r.id === roleId);

$('#app').innerHTML = `
  <section class="hero compact">
    <div class="hero-bg"></div>
    <div>
      <span class="eyebrow label-red">Geschützter Rollenbereich</span>
      <h1 class="display" style="font-size:clamp(44px,7vw,96px);margin:18px 0 12px">${esc(role?.name || 'Unbekannte Rolle')}</h1>
      <p class="quote">Dieser Bereich öffnet sich nur mit dem persönlichen Zugangscode dieser Rolle.</p>
      <div class="hero-meta">
        ${role ? '<button class="btn btn-primary" id="open">Code eingeben</button>' : ''}
        <a class="btn" href="/figuren">Alle Rollen</a>
      </div>
    </div>
  </section>`;

if (role) {
  openGate(role);
  $('#open').addEventListener('click', () => openGate(role));
}
