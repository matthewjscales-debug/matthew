import { $, chrome, footer, renderCast } from './core.js';

await chrome('characters');
$('#app').innerHTML = `
  <section class="section" style="padding-top:clamp(48px,7vw,96px)">
    <div class="wrap">
      <div class="section-head">
        <div>
          <span class="eyebrow label-red">Characters</span>
          <h1 class="h-section" style="margin-top:12px">Die Rollen.</h1>
          <p>Alle Figuren aus dem Drehbuch „Michael Garcia“. Wähle deine Rolle und gib deinen persönlichen Zugangscode ein.</p>
        </div>
      </div>
      <div id="cast"><div class="spinner"></div></div>
    </div>
  </section>`;
footer();
await renderCast($('#cast'));
