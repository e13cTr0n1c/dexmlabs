// Apollo lunar module, last few hundred metres. SI units, x along track, y up, angle in radians (0 upright, + tilts thrust towards +x).
export const G = 1.62, THRUST = 45040, ISP = 311, G0 = 9.80665, DRY = 7300;
export const ASCENT = {mass: 4700, thrust: 15570};
export const DETENTS = [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 1];
export const RCS = {trans: 890, rate: 10 * Math.PI / 180, acc: 15 * Math.PI / 180, rotFlow: 0.5, transFlow: 0.4};
export const LIMITS = {down: 3, side: 1.2, tilt: 6 * Math.PI / 180, slope: 12 * Math.PI / 180, boulder: 0.6, attitude: 45 * Math.PI / 180, radarTilt: 30 * Math.PI / 180, legs: 4.7};
export const massFlow = th => th * THRUST / (ISP * G0);
export const hoverThrottle = m => m * G / THRUST;
export function hoverSeconds(s, craft) {
  if (!craft) return s.fuel / massFlow(hoverThrottle(DRY + s.fuel));
  if (craft.infinite) return Infinity;
  const mass = craft.mass + s.fuel;
  return s.fuel * ISP * G0 / (mass * craft.g);
}
export const detentUp = th => DETENTS.find(d => d > th + 1e-9) ?? th;
export const detentDown = th => [...DETENTS].reverse().find(d => d < th - 1e-9) ?? th;

// Four craft. Numbers are multipliers on the classic lunar module, except mass, thrust and legs, which are absolute.
// w and h on a boulder are the hit size. The drawn rock is larger, so the hit sits inside the silhouette.
export const LANDERS = {
  apollo: {id: 'apollo', name: 'Apollo LM', mass: DRY, thrust: THRUST, fuel: 1, rcs: 1, rcsFuel: 1, legs: LIMITS.legs, down: 1, side: 1, tilt: 1, blurb: 'Balanced thrust, fuel and legs.'},
  scout: {id: 'scout', name: 'Scout Hopper', mass: 3900, thrust: 32000, fuel: 0.48, rcs: 1.85, rcsFuel: 0.85, legs: 3.1, down: 1, side: 1, tilt: 1, blurb: 'Light and quick, with a small tank and narrow legs.'},
  cargo: {id: 'cargo', name: 'Heavy Cargo', mass: 11800, thrust: 54000, fuel: 1.85, rcs: 0.62, rcsFuel: 1.25, legs: 7.4, down: 1.45, side: 1.4, tilt: 1.35, blurb: 'Wide legs, a large tank, and a softer touchdown.'},
  booster: {id: 'booster', name: 'Tall Booster', mass: 8600, thrust: 68000, fuel: 1.05, rcs: 0.72, rcsFuel: 0.9, legs: 3.4, down: 0.9, side: 0.85, tilt: 0.62, blurb: 'Strong thrust on a tall stage. The legs fold out low.'},
};
export const HULL = {
  strict: {down: 0.65, side: 0.65, tilt: 0.6, slope: 0.75, boulder: 0.7},
  normal: {down: 1, side: 1, tilt: 1, slope: 1, boulder: 1},
  forgiving: {down: 1.7, side: 1.7, tilt: 1.8, slope: 1.5, boulder: 1.8},
};

const num = (v, d) => Number.isFinite(v) ? v : d;
export function readCraft(w) {
  const L = w?.lander || LANDERS.apollo;
  const p = w?.phys || {};
  return {
    mass: L.mass,
    thrust: L.thrust * num(p.thrust, 1),
    g: G * num(p.gravity, 1),
    infinite: !!p.infinite,
    rcs: L.rcs * num(p.rcs, 1),
    wind: num(p.wind, 0),
    hull: p.hull || 'normal',
    id: L.id,
  };
}
export function legSpan(w, half) {
  if (half != null) return half;
  return w?.lander?.legs || LIMITS.legs;
}
export function limitsFor(w) {
  const L = w?.lander || LANDERS.apollo;
  if (w?.phys?.hull === 'indestructible') return {indestructible: true, down: Infinity, side: Infinity, tilt: Infinity, slope: Infinity, boulder: Infinity, legs: L.legs};
  const hull = HULL[w?.phys?.hull] || HULL.normal;
  return {
    down: LIMITS.down * L.down * hull.down,
    side: LIMITS.side * L.side * hull.side,
    tilt: LIMITS.tilt * L.tilt * hull.tilt,
    slope: LIMITS.slope * hull.slope,
    boulder: LIMITS.boulder * hull.boulder,
    legs: L.legs,
  };
}

