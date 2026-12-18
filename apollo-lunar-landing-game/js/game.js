import {step, abort, hoverSeconds, LIMITS, touchdownFault, LANDERS} from './lm.js';
import {SITES, TIERS, makeWorld, seedOf, randomSite} from './sites.js';
export const LAUNCH = '2026-10-14';
export function londonKey(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(date).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export const dayNumber = key => Math.round((Date.parse(key + 'T12:00:00Z') - Date.parse(LAUNCH + 'T12:00:00Z')) / 864e5) + 1;
export const CLASSIC_PHYS = {gravity: 1, thrust: 1, fuel: 1, infinite: false, rcs: 1, wind: 0, hull: 'normal', boulders: 'normal'};
export const MODES = {
  classic: {id: 'classic', name: 'Classic mission', blurb: 'I fly the historical sites and keep the records.'},
  sandbox: {id: 'sandbox', name: 'Free fly', blurb: 'I lift off again after a safe landing and look around.'},
  hopper: {id: 'hopper', name: 'Pad hopper', blurb: 'I chain landings and count the streak.'},
  lowfuel: {id: 'lowfuel', name: 'Low fuel', blurb: 'I fly on a short tank with a strict touchdown.'},
};
const clampNum = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export function clampSetup(setup) {
  const mode = MODES[setup?.mode] ? setup.mode : 'classic';
  const lander = LANDERS[setup?.lander] ? setup.lander : 'apollo';
  const p = setup?.phys || {};
  const hull = ['strict', 'normal', 'forgiving', 'indestructible'].includes(p.hull) ? p.hull : 'normal';
  const boulders = ['off', 'light', 'normal', 'heavy'].includes(p.boulders) ? p.boulders : 'normal';
  return {
    mode, lander, random: !!setup?.random,
    phys: {
      gravity: clampNum(p.gravity, 1, 0.2, 6), thrust: clampNum(p.thrust, 1, 0.5, 3), fuel: clampNum(p.fuel, 1, 0.4, 3),
      infinite: !!p.infinite, rcs: clampNum(p.rcs, 1, 0.5, 2.5), wind: clampNum(p.wind, 0, 0, 0.8), hull, boulders,
    },
  };
}
export function preset(mode) {
  const phys = {...CLASSIC_PHYS};
  if (mode === 'sandbox') phys.infinite = true;
  if (mode === 'lowfuel') { phys.fuel = 0.4; phys.hull = 'strict'; }
  return clampSetup({mode, lander: 'apollo', random: false, phys});
}
const near = (a, b) => Math.abs(a - b) < 1e-6;
export function mayRecordReach(setup) {
  if (!setup) return true;
  if ((setup.mode || 'classic') !== 'classic') return false;
  if ((setup.lander || 'apollo') !== 'apollo') return false;
  if (setup.random) return false;
  const p = {...CLASSIC_PHYS, ...(setup.phys || {})};
  return near(p.gravity, 1) && near(p.thrust, 1) && near(p.fuel, 1) && !p.infinite && near(p.rcs, 1) && near(p.wind, 0) && p.hull === 'normal' && p.boulders === 'normal';
}
export function recordReach(prev, ev, setup) {
  if (!mayRecordReach(setup)) {
    const next = {marks: Array.isArray(prev?.marks) ? prev.marks.slice() : [], soft: Number.isFinite(prev?.soft) ? prev.soft : null, far: Number.isFinite(prev?.far) ? prev.far : null};
    return {next, softNew: false, farNew: false, marked: null, again: null, skipped: true};
  }
  return {...foldReach(prev, ev), skipped: false};
}
export function maySaveHopper(setup) {
  if (!setup || setup.mode !== 'hopper') return false;
  const p = setup.phys || {};
  return !p.infinite && p.hull !== 'indestructible' && (p.gravity ?? 1) >= 1;
}
export function maySaveLow(setup) {
  if (!setup || setup.mode !== 'lowfuel') return false;
  const p = setup.phys || {};
  return !p.infinite && p.hull === 'strict' && (p.fuel ?? 1) <= 0.4 && (p.gravity ?? 1) >= 1 && (p.thrust ?? 1) <= 1;
}
export function noteLanding(run, pad) {
  const prev = run && Array.isArray(run.pads) ? run : {pads: [], streak: 0};
  if (!pad) return {run: prev, refuel: false, fresh: false};
  if (prev.pads.includes(pad.id)) return {run: prev, refuel: false, fresh: false};
  const pads = prev.pads.concat(pad.id);
  return {run: {pads, streak: pads.length}, refuel: true, fresh: true};
}
export function refuel(s, fraction = 0.6) {
  const tank = s.tank || s.fuel;
  return {...s, tank, fuel: Math.min(tank, s.fuel + tank * fraction)};
}
export function makeLanding({key = londonKey(), seed = null, tier = 'commander', site = null, setup = null} = {}) {
  const use = clampSetup(setup || preset('classic'));
  const n = dayNumber(key), sd = seed === null ? seedOf(`apollo:v2:${key}`) : seed >>> 0;
  let s = site ? SITES.find(x => x.id === site) : SITES[seed === null ? ((n % SITES.length) + SITES.length) % SITES.length : sd % SITES.length];
  if (use.random) s = randomSite(sd);
  const world = makeWorld(s, sd, tier, {density: use.phys.boulders, mode: use.mode});
  const lander = LANDERS[use.lander] || LANDERS.apollo;
  world.lander = lander; world.phys = use.phys; world.mode = use.mode;
  const fuel = Math.round(world.start.fuel * lander.fuel * use.phys.fuel);
  const rcs = Math.round(world.start.rcs * lander.rcsFuel);
  world.start = {...world.start, fuel, tank: fuel, rcs, rcsFull: rcs};
  return {key, practice: seed !== null, number: n, tier, world, setup: use};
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
export const SETUP_KEY = 'apollo:setup';
export const HOPPER_KEY = 'apollo:hopper';
export const LOW_KEY = 'apollo:lowfuel';
export function padUnder(world, x) {
  if (!world?.pads) return null;
  for (const p of world.pads) if (Math.abs(x - p.x) <= p.land) return p;
  return null;
}
export function padHere(world, x) {
  const far = padUnder(world, x);
  if (far) return far;
  if (world && Number.isFinite(world.target) && Math.abs(x - world.target) <= 40) return {id: `${world.site?.id || 'site'}:target`, x: world.target, land: 40, name: 'Target', caption: 'The main pad.'};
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
