import {step, abort, hoverSeconds, LIMITS, touchdownFault} from './lm.js';
import {SITES, TIERS, makeWorld, seedOf} from './sites.js';
export const LAUNCH = '2026-10-14';
export function londonKey(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(date).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export const dayNumber = key => Math.round((Date.parse(key + 'T12:00:00Z') - Date.parse(LAUNCH + 'T12:00:00Z')) / 864e5) + 1;
export function makeLanding({key = londonKey(), seed = null, tier = 'commander', site = null} = {}) {
  const n = dayNumber(key), sd = seed === null ? seedOf(`apollo:v2:${key}`) : seed >>> 0;
  const s = site ? SITES.find(x => x.id === site) : SITES[seed === null ? ((n % SITES.length) + SITES.length) % SITES.length : sd % SITES.length];
  return {key, practice: seed !== null, number: n, tier, world: makeWorld(s, sd, tier)};
}
export const precision = d => d <= 30 ? 3 : d <= 100 ? 2 : 1;
export function score(s, tier = 'commander') {
  if (!s.done || !s.landed) return 0;
  const t = s.touch, soft = 300 * (1 - t.vy / LIMITS.down), level = 100 * (1 - t.angle / LIMITS.tilt) + 100 * (1 - t.vx / LIMITS.side), fuel = 4 * hoverSeconds(s);
  return Math.round((300 + soft + level + fuel) * precision(t.dist) * TIERS[tier].mult);
}
const cell = (ok, good) => ok ? (good ? '🟩' : '🟨') : '🟥';
export function grid(s, alarmsOk = true) {
  if (s.safe) return '⬜⬜⬜⬜⬜';
  const t = s.touch || {vy: 99, vx: 99, dist: 9999, angle: 1};
  return [cell(s.landed, s.landed), cell(t.vy <= LIMITS.down, t.vy <= 1.2), cell(t.dist <= 100, t.dist <= 30), cell(s.fuel > 0, hoverSeconds(s) > 20), cell(alarmsOk, alarmsOk)].join('');
}
export function shareText(s, label, tier, site, alarmsOk) {
  return `Apollo landing ${label} ${TIERS[tier].name}, ${site.name}\n${s.landed ? `Landed, ${score(s, tier)} points` : s.safe ? 'Aborted, crew safe' : 'Crashed'}\n${grid(s, alarmsOk)}\nhttps://dexmlabs.app/apollo-lunar-landing-game/`;
}
export function streak(history) {
  const keys = Object.keys(history).sort(); let run = 0, best = 0, prev = null;
  for (const k of keys) { run = history[k] > 0 ? (prev && Date.parse(k) - Date.parse(prev) === 864e5 ? run + 1 : 1) : 0; best = Math.max(best, run); prev = k; }
  const last = keys.at(-1), ok = last === londonKey() || last === londonKey(new Date(Date.now() - 864e5));
  return {played: keys.length, streak: ok ? run : 0, best};
}
export const REACH_KEY = 'apollo:reaches';
export function padUnder(world, x) {
  if (!world?.pads) return null;
  for (const p of world.pads) if (Math.abs(x - p.x) <= p.land) return p;
  return null;
}
// Records live beside apollo:stats so an older save, with history and best, still loads.
export function foldReach(prev, ev = {}) {
  const marks = Array.isArray(prev?.marks) ? prev.marks.filter(m => typeof m === 'string') : [];
  const soft = Number.isFinite(prev?.soft) ? prev.soft : null;
  const far = Number.isFinite(prev?.far) ? prev.far : null;
  const next = {marks: marks.slice(), soft, far};
  const out = {next, softNew: false, farNew: false, marked: null, again: null};
  if (Number.isFinite(ev.far) && ev.far > 0 && (far === null || ev.far > far + 0.5)) {
    next.far = Math.round(ev.far); out.farNew = far !== null;
  }
  if (ev.landed && Number.isFinite(ev.vy) && ev.vy >= 0 && (soft === null || ev.vy < soft - 0.05)) {
    next.soft = Math.round(ev.vy * 10) / 10; out.softNew = soft !== null;
  }
  if (ev.landed && ev.pad) {
    if (!next.marks.includes(ev.pad.id)) { next.marks.push(ev.pad.id); out.marked = ev.pad; }
    else out.again = ev.pad;
  }
  return out;
}
export function reachLine(r) {
  if (!r) return '';
  const bits = [];
  if (Number.isFinite(r.soft)) bits.push(`Softest touchdown ${r.soft.toFixed(1)} m/s`);
  if (Number.isFinite(r.far)) bits.push(`Furthest from the start ${String(Math.round(r.far)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} m`);
  return bits.length ? `${bits.join('. ')}.` : '';
}
export {step, abort, touchdownFault, SITES, TIERS};