// Terrain lookups. A world has ground: Float32Array every 2 m from -W to W, boulders [{x, w, h}].
export function ground(w, x) { const i = (x + w.W) / 2, k = Math.max(0, Math.min(w.ground.length - 2, Math.floor(i))), f = Math.max(0, Math.min(1, i - k)); return w.ground[k] * (1 - f) + w.ground[k + 1] * f; }
export function boulderUnder(w, x, half) {
  const span = legSpan(w, half);
  let h = 0;
  for (const b of w.boulders) if (Math.abs(b.x - x) < b.w / 2 + span) h = Math.max(h, b.h);
  return h;
}
export const slopeAt = (w, x) => {
  const legs = legSpan(w);
  return Math.atan(Math.abs(ground(w, x + legs) - ground(w, x - legs)) / (2 * legs));
};
export const altitude = (w, s) => s.y - ground(w, s.x);

// Hit box is b.w by b.h. The silhouette is wider and taller, so a fair hit sits inside the rock you see.
export function boulderSilhouette(b) {
  const hw = b.w / 2, hh = b.h;
  const n = Math.abs(Math.sin((b.x || 0) * 12.9898));
  const peak = 1.16 + n * 0.08;
  return [
    {x: -hw * 1.22, y: 0},
    {x: -hw * 1.28, y: hh * 0.36},
    {x: -hw * 1.08, y: hh * 1.04},
    {x: -hw * 0.25, y: hh * peak},
    {x: hw * 0.45, y: hh * (peak - 0.04)},
    {x: hw * 1.08, y: hh * 1.02},
    {x: hw * 1.26, y: hh * 0.34},
    {x: hw * 1.2, y: 0},
  ];
}
export function pointInPoly(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / ((b.y - a.y) || 1e-9) + a.x) c = !c;
  }
  return c;
}

const deg = r => Math.max(1, Math.round(r * 180 / Math.PI));
// Why a touchdown at x with these speeds fails, or null if it's a landing.
export function touchdownFault(w, x, vy, vx, angle) {
  const lim = limitsFor(w);
  if (lim.indestructible) return null;
  if (vy > lim.down) return {k: 'hard', text: `Touched down at ${vy.toFixed(1)} m/s. The gear is built for ${fmt(lim.down)}.`};
  if (Math.abs(vx) > lim.side) return {k: 'side', text: `Sliding sideways at ${Math.abs(vx).toFixed(1)} m/s. The gear is built for ${fmt(lim.side)}.`};
  if (Math.abs(angle) > lim.tilt) return {k: 'tilt', text: `Tilted ${(Math.abs(angle) * 180 / Math.PI).toFixed(0)}° at contact. Keep it within ${deg(lim.tilt)}°.`};
  const sl = slopeAt(w, x); if (sl > lim.slope) return {k: 'slope', text: `The ground slopes ${(sl * 180 / Math.PI).toFixed(0)}°. The lander can stand on ${deg(lim.slope)}° at most.`};
  const b = boulderUnder(w, x); if (b > lim.boulder) return {k: 'boulder', text: `A boulder ${b.toFixed(1)} m high under the legs. More than ${fmt(lim.boulder)} m and the descent stage hits it.`};
  return null;
}
function fmt(n) { return Math.abs(n - Math.round(n)) < 1e-6 ? String(Math.round(n)) : String(Math.round(n * 10) / 10); }

