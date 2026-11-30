/**
 * Filmische Konzeptporträts (SVG) – Platzhalter, bis echte Schauspielerfotos oder
 * KI-generierte Porträts im Admin-Bereich hochgeladen werden.
 * Jede Figur bekommt Licht, Farbe und ein Motiv aus ihren Szenen.
 */
import { characterById } from './data/characters.js';

const HUES = {
  steel: { key: '#9fb4c8', rim: '#d9e4ee', shadow: '#0b0f14', accent: '#a3201d' },
  amber: { key: '#d9a35c', rim: '#f3d5a1', shadow: '#120c07', accent: '#b5652b' },
  ash: { key: '#bdb8b0', rim: '#f2efe9', shadow: '#0c0c0c', accent: '#6d6a66' },
  teal: { key: '#7fb5b0', rim: '#d6efe9', shadow: '#071110', accent: '#3f8f86' },
  red: { key: '#c4362c', rim: '#ff8a70', shadow: '#120505', accent: '#e14a36' },
  tungsten: { key: '#d48a3c', rim: '#ffc983', shadow: '#130a04', accent: '#a3201d' },
  clinic: { key: '#a9c9b8', rim: '#eefaf2', shadow: '#08100c', accent: '#5f8f78' },
  sodium: { key: '#c98b2c', rim: '#f5c063', shadow: '#110b03', accent: '#7a4a12' },
};

// Kopf-und-Schulter-Silhouette, Blickrichtung leicht nach rechts
const BUST = 'M210 110C170 110 142 142 142 190C142 228 156 262 176 282C182 288 184 298 182 310C179 326 160 336 128 346C84 360 56 386 46 430L36 560H384L374 430C364 386 336 360 292 346C260 336 241 326 238 310C236 298 238 288 244 282C264 262 278 228 278 190C278 142 250 110 210 110Z';
const HOOD = 'M206 96c-58 0-96 46-96 104 0 40 14 72 30 92 4 6 4 14-2 20-14 14-40 22-62 32-40 18-60 46-66 86L-2 560h420l-8-130c-6-40-28-68-66-86-22-10-48-18-62-32-6-6-6-14-2-20 16-20 30-52 30-92 0-58-46-104-104-104z';
const BUN = '<ellipse cx="252" cy="134" rx="28" ry="24"/>';

function motif(m, h, uid) {
  switch (m) {
    case 'mirror':
      return `<g opacity=".28" transform="translate(70 0)"><path d="${BUST}" fill="url(#rim-${uid})"/></g>
        <line x1="268" y1="0" x2="250" y2="560" stroke="${h.rim}" stroke-opacity=".35" stroke-width="1"/>
        <line x1="268" y1="0" x2="250" y2="560" stroke="${h.accent}" stroke-opacity=".5" stroke-width="1" transform="translate(3 0)"/>`;
    case 'bokeh':
      return [[70, 90, 34], [340, 70, 22], [320, 200, 40], [60, 260, 18], [370, 330, 26], [110, 160, 12]]
        .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${h.rim}" opacity=".13" filter="url(#blur8-${uid})"/>`).join('');
    case 'smoke':
      return `<g fill="none" stroke="${h.rim}" stroke-linecap="round" filter="url(#blur3-${uid})" opacity=".35">
        <path d="M300 520c-30-60 40-90 10-150s40-80 10-140 30-90 0-150" stroke-width="10"/>
        <path d="M330 540c-20-50 30-70 6-120s34-70 8-120" stroke-width="5" opacity=".6"/></g>`;
    case 'pulse':
      return `<path d="M0 470h120l14-30 16 60 18-90 16 60h216" fill="none" stroke="${h.rim}" stroke-opacity=".45" stroke-width="2"/>`;
    case 'headlights':
      return `<circle cx="70" cy="200" r="46" fill="${h.rim}" opacity=".22" filter="url(#blur8-${uid})"/>
        <circle cx="350" cy="200" r="46" fill="${h.rim}" opacity=".22" filter="url(#blur8-${uid})"/>
        <rect x="0" y="196" width="420" height="3" fill="${h.rim}" opacity=".18"/>`;
    case 'shoplight':
      return `<rect x="0" y="40" width="420" height="6" fill="${h.rim}" opacity=".25" filter="url(#blur3-${uid})"/>
        <rect x="0" y="70" width="420" height="3" fill="${h.rim}" opacity=".15"/>`;
    case 'record':
      return `<g fill="none" stroke="${h.rim}" opacity=".18">${[150, 120, 90, 60].map((r) => `<circle cx="360" cy="80" r="${r}"/>`).join('')}</g>`;
    case 'fall':
      return `<g stroke="${h.rim}" stroke-opacity=".3">${[60, 90, 340, 370].map((x, i) => `<line x1="${x}" y1="${40 + i * 30}" x2="${x}" y2="${180 + i * 30}"/>`).join('')}</g>`;
    case 'platform':
      return `<rect x="0" y="500" width="420" height="4" fill="${h.accent}" opacity=".6"/><rect x="0" y="30" width="420" height="2" fill="${h.rim}" opacity=".25"/>`;
    case 'masks':
      return `<g opacity=".35"><path d="${BUST}" transform="translate(-130 40) scale(.9)" fill="#000"/><path d="${BUST}" transform="translate(160 40) scale(.9)" fill="#000"/></g>`;
    case 'spot':
      return `<path d="M210 0L60 560h300z" fill="${h.rim}" opacity=".08"/>`;
    default:
      return '';
  }
}

export function portraitSvg(roleId, name = '') {
  const ch = characterById[roleId];
  const h = HUES[ch?.portrait?.hue] || HUES.ash;
  const m = ch?.portrait?.motif || 'spot';
  const uid = roleId.replace(/[^a-z0-9]/gi, '');
  const shape = m === 'hood' ? HOOD : BUST;
  const extra = ['riah', 'kellnerin'].includes(roleId) ? BUN : '';
  const label = String(name).replace(/[<&>"]/g, '');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 560" role="img" aria-label="Konzeptporträt ${label}">
  <defs>
    <radialGradient id="bg-${uid}" cx="70%" cy="30%" r="90%">
      <stop offset="0" stop-color="${h.key}" stop-opacity=".55"/>
      <stop offset=".45" stop-color="${h.key}" stop-opacity=".12"/>
      <stop offset="1" stop-color="${h.shadow}"/>
    </radialGradient>
    <linearGradient id="rim-${uid}" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0" stop-color="${h.rim}" stop-opacity=".9"/>
      <stop offset=".08" stop-color="${h.key}" stop-opacity=".35"/>
      <stop offset=".3" stop-color="#000" stop-opacity=".95"/>
      <stop offset="1" stop-color="#000"/>
    </linearGradient>
    <linearGradient id="fade-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset=".55" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity=".85"/>
    </linearGradient>
    <filter id="blur3-${uid}"><feGaussianBlur stdDeviation="3"/></filter>
    <filter id="blur8-${uid}"><feGaussianBlur stdDeviation="10"/></filter>
    <filter id="grain-${uid}" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="${uid.length * 7}" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .09 0"/>
    </filter>
  </defs>
  <rect width="420" height="560" fill="${h.shadow}"/>
  <rect width="420" height="560" fill="url(#bg-${uid})"/>
  ${motif(m, h, uid)}
  <g fill="url(#rim-${uid})">
    <path d="${shape}"/>${extra}
  </g>
  <rect width="420" height="560" fill="url(#fade-${uid})"/>
  <rect width="420" height="560" filter="url(#grain-${uid})"/>
</svg>`;
}
