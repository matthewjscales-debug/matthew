import { $, $$, api, chrome, footer, esc, toast, isoDate, fmtDate, STATUS_LABEL, WEEKDAYS, WEEKDAYS_LONG, icons } from './core.js';

const info = await chrome('calendar');
const app = $('#app');

if (!info.user) {
  app.innerHTML = `<section class="section"><div class="wrap"><span class="eyebrow label-red">Production Calendar</span>
    <h1 class="h-section" style="margin:12px 0 18px">Kalender</h1>
    <p class="muted">Du bist als Produktionsleitung angemeldet. Die Gesamtübersicht aller Verfügbarkeiten und den Drehtag-Finder findest du im Admin-Bereich.</p>
    <p style="margin-top:24px"><a class="btn btn-primary" href="/admin#kalender">Zur Gesamtübersicht</a></p></div></section>`;
  footer();
} else {

const st = {
  view: window.matchMedia('(max-width: 640px)').matches ? 'week' : 'month',
  cursor: new Date(),
  brush: 'available',
  note: '',
  days: {},
  rules: [],
  editing: null,
};
const today = isoDate(new Date());

app.innerHTML = `
  <section class="section" style="padding-top:clamp(40px,6vw,80px)">
    <div class="wrap">
      <div class="section-head">
        <div>
          <span class="eyebrow label-red">Production Calendar</span>
          <h1 class="h-section" style="margin-top:12px">Deine Verfügbarkeit.</h1>
          <p>Wähle einen Status und tippe auf einen Tag. Für mehrere Tage ziehst du einfach über den Kalender. Regelmäßige Termine trägst du rechts einmalig als Wiederholung ein. Deine Einträge sieht außer dir nur die Produktionsleitung.</p>
        </div>
      </div>
      <div class="cal-layout">
        <div>
          <div class="cal-toolbar">
            <button class="btn btn-sm btn-icon" data-nav="-1" aria-label="Zurück">${icons.prev}</button>
            <button class="btn btn-sm btn-icon" data-nav="1" aria-label="Weiter">${icons.next}</button>
            <button class="btn btn-sm" data-nav="0">Heute</button>
            <h2 class="cal-title" aria-live="polite"></h2>
            <span style="flex:1"></span>
            <label class="sr-only" for="pick">Datum wählen</label>
            <input class="input" id="pick" style="height:34px;width:auto;font-size:13px">
            <div class="seg"><button data-view="month">Monat</button><button data-view="week">Woche</button></div>
          </div>
          <div class="brushes" role="radiogroup" aria-label="Status zum Eintragen">
            ${['available', 'maybe', 'unavailable'].map((s) => `<button class="brush" data-brush="${s}" role="radio"><i class="dot ${s}"></i>${STATUS_LABEL[s]}</button>`).join('')}
            <button class="brush" data-brush="clear" role="radio"><i class="dot clear"></i>Eintrag löschen</button>
            <input class="input" id="brush-note" placeholder="Notiz zum Eintrag (optional)" maxlength="200" style="height:40px;flex:1;min-width:180px">
          </div>
          <div class="cal-grid" id="grid"></div>
          <div class="legend">
            <span><i class="dot available"></i>Verfügbar</span><span><i class="dot maybe"></i>Noch unsicher</span><span><i class="dot unavailable"></i>Nicht verfügbar</span>
            <span><i class="hatch"></i>↻ aus Wiederholung (automatisch)</span><span>Volle Fläche = manueller Eintrag</span>
          </div>
        </div>
        <aside>
          <div class="side-block">
            <h3>Wiederholungen</h3>
            <p class="muted" style="font-size:13px">z. B. jeden Donnerstag Training: einmal eintragen, alle Donnerstage im Zeitraum werden automatisch gesetzt. Einzelne Tage kannst du jederzeit im Kalender als Ausnahme ändern.</p>
            <div id="rules"></div>
            <button class="btn btn-sm" id="rule-new" style="margin-top:12px">${icons.plus} Neue Wiederholung</button>
            <form id="rule-form" class="stack hide" style="margin-top:18px;padding-top:18px;border-top:1px solid var(--line)">
              <div class="field"><span>Wochentage</span><div class="weekday-picks">${WEEKDAYS.map((d, i) => `<button type="button" class="chip" data-wd="${i + 1}" aria-pressed="false">${d}</button>`).join('')}</div></div>
              <label class="field"><span>Status</span><select class="select" name="status">${['unavailable', 'maybe', 'available'].map((s) => `<option value="${s}">${STATUS_LABEL[s]}</option>`).join('')}</select></label>
              <label class="field"><span>Rhythmus</span><select class="select" name="intervalWeeks"><option value="1">Jede Woche</option><option value="2">Alle 2 Wochen</option><option value="3">Alle 3 Wochen</option><option value="4">Alle 4 Wochen</option></select></label>
              <label class="field"><span>Ab</span><input class="input" type="date" name="startDate" required></label>
              <div class="field"><span>Bis</span>
                <label class="check"><input type="radio" name="endMode" value="open" checked> Bis auf Widerruf</label>
                <label class="check"><input type="radio" name="endMode" value="date"> Bis zu einem Datum</label>
                <input class="input hide" type="date" name="endDate">
              </div>
              <label class="field"><span>Notiz (optional)</span><input class="input" name="note" maxlength="200" placeholder="z. B. Training"></label>
              <div class="form-error"></div>
              <div class="row"><button class="btn btn-primary btn-sm" type="submit">Speichern</button><button class="btn btn-sm btn-ghost" type="button" data-cancel>Abbrechen</button></div>
            </form>
          </div>
          <div class="side-block">
            <h3>Meine Einträge</h3>
            <p class="muted" style="font-size:13px">Kommende manuelle Einträge.</p>
            <div id="entries"></div>
          </div>
        </aside>
      </div>
    </div>
  </section>`;
footer();

const grid = $('#grid');

function range() {
  const c = new Date(st.cursor);
  if (st.view === 'week') {
    const start = new Date(c); start.setDate(c.getDate() - ((c.getDay() + 6) % 7));
    const end = new Date(start); end.setDate(start.getDate() + 6);
    return { start, end, monthStart: null };
  }
  const first = new Date(c.getFullYear(), c.getMonth(), 1);
  const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const last = new Date(c.getFullYear(), c.getMonth() + 1, 0);
  const end = new Date(last); end.setDate(last.getDate() + (6 - ((last.getDay() + 6) % 7)));
  return { start, end, monthStart: first };
}

async function load() {
  const { start, end } = range();
  const data = await api(`/calendar?from=${isoDate(start)}&to=${isoDate(end)}`);
  st.days = data.days;
  st.rules = data.rules;
  draw();
  drawRules();
}

function draw() {
  const { start, end, monthStart } = range();
  $('.cal-title').textContent = st.view === 'month'
    ? st.cursor.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
    : `${fmtDate(isoDate(start), { day: '2-digit', month: 'short' })} – ${fmtDate(isoDate(end), { day: '2-digit', month: 'short', year: 'numeric' })}`;
  const pick = $('#pick');
  pick.type = st.view === 'month' ? 'month' : 'date';
  pick.value = st.view === 'month' ? isoDate(st.cursor).slice(0, 7) : isoDate(st.cursor);
  $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === st.view)));
  $$('[data-brush]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.brush === st.brush)); b.setAttribute('aria-checked', String(b.dataset.brush === st.brush)); });
  grid.classList.toggle('cal-week', st.view === 'week');
  let html = WEEKDAYS.map((d) => `<div class="cal-dow">${d}</div>`).join('');
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const iso = isoDate(d);
    const e = st.days[iso];
    const out = monthStart && d.getMonth() !== monthStart.getMonth();
    const cls = ['cal-day', out && 'out', iso < today && 'past', iso === today && 'today', e && `s-${e.status}`, e && `src-${e.source}`].filter(Boolean).join(' ');
    const label = st.view === 'week' ? `${WEEKDAYS_LONG[(d.getDay() + 6) % 7]}, ${d.getDate()}. ${d.toLocaleDateString('de-DE', { month: 'short' })}` : d.getDate();
    html += `<button class="${cls}" data-date="${iso}" aria-label="${fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })}: ${e ? STATUS_LABEL[e.status] : 'keine Angabe'}">
      <span class="d">${label}</span>
      ${e?.source === 'recurring' ? '<span class="rec" title="Automatisch aus Wiederholung">↻</span>' : ''}
      ${e ? `<span class="st"><i class="dot ${e.status}"></i><span>${STATUS_LABEL[e.status]}</span></span>` : ''}
      ${e?.note && st.view === 'week' ? `<span class="muted" style="font-size:12px">${esc(e.note)}</span>` : ''}
    </button>`;
  }
  grid.innerHTML = html;
}

