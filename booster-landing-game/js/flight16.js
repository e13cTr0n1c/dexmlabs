// Flight 16: catch the booster, then the ship, one score. Wind and the start come from the UTC date,
// so everyone flies the same one that day.
// Plain facts only. The vehicles are the game's own.
import {seedFor, rng} from './daily.js';
import {level} from './levels.js';

export const FLIGHT16_URL = 'https://dexmlabs.app/booster-landing-game/?mode=flight16';
export const FLIGHT16_SHARE_URL = 'dexmlabs.app/booster-landing-game/?mode=flight16';
const LINE = 'Flight 16 launched on 21 December 2026. The tower caught the booster that day and the ship the next. Now try both yourself.';
const BOTH_BONUS = 0.25;

export function utcDate(now = new Date()) { return now.toISOString().slice(0, 10); }

export function flight16Line() { return LINE; }

// One plan per UTC date. Modest wind so a careful pilot can still catch both stages.
export function flight16Plan(date = utcDate()) {
  const seed = seedFor(date, 'flight16'), r = rng(seed), u = (a, b) => a + (b - a) * r();
  const booster = level('catch-calm'), ship = level('ship-catch'), skies = ['day', 'dawn', 'dusk'];
  const wind = (base, gust, turb) => ({base: +u(-base, base).toFixed(1), gust: +u(gust[0], gust[1]).toFixed(1), turb: +u(0, turb).toFixed(2)});
  const sky = () => skies[Math.floor(r() * skies.length)];
  return {date, seed, stages: [
    {...booster, id: 'flight16-booster', mission: 'shipcatch', name: 'Booster', blurb: 'Catch it with the tower arms. A miss still lets you try the ship.',
      sky: sky(), wind: wind(2.5, [0.8, 2.2], 0.25), start: {...booster.start, x: Math.round(booster.start.x + u(-30, 40)), jitter: 0}},
    {...ship, id: 'flight16-ship', mission: 'shipcatch', vehicle: 'ship16', name: 'Ship', blurb: 'Bigger and slower. It falls flat, then flips and burns before the catch.',
      sky: sky(), wind: wind(1.5, [0.6, 1.8], 0.15), mult: 3, start: {...ship.start, x: Math.round(ship.start.x + u(-40, 40)), jitter: 0}}
  ]};
}

// Each catch already scores speed, attitude, drift, centre and fuel. Both caught adds 25%.
// A missed booster scores 0 and the ship still counts, so the flight scores lower than catching both.
export function flight16Score(booster, ship) {
  const b = booster?.caught ? Math.max(0, Math.round(booster.score || 0)) : 0;
  const s = ship?.caught ? Math.max(0, Math.round(ship.score || 0)) : 0;
  const both = !!(booster?.caught && ship?.caught);
  const total = both ? Math.round((b + s) * (1 + BOTH_BONUS)) : b + s;
  return {booster: b, ship: s, both, total};
}

export function flight16Share({boosterCaught, shipCaught, score}) {
  const head = boosterCaught && shipCaught ? 'Caught both' : boosterCaught ? 'Caught the booster' : shipCaught ? 'Caught the ship' : 'Missed both';
  const marks = (boosterCaught ? '🟩' : '🟥') + (shipCaught ? '🟩' : '🟥');
  const n = Math.round(score || 0).toLocaleString('en-GB');
  return `${head}. Flight 16 score: ${n}. ${marks} ${FLIGHT16_SHARE_URL}`;
}

export function flight16Meta() {
  const description = `${LINE} Catch the booster with the tower arms, then the ship: a bigger, slower body that flips and burns before you catch it too. One Flight 16 score. Fan-made. Not affiliated with SpaceX.`;
  return {title: 'Flight 16: double catch / Booster Landing Game / DEXM Labs', description, url: FLIGHT16_URL};
}

const HEAD = [
  ['meta[name="description"]', 'content'],
  ['meta[property="og:title"]', 'content'],
  ['meta[property="og:description"]', 'content'],
  ['meta[property="og:url"]', 'content'],
  ['meta[name="twitter:title"]', 'content'],
  ['meta[name="twitter:description"]', 'content'],
  ['link[rel="canonical"]', 'href']
];

export function applyFlight16Head(doc = document) {
  const m = flight16Meta();
  if (!doc.documentElement.dataset.flight16Snap) {
    doc.documentElement.dataset.flight16Snap = '1';
    doc.documentElement.dataset.flight16Title = doc.title;
    for (const [sel, attr] of HEAD) { const el = doc.querySelector(sel); if (el) el.dataset.flight16Was = el.getAttribute(attr) || ''; }
  }
  doc.title = m.title;
  const set = (sel, attr, val) => { const el = doc.querySelector(sel); if (el) el.setAttribute(attr, val); };
  set('meta[name="description"]', 'content', m.description);
  set('meta[property="og:title"]', 'content', m.title);
  set('meta[property="og:description"]', 'content', m.description);
  set('meta[property="og:url"]', 'content', m.url);
  set('meta[name="twitter:title"]', 'content', m.title);
  set('meta[name="twitter:description"]', 'content', m.description);
  set('link[rel="canonical"]', 'href', m.url);
}

export function restoreFlight16Head(doc = document) {
  if (!doc.documentElement.dataset.flight16Snap) return;
  doc.title = doc.documentElement.dataset.flight16Title || doc.title;
  for (const [sel, attr] of HEAD) { const el = doc.querySelector(sel); if (el && 'flight16Was' in el.dataset) el.setAttribute(attr, el.dataset.flight16Was); }
}

// Web Share where the browser offers it, otherwise the clipboard, otherwise the caller shows the text.
export async function deliverShare(text, nav = globalThis.navigator) {
  if (nav && typeof nav.share === 'function') {
    try { await nav.share({text}); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  try { if (nav?.clipboard?.writeText) { await nav.clipboard.writeText(text); return 'copied'; } }
  catch { /* fall through */ }
  return 'shown';
}
