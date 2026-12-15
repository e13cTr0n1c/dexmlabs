// Jezero crater, composed for the flight. The named places are real.
// Distances and the shape of the ground are drawn for play, not taken from a survey.
// x is metres across the floor, positive towards the delta and Valinor Hills. y is metres up.

export const SITES = [
  { id: 'field', x: 0, r: 80, flat: 48, see: 40, name: 'Wright Brothers Field', line: 'Wright Brothers Field. The first flight hovered here on 19 April 2021.' },
  { id: 'butler', x: 165, r: 72, flat: 36, see: 20, name: 'Octavia E. Butler Landing', line: 'Octavia E. Butler Landing. Perseverance set down on 18 February 2021.' },
  { id: 'chute', x: 360, r: 68, flat: 32, see: 18, name: 'Backshell', line: 'The parachute and the backshell, on the crater floor.' },
  { id: 'seitah', x: 1720, r: 110, flat: 40, see: 18, name: 'Séítah', line: 'Séítah. Dunes the rover went around, and the helicopter crossed.' },
  { id: 'delta', x: 3520, r: 120, flat: 44, see: 20, name: 'Delta front', line: 'The front of the delta. A river ran into a lake here, long ago.' },
  { id: 'forks', x: 4860, r: 100, flat: 42, see: 18, name: 'Three Forks', line: 'Three Forks, where the rover left a backup set of sample tubes.' },
  { id: 'valinor', x: 7380, r: 140, flat: 26, see: 16, name: 'Valinor Hills', line: 'Valinor Hills. The last flight ended on ripples like these, on 18 January 2024.' },
];

export const SPAN = { min: -2500, max: 8700 };

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function band(x, a, b, edge) {
  return smoothstep(a, a + edge, x) * (1 - smoothstep(b - edge, b, x));
}
function gauss(x, c, s) {
  const d = (x - c) / s;
  return Math.exp(-0.5 * d * d);
}
function hash(n) {
  let x = Math.imul(n | 0, 0x6d2b79f5);
  x = Math.imul(x ^ (x >>> 15), 1 | x);
  x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

export function raw(x) {
  let y = 3.1 * Math.sin(x * 0.018) + 1.35 * Math.sin(x * 0.047 + 0.8) + 0.45 * Math.sin(x * 0.013 + 1.2);
  y += gauss(x, 1040, 42) * 12;
  y += band(x, 1200, 2500, 100) * 3.4 * Math.sin(x * 0.11) * (0.62 + 0.38 * Math.sin(x * 0.034));
  y += smoothstep(3040, 3340, x) * 40;
  y += smoothstep(3980, 4360, x) * 11;
  y += smoothstep(5280, 6200, x) * -9;
  y += band(x, 6500, 8100, 140) * 3.2 * Math.sin(x * 0.09);
  y -= gauss(x, -1080, 280) * 4.4;
  y += (1 - smoothstep(-2350, -1600, x)) * 54;
  y += smoothstep(8000, 8700, x) * 48;
  return y;
}

for (const s of SITES) s.y0 = raw(s.x);

export function ground(x) {
  let y = raw(x);
  for (let i = 0; i < SITES.length; i++) {
    const s = SITES[i];
    const d = (x - s.x) / s.flat;
    if (d < -3.1 || d > 3.1) continue;
    const k = Math.exp(-0.5 * d * d);
    y = y * (1 - k) + s.y0 * k;
  }
  return y;
}

export function slope(x) {
  const d = 0.9;
  return Math.atan2(ground(x + d) - ground(x - d), d * 2);
}

// A rock in this 18 m cell, in metres, or 0. Pads stay clear.
export function rock(x) {
  for (let i = 0; i < SITES.length; i++) {
    if (Math.abs(x - SITES[i].x) < SITES[i].flat * 2.1) return 0;
  }
  const cell = Math.round(x / 18);
  const h = hash(cell);
  if (h < 0.94) return 0;
  return 0.18 + (h - 0.94) * 3.4;
}

export function siteNear(x, alt) {
  let found = null;
  for (let i = 0; i < SITES.length; i++) {
    const s = SITES[i];
    if (Math.abs(x - s.x) <= s.r && alt <= s.see) found = s;
  }
  return found;
}