/* Malen: Klick oder Ziehen über mehrere Tage */
let painting = null;
grid.addEventListener('pointerdown', (e) => {
  const day = e.target.closest('[data-date]');
  if (!day) return;
  e.preventDefault();
  painting = new Set([day.dataset.date]);
  day.classList.add('sel');
  grid.setPointerCapture?.(e.pointerId);
});
grid.addEventListener('pointermove', (e) => {
  if (!painting) return;
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-date]');
  if (el && !painting.has(el.dataset.date)) { painting.add(el.dataset.date); el.classList.add('sel'); }
});
const finish = async () => {
  if (!painting) return;
  const dates = [...painting];
  painting = null;
  let status = st.brush;
  if (dates.length === 1 && status !== 'clear') {
    const cur = st.days[dates[0]];
    if (cur?.source === 'manual' && cur.status === status) status = 'clear'; // erneutes Tippen entfernt den Eintrag
  }
  try {
    await api('/calendar/days', { method: 'PUT', body: { dates, status, note: $('#brush-note').value } });
    await load();
    loadEntries();
  } catch (err) { toast(err.message, 'err'); draw(); }
};
grid.addEventListener('pointerup', finish);
grid.addEventListener('pointercancel', () => { painting = null; draw(); });
grid.addEventListener('keydown', (e) => {
  const day = e.target.closest('[data-date]');
  if (day && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); painting = new Set([day.dataset.date]); finish(); }
});

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-brush]');
  if (b) { st.brush = b.dataset.brush; draw(); }
  const v = e.target.closest('[data-view]');
  if (v) { st.view = v.dataset.view; load(); }
  const n = e.target.closest('[data-nav]');
  if (n) {
    const dir = Number(n.dataset.nav);
    if (dir === 0) st.cursor = new Date();
    else if (st.view === 'month') st.cursor = new Date(st.cursor.getFullYear(), st.cursor.getMonth() + dir, 1);
    else st.cursor = new Date(st.cursor.getFullYear(), st.cursor.getMonth(), st.cursor.getDate() + 7 * dir);
    load();
  }
});
$('#pick').addEventListener('change', (e) => {
  const v = e.target.value;
  if (!v) return;
  st.cursor = new Date((v.length === 7 ? v + '-01' : v) + 'T12:00:00');
  load();
});

