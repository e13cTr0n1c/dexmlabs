// Flight 16: catch the booster, then the ship, one score. Wind and the start come from the UTC date,
// so everyone flies the same one that day. The line about the date switches after 22 December 2026.
// Plain facts only. The vehicles are the game's own.
import {seedFor, rng} from './daily.js';
import {level} from './levels.js';

export const FLIGHT16_URL = 'https://dexmlabs.app/booster-landing-game/?mode=flight16';
export const FLIGHT16_SHARE_URL = 'dexmlabs.app/booster-landing-game/?mode=flight16';
// The 22 December line stays through that UTC day. From 23 December it drops "today".
export const FLIGHT16_LINE_UNTIL = '2026-12-22';
// Window opens 21:00 UTC on 20 December 2026, which is 9pm UK time (GMT).
export const FLIGHT16_OPEN = Date.parse('2026-12-20T21:00:00Z');
const PLANNED = 'Booster 23 was caught on 21 Dec. Ship 43\'s tower catch is due around 7:46pm GMT today (22 Dec). Now you try the ship.';
const LATER = 'Booster 23 was caught on 21 Dec. The double catch is still here to fly. Now you try the ship.';
const BOTH_BONUS = 0.25;

export function utcDate(now = new Date()) { return now.toISOString().slice(0, 10); }

export function flight16Line(now = new Date()) { return utcDate(now) <= FLIGHT16_LINE_UNTIL ? PLANNED : LATER; }

export function flight16Countdown(now = new Date()) {
  if (utcDate(now) > FLIGHT16_LINE_UNTIL) return '';
  const ms = FLIGHT16_OPEN - now.getTime();
  if (ms <= 0) return '';
  const s = Math.ceil(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, sec = s % 60;
  const clock = `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return d > 0 ? `Window opens in ${d}d ${clock}` : `Window opens in ${clock}`;
}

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

export function flight16Meta(now = new Date()) {
  const live = utcDate(now) <= FLIGHT16_LINE_UNTIL;
  const when = live ? PLANNED : LATER;
  const description = `${when} Catch the booster with the tower arms, then the ship: a bigger, slower body that flips and burns before you catch it too. One Flight 16 score. Fan-made. Not affiliated with SpaceX.`;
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

export function applyFlight16Head(doc = document, now = new Date()) {
  const m = flight16Meta(now);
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
