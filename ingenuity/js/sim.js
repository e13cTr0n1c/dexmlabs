// Ingenuity in the last metres of a hop. Real figures, then the part that is tuned for play.
// Mass 1.8 kg. Gravity 3.72 m/s². Two coaxial rotors, 1.21 m across, above the body.
// The motors warmed by about a degree a second in air too thin to cool them.
// Longest flight 169.5 s. Highest flight 24 m. Fastest ground speed 10 m/s.
// Landing has to be slow and upright. Flight 72 ended when sideways speed met a ripple slope.

import { ground, rock, slope } from './world.js';

export const G = 3.72;
export const MASS = 1.8;
export const TWR = 1.75;
export const THRUST = MASS * G * TWR;
export const CEILING = 24;
export const HEAT_SECONDS = 168;
export const VMAX = 10;
export const LIMITS = {
  down: 1.55,
  side: 1.25,
  tilt: 10 * Math.PI / 180,
  slope: 8 * Math.PI / 180,
  rock: 0.22,
};

const MAX_TILT = 0.42;
const TILT_RATE = 0.95;
const COLL_RATE = 1.45;
const CLIMB = 0.78;
const RELEASE = 0.42;
const SPOOL = 2.35;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function groundEffect(alt) {
  if (alt > 2.5) return 1;
  const t = 1 - Math.max(0, alt) / 2.5;
  return 1 + 0.18 * t * t;
}

export function startState(x) {
  return {
    x, y: ground(x), vx: 0, vy: 0, angle: 0,
    collective: 0.16, rpm: 0.05, heat: 0, t: 0,
    mode: 'down', fault: '',
    touchVy: 0, touchVx: 0,
  };
}

// Mutates s. input: {lift, drop, level, pitching, lean, collective?, rpm?}. lean is -1..1 while pitching.
export function step(s, input = {}, dt = 1 / 60) {
  const lift = input.lift ? 1 : 0;
  const pitching = !!input.pitching;
  const lean = pitching ? clamp(+input.lean || 0, -1, 1) : 0;

  if (typeof input.collective === 'number') s.collective = input.collective;
  else {
    const target = s.mode !== 'fly'
      ? (lift ? CLIMB : 0.06)
      : (lift ? CLIMB : input.drop ? 0.08 : RELEASE);
    s.collective += clamp(target - s.collective, -COLL_RATE * dt, COLL_RATE * dt);
  }
  if (typeof input.rpm === 'number') s.rpm = input.rpm;
  else if (s.mode === 'wreck') s.rpm += (0 - s.rpm) * (1 - Math.exp(-1.4 * dt));
  else {
    const spin = s.mode === 'fly' || lift;
    const target = spin ? 1 : 0.04;
    s.rpm += (target - s.rpm) * (1 - Math.exp(-SPOOL * dt));
  }

  if (s.mode !== 'wreck') {
    const target = pitching ? lean * MAX_TILT : 0;
    const rate = pitching ? TILT_RATE : 1.25;
    s.angle += clamp(target - s.angle, -rate * dt, rate * dt);
    s.angle = clamp(s.angle, -MAX_TILT, MAX_TILT);
  }

  if (s.mode === 'wreck') {
    s.y = ground(s.x);
    s.vx = 0;
    s.vy = 0;
    s.t += dt;
    return s;
  }

  const alt = s.y - ground(s.x);
  const ceiling = smoothstep(16, CEILING, Math.max(0, alt));
  const hot = clamp((s.heat - 0.86) / 0.14, 0, 1);
  const mul = groundEffect(alt) * (1 - 0.42 * ceiling) * (1 - 0.72 * hot);
  const F = s.collective * Math.max(0, s.rpm) * THRUST * mul;
  const ay = F * Math.cos(s.angle) / MASS - G;
  const ax = F * Math.sin(s.angle) / MASS;

  if (s.mode !== 'fly') {
    s.y = ground(s.x);
    s.vx = 0;
    s.vy = 0;
    if (ay > 0.28 && s.rpm > 0.62) {
      s.mode = 'fly';
      s.vy = 0.18;
      s.fault = '';
    }
    s.t += dt;
    return s;
  }

  const drag = Math.abs(s.angle) < 0.1 ? 0.62 : 0.08;
  s.vx += (ax - s.vx * drag) * dt;
  const cushion = s.vy < 0 ? Math.max(0, Math.min(1, (4.2 - alt) / 4.2)) : 0;
  const vdamp = (s.vy < 0 ? 0.48 : 0.2) + cushion * 1.7;
  s.vy += (ay - s.vy * vdamp) * dt;
  if (s.vy > 2.1) s.vy = 2.1;
  s.vx += Math.sin(s.t * 0.27 + s.x * 0.006) * 0.05 * dt;
  s.vx = clamp(s.vx, -VMAX, VMAX);
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  const cap = ground(s.x) + CEILING + 0.3;
  if (s.y > cap) { s.y = cap; if (s.vy > 0) s.vy = 0; }
  s.t += dt;
  const load = 0.64 + 0.36 * s.collective + Math.min(0.12, Math.abs(s.vx) * 0.014);
  s.heat = Math.min(1.08, s.heat + (dt / HEAT_SECONDS) * load);

  const g = ground(s.x);
  if (s.y <= g) {
    const down = -s.vy;
    const side = Math.abs(s.vx);
    const sl = Math.abs(slope(s.x));
    const rk = rock(s.x);
    s.touchVy = down;
    s.touchVx = side;
    s.y = g;
    s.vx = 0;
    s.vy = 0;
    let fault = '';
    if (down > LIMITS.down) fault = 'hard';
    else if (side > LIMITS.side) fault = 'side';
    else if (Math.abs(s.angle) > LIMITS.tilt) fault = 'tilt';
    else if (sl > LIMITS.slope) fault = 'slope';
    else if (rk > LIMITS.rock) fault = 'rock';
    if (fault) {
      s.mode = 'wreck';
      s.fault = fault;
      const tip = s.angle || Math.sign(slope(s.x) || 1);
      s.angle = clamp(tip + Math.sign(tip) * 0.4, -0.95, 0.95);
    } else {
      s.mode = 'down';
      s.fault = '';
      s.heat = 0;
      s.angle *= 0.15;
    }
  }
  return s;
}