/* ---------- Wiederholungen ---------- */
const form = $('#rule-form');
const describe = (r) => {
  const days = r.weekdays.map((d) => WEEKDAYS[d - 1]).join(', ');
  const every = r.interval_weeks > 1 ? `alle ${r.interval_weeks} Wochen` : 'jede Woche';
  const until = r.end_date ? `bis ${fmtDate(r.end_date, { day: '2-digit', month: '2-digit', year: 'numeric' })}` : 'bis auf Widerruf';
  return `${days} · ${every} · ab ${fmtDate(r.start_date, { day: '2-digit', month: '2-digit', year: 'numeric' })} ${until}`;
};
function drawRules() {
  $('#rules').innerHTML = st.rules.length ? st.rules.map((r) => `
    <div class="rule-item">
      <div class="top"><span class="row" style="gap:8px"><i class="dot ${r.status}"></i><b style="font-weight:500">${STATUS_LABEL[r.status]}</b></span>
        <span class="row" style="gap:4px"><button class="btn btn-sm btn-ghost" data-edit="${r.id}">Bearbeiten</button><button class="btn btn-sm btn-ghost" data-delrule="${r.id}">Löschen</button></span></div>
      <span class="muted" style="font-size:13px">↻ ${esc(describe(r))}</span>
      ${r.note ? `<span style="font-size:13px">${esc(r.note)}</span>` : ''}
    </div>`).join('') : '<p class="muted" style="font-size:13px;margin:14px 0 0">Noch keine Wiederholungen.</p>';
}
function openForm(rule) {
  st.editing = rule?.id ?? null;
  form.classList.remove('hide');
  $$('[data-wd]', form).forEach((c) => c.setAttribute('aria-pressed', String(!!rule?.weekdays.includes(Number(c.dataset.wd)))));
  form.status.value = rule?.status || 'unavailable';
  form.intervalWeeks.value = rule?.interval_weeks || 1;
  form.startDate.value = rule?.start_date || today;
  form.endMode.value = rule?.end_date ? 'date' : 'open';
  form.endDate.value = rule?.end_date || '';
  form.endDate.classList.toggle('hide', !rule?.end_date);
  form.note.value = rule?.note || '';
  $('.form-error', form).textContent = '';
}
$('#rule-new').addEventListener('click', () => openForm(null));
form.addEventListener('click', (e) => {
  const wd = e.target.closest('[data-wd]');
  if (wd) wd.setAttribute('aria-pressed', String(wd.getAttribute('aria-pressed') !== 'true'));
  if (e.target.closest('[data-cancel]')) form.classList.add('hide');
});
form.addEventListener('change', (e) => { if (e.target.name === 'endMode') form.endDate.classList.toggle('hide', form.endMode.value !== 'date'); });
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    weekdays: $$('[data-wd][aria-pressed="true"]', form).map((c) => Number(c.dataset.wd)),
    status: form.status.value,
    intervalWeeks: Number(form.intervalWeeks.value),
    startDate: form.startDate.value,
    endDate: form.endMode.value === 'date' ? form.endDate.value : null,
    note: form.note.value,
  };
  try {
    if (st.editing) await api(`/calendar/rules/${st.editing}`, { method: 'PUT', body });
    else await api('/calendar/rules', { method: 'POST', body });
    form.classList.add('hide');
    toast(st.editing ? 'Wiederholung aktualisiert. Alle künftigen Termine wurden angepasst.' : 'Wiederholung gespeichert.');
    await load();
  } catch (err) { $('.form-error', form).textContent = err.message; }
});
$('#rules').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]');
  if (ed) openForm(st.rules.find((r) => r.id === Number(ed.dataset.edit)));
  const del = e.target.closest('[data-delrule]');
  if (del && confirm('Diese Wiederholung löschen? Die automatisch gesetzten Tage verschwinden, deine manuellen Einträge bleiben.')) {
    await api(`/calendar/rules/${del.dataset.delrule}`, { method: 'DELETE' });
    await load();
  }
});

/* ---------- Eigene Einträge ---------- */
async function loadEntries() {
  const { entries } = await api('/calendar/entries');
  $('#entries').innerHTML = entries.length ? entries.slice(0, 60).map((e) => `
    <div class="rule-item"><div class="top">
      <span class="row" style="gap:10px"><i class="dot ${e.status}"></i><span>${fmtDate(e.date, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })}</span></span>
      <button class="btn btn-sm btn-ghost" data-clear="${e.date}">Löschen</button></div>
      <span class="muted" style="font-size:12px">${STATUS_LABEL[e.status]}${e.note ? ' · ' + esc(e.note) : ''}</span>
    </div>`).join('') : '<p class="muted" style="font-size:13px;margin:14px 0 0">Keine kommenden Einträge.</p>';
}
$('#entries').addEventListener('click', async (e) => {
  const c = e.target.closest('[data-clear]');
  if (!c) return;
  await api('/calendar/days', { method: 'PUT', body: { dates: [c.dataset.clear], status: 'clear' } });
  await load();
  loadEntries();
});

await load();
loadEntries();
}
