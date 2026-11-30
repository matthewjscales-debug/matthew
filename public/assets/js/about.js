import { $, chrome, footer } from './core.js';

await chrome('about');
$('#app').innerHTML = `
  <section class="hero compact">
    <div class="hero-bg"></div>
    <div>
      <span class="eyebrow">About the Film</span>
      <h1 class="hero-title" style="font-size:clamp(40px,7vw,104px)"><span class="rgb" data-text="Michael Garcia">Michael Garcia</span></h1>
      <p class="quote hero-tagline">„Es ist, ihr, Schicksal.“</p>
    </div>
  </section>
  <section class="section" style="padding-top:0">
    <div class="wrap split" style="align-items:start">
      <div>
        <span class="eyebrow label-red">Der Film</span>
        <p class="lede" style="margin-top:18px">Michael und Riah sind seit fünf Jahren zusammen. Dann beginnt Michael zu sehen, was gleich geschehen wird. Als er im Traum Riahs Tod sieht, will er das Schicksal ändern und verliert dabei Stück für Stück sich selbst.</p>
      </div>
      <div class="stack">
        <p class="muted">Ein Kurzfilm über Visionen, Schuld und die Frage, ob man der eigenen Zukunft entkommen kann. Das Drehbuch erzählt in 13 Szenen und einem Prolog von einem Café bis an den Rand einer Klippe.</p>
        <div class="stat-row">
          <div class="stat"><b>61</b><span>Seiten</span></div>
          <div class="stat"><b>14</b><span>Szenen</span></div>
          <div class="stat"><b>11</b><span>Drehorte</span></div>
        </div>
      </div>
    </div>
  </section>
  <section class="section" style="padding-top:0">
    <div class="wrap">
      <div class="about-grid">
        <div><span class="eyebrow">Drehbuch</span><h3>Joshua A. Lommatzsch &amp; Mats L. Laude</h3><p>Originalfassung, 61 Seiten.</p></div>
        <div><span class="eyebrow">Motiv</span><h3>Der Spiegel</h3><p>Ein Spiegelbild, das sich nicht mitbewegt: Michaels Inneres Ich.</p></div>
        <div><span class="eyebrow">Motiv</span><h3>Die Visionen</h3><p>Eine fallende Tasse, eine gestohlene Tasche, ein Traum. Jede Vision setzt etwas in Gang.</p></div>
        <div><span class="eyebrow">Atmosphäre</span><h3>Nacht &amp; Neon</h3><p>U-Bahn-Licht, Jazz, Rauch. Und dazwischen die Wärme der ersten Szenen.</p></div>
      </div>
    </div>
  </section>`;
footer();
