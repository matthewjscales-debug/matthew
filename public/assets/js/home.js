import { $, chrome, footer, renderCast, icons, esc } from './core.js';

const info = await chrome('home');
const first = (info.user?.name || '').split(' ')[0];

const SCENES = ['Scheune', 'Café', 'Kiosk', 'Auto', 'Traum', 'U-Bahn', 'Jazz Bar', 'Heimweg', 'Der Kampf', 'Badezimmer', 'Rastplatz', 'Tierarzt', 'Scheune', 'Klippe'];

$('#app').innerHTML = `
  <section class="hero compact">
    <div class="hero-bg"></div>
    <div>
      <p class="eyebrow">${first ? `Willkommen, ${esc(first)}` : 'Produktionsportal'}</p>
      <h1 class="hero-title"><span class="rgb" data-text="Michael Garcia">Michael Garcia</span></h1>
      <div class="mirror" aria-hidden="true">Michael Garcia</div>
      <p class="quote hero-tagline">Er sieht, was geschehen wird. Und glaubt, er kann es ändern.</p>
      <div class="hero-meta">
        <a class="btn btn-primary" href="#rollen">Die Rollen ${icons.arrow}</a>
        <a class="btn" href="/kalender">Production Calendar</a>
      </div>
    </div>
    <div class="scene-strip" aria-label="Szenenfolge">
      ${SCENES.map((s, i) => `<span><b>${String(i).padStart(2, '0')}</b>${s}</span>`).join('')}
    </div>
  </section>

  <section class="section" id="rollen">
    <div class="wrap">
      <div class="section-head">
        <div>
          <span class="eyebrow label-red">Characters</span>
          <h2 class="h-section" style="margin-top:12px">Jede Rolle hat ihren eigenen Raum.</h2>
          <p>Wähle deine Figur. Hinter jeder Karte liegt ein persönlicher Arbeitsplatz mit deinen Originalseiten, Proben- und Audiomodus, Vorbereitung und privaten Notizen. Geöffnet wird er nur mit deinem Zugangscode.</p>
        </div>
      </div>
      <div id="cast"><div class="spinner"></div></div>
    </div>
  </section>

  <div class="fate-line"></div>

  <section class="section">
    <div class="wrap split">
      <div>
        <span class="eyebrow">Production Calendar</span>
        <h2 class="h-section" style="margin:12px 0 18px">Wann bist du da?</h2>
        <p class="muted" style="max-width:48ch">Trag deine Verfügbarkeit ein: einzelne Tage, mehrere auf einmal oder wiederkehrende Termine wie „jeden Donnerstag“. Deine Einträge sieht nur die Produktionsleitung.</p>
        <p style="margin-top:28px"><a class="btn btn-primary" href="/kalender">Kalender öffnen ${icons.arrow}</a></p>
      </div>
      <div class="panel" aria-hidden="true">
        <div class="legend" style="margin:0 0 16px"><span><i class="dot available"></i>Verfügbar</span><span><i class="dot maybe"></i>Noch unsicher</span><span><i class="dot unavailable"></i>Nicht verfügbar</span></div>
        <div class="cal-grid" style="pointer-events:none">
          ${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => `<div class="cal-dow">${d}</div>`).join('')}
          ${Array.from({ length: 14 }, (_, i) => {
            const s = [3, 10].includes(i) ? 'unavailable src-recurring' : [5, 6, 12].includes(i) ? 'available' : [8].includes(i) ? 'maybe' : '';
            return `<div class="cal-day ${s ? 's-' + s : ''}" style="min-height:58px"><span class="d">${i + 1}</span>${s.includes('recurring') ? '<span class="rec">↻</span>' : ''}</div>`;
          }).join('')}
        </div>
      </div>
    </div>
  </section>`;

footer();
await renderCast($('#cast'));