// One step. input: {rot: -1|0|1, trans: -1|0|1}. Throttle is set on the state.
export function step(w, s0, input = {}, dt = 1 / 30) {
  const s = {...s0}; if (s.done) return s;
  const craft = readCraft(w);
  if (s.aborted) {
    const m = ASCENT.mass; s.angle += Math.max(-RCS.rate * 2 * dt, Math.min(RCS.rate * 2 * dt, -s.angle));
    s.vx += ASCENT.thrust / m * Math.sin(s.angle) * dt; s.vy += (ASCENT.thrust / m * Math.cos(s.angle) - craft.g) * dt;
  } else {
    const rate = RCS.rate * craft.rcs, acc = RCS.acc * craft.rcs;
    const want = (input.rot || 0) * rate; let a = 0;
    if ((s.rcs > 0 || craft.infinite) && Math.abs(want - s.omega) > 1e-6) { a = Math.sign(want - s.omega) * acc; if (!craft.infinite) s.rcs = Math.max(0, s.rcs - RCS.rotFlow * dt); }
    s.omega += a * dt; if (Math.abs(s.omega - want) < acc * dt) s.omega = (s.rcs > 0 || craft.infinite) ? want : s.omega;
    s.angle += s.omega * dt; if (Math.abs(s.angle) > LIMITS.attitude) { s.angle = Math.sign(s.angle) * LIMITS.attitude; s.omega = 0; s.limit = true; } else s.limit = false;
    const m = craft.mass + s.fuel, th = (s.fuel > 0 || craft.infinite) ? s.throttle : 0, F = th * craft.thrust;
    const tr = (s.rcs > 0 || craft.infinite) ? (input.trans || 0) * RCS.trans * craft.rcs : 0;
    if (tr && !craft.infinite) s.rcs = Math.max(0, s.rcs - RCS.transFlow * dt);
    s.vx += ((F * Math.sin(s.angle) + tr * Math.cos(s.angle)) / m + craft.wind) * dt;
    s.vy += ((F * Math.cos(s.angle) - tr * Math.sin(s.angle)) / m - craft.g) * dt;
    if (!craft.infinite) s.fuel = Math.max(0, s.fuel - th * craft.thrust / (ISP * G0) * dt);
  }
  s.x += s.vx * dt; s.y += s.vy * dt; s.t += dt;
  const lim = limitsFor(w);
  const rock = boulderUnder(w, s.x);
  const crush = lim.indestructible ? rock : (rock > lim.boulder ? rock : 0);
  const top = Math.max(ground(w, s.x), ground(w, s.x) + crush);
  const hop = w.mode === 'sandbox' || w.mode === 'hopper';
  if (s.y <= top) {
    const vy = -s.vy, vx = s.vx;
    if (hop && s.vy > 0.02 && !s.aborted) s.y = top;
    else if (s.aborted) {
      s.y = top; s.done = true; s.landed = false;
      s.fault = {k: 'abortcrash', text: 'The abort came too late. The ascent stage hit the surface.'};
      s.touch = {vy: Math.max(0, vy), vx: Math.abs(vx), angle: Math.abs(s.angle), dist: Math.abs(s.x - (w.target || 0))};
    } else if (hop) {
      s.y = top;
      const fault = lim.indestructible ? null : touchdownFault(w, s.x, Math.max(0, vy), vx, s.angle);
      if (!s.settled && fault) {
        s.done = true; s.landed = false; s.fault = fault;
        s.touch = {vy: Math.max(0, vy), vx: Math.abs(vx), angle: Math.abs(s.angle), dist: Math.abs(s.x - w.target)};
      } else {
        if (!s.settled) {
          s.settled = true; s.landed = true;
          s.touch = {vy: Math.max(0, vy), vx: Math.abs(vx), angle: Math.abs(s.angle), dist: Math.abs(s.x - w.target)};
        } else s.angle *= Math.max(0, 1 - 3 * dt);
        s.vy = 0; s.vx *= Math.max(0, 1 - 3 * dt); s.omega = 0;
      }
    } else {
      s.y = top; s.done = true;
      s.fault = touchdownFault(w, s.x, vy, vx, s.angle); s.landed = !s.fault;
      s.touch = {vy, vx: Math.abs(vx), angle: Math.abs(s.angle), dist: Math.abs(s.x - w.target)};
    }
  } else if (s.settled) s.settled = false;
  if (s.aborted && !s.done && s.vy > 0 && s.y - ground(w, s.x) > 60) { s.done = true; s.safe = true; s.landed = false; s.fault = {k: 'abort', text: 'Abort. The ascent stage climbed away and the crew is safe, but there was no landing.'}; }
  if (!s.done && (s.x < -w.W + 50 || s.x > w.W - 50)) { s.done = true; s.landed = false; s.fault = {k: 'range', text: 'You flew out of the landing area.'}; }
  return s;
}
export function abort(s) { return s.aborted || s.done ? s : {...s, aborted: true, omega: 0}; }

// RCS jets to draw for an input. A jet pushes the craft away from the side it fires on,
// so translating right fires the left jets, and rotating clockwise fires top left and bottom right.
// side: -1 left, 1 right (in the craft's frame); level: 'top' or 'bottom'.
export function rcsJets(input = {}) {
  const j = [], t = Math.sign(input.trans || 0), r = Math.sign(input.rot || 0);
  if (t) j.push({side: -t, level: 'top'}, {side: -t, level: 'bottom'});
  if (r) j.push({side: -r, level: 'top'}, {side: r, level: 'bottom'});
  return j;
}
