// Hole movement, swallows, combos and rival holes. No DOM and no canvas.

import {
  COMBO_WINDOW, FALL_TIME, FIT, MODES, RIVAL_COLOURS, RIVAL_NAMES, WOBBLE_RATIO,
  holeTier, radiusForMass
} from './data.mjs';
import { generateCity } from './city.mjs';

export function canEat(holeR, objR) {
  return objR <= holeR * FIT;
}

export function canWobble(holeR, objR) {
  return objR > holeR * FIT && objR <= holeR * WOBBLE_RATIO;
}

function awaken(o) {
  return {
    ...o,
    phase: 'idle',
    wobble: 0,
    tilt: 0,
    tiltSign: 1,
    roll: 0,
    spin: 0,
    py: 0,
    vy: 0,
    sink: 0,
    fall: 0,
    scored: false,
    claim: null,
    eater: null,
    move: o.move ? { ...o.move } : null
  };
}

function makeHole(opts) {
  const mass = opts.mass || 0;
  const r = radiusForMass(mass);
  return {
    id: opts.id,
    name: opts.name,
    isPlayer: !!opts.isPlayer,
    x: opts.x,
    y: opts.y,
    mass,
    r,
    displayR: r,
    tier: holeTier(r),
    colour: opts.colour || '#c4b5fd',
    down: 0,
    invuln: 0,
    wander: opts.wander || 0,
    think: 0,
    goalX: opts.x,
    goalY: opts.y
  };
}

export function createMatch(options) {
  const mode = MODES[options.mode] || MODES.blitz;
  const density = options.density || mode.density;
  const city = options.city || generateCity(options.map || 'downtown', options.seed || 1, density);
  const world = city.world;
  const hole = makeHole({
    id: 0, name: 'You', isPlayer: true,
    x: world / 2, y: world / 2, mass: 0, colour: options.colour || '#c4b5fd'
  });
  const rivals = [];
  const rng = mulberry(options.seed || 1);
  const count = options.rivals == null ? mode.rivals : options.rivals;
  for (let i = 0; i < count; i++) {
    const ang = (i / Math.max(1, count)) * Math.PI * 2 + 0.4;
    const dist = world * 0.28;
    const mass = 4 + rng() * 18;
    rivals.push(makeHole({
      id: i + 1,
      name: RIVAL_NAMES[i % RIVAL_NAMES.length],
      x: clamp(world / 2 + Math.cos(ang) * dist, 80, world - 80),
      y: clamp(world / 2 + Math.sin(ang) * dist, 80, world - 80),
      mass,
      colour: RIVAL_COLOURS[i % RIVAL_COLOURS.length],
      wander: rng() * Math.PI * 2
    }));
  }
  const objects = city.objects.map(awaken);
  let totalMass = 0;
  for (const o of objects) totalMass += o.mass;
  return {
    mode: mode.id,
    modeName: mode.name,
    map: city.map,
    mapName: city.name,
    seed: city.seed,
    skin: options.skin || 'void',
    world,
    city,
    hole,
    rivals,
    objects,
    growth: mode.growth,
    speed: mode.speed,
    timeLeft: mode.time,
    elapsed: 0,
    phase: 'play',
    score: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    eaten: 0,
    biggest: null,
    totalMass,
    leftMass: totalMass,
    cleared: 0,
    shake: 0,
    pulses: [],
    popups: [],
    sparks: [],
    events: [],
    rng,
    pointer: { x: hole.x, y: hole.y, active: false },
    keys: { x: 0, y: 0 },
    control: 'pointer',
    calm: false
  };
}

function mulberry(seed) {
  let a = ((seed >>> 0) ^ 0x9e3779b9) || 1;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function syncRadius(hole) {
  const prev = hole.tier;
  hole.r = radiusForMass(hole.mass);
  hole.tier = holeTier(hole.r);
  return hole.tier > prev;
}

export function leaderboard(state) {
  const rows = [{
    id: state.hole.id, name: state.hole.name, mass: state.hole.mass, you: true, colour: state.hole.colour
  }];
  for (const r of state.rivals) {
    rows.push({ id: r.id, name: r.name, mass: r.down > 0 ? 0 : r.mass, you: false, colour: r.colour, down: r.down > 0 });
  }
  rows.sort((a, b) => b.mass - a.mass || (a.you ? -1 : 1));
  return rows;
}

export function summary(state) {
  const board = leaderboard(state);
  const rank = board.findIndex((r) => r.you) + 1;
  return {
    mode: state.mode,
    rank,
    players: board.length,
    eaten: state.eaten,
    biggest: state.biggest ? state.biggest.name : 'None',
    bestCombo: state.bestCombo,
    cleared: state.totalMass > 0 ? 1 - state.leftMass / state.totalMass : 1,
    score: state.score,
    phase: state.phase
  };
}

function pushEvent(state, event) {
  state.events.push(event);
  if (state.events.length > 24) state.events.shift();
}

function burst(state, x, y, colour, n) {
  for (let i = 0; i < n; i++) {
    const a = state.rng() * Math.PI * 2;
    const sp = 40 + state.rng() * 110;
    state.sparks.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 20,
      life: 0.35 + state.rng() * 0.28,
      max: 0.55,
      colour,
      s: 2 + state.rng() * 3.5
    });
  }
  if (state.sparks.length > 90) state.sparks.splice(0, state.sparks.length - 90);
}

function popup(state, x, y, text, kind) {
  state.popups.push({ x, y, text, life: 0.85, kind });
  if (state.popups.length > 14) state.popups.shift();
}

function beginFall(state, hole, obj) {
  obj.phase = 'fall';
  obj.fall = 0;
  obj.sink = 0;
  obj.py = 0;
  obj.vy = -6;
  obj.spin = obj.tier >= 5 ? 0.35 : 1.1;
  obj.eater = hole;
  obj.claim = hole;
  obj.scored = false;
}

function finishSwallow(state, obj) {
  if (obj.scored) return;
  obj.scored = true;
  const hole = obj.eater;
  state.leftMass = Math.max(0, state.leftMass - obj.mass);
  state.cleared = state.totalMass > 0 ? 1 - state.leftMass / state.totalMass : 1;
  if (!hole) return;
  const grew = hole.isPlayer ? eatScore(state, hole, obj) : growHole(state, hole, obj);
  if (grew) {
    state.pulses.push({ x: hole.x, y: hole.y, life: 0.7, max: 0.7 });
    pushEvent(state, { type: 'tier', tier: hole.tier, player: hole.isPlayer });
  }
  if (obj.tier >= 3) burst(state, obj.x, obj.y, hole.colour, obj.tier >= 5 ? 16 : 8);
  if (hole.isPlayer && obj.tier >= 3) state.shake = Math.max(state.shake, obj.tier >= 6 ? 16 : obj.tier >= 4 ? 9 : 4.5);
}

function growHole(state, hole, obj) {
  hole.mass += obj.mass * (hole.isPlayer ? state.growth : state.growth * 0.92);
  return syncRadius(hole);
}

function eatScore(state, hole, obj) {
  const chained = state.comboTimer > 0;
  state.combo = chained ? state.combo + 1 : 1;
  state.comboTimer = COMBO_WINDOW;
  if (state.combo > state.bestCombo) state.bestCombo = state.combo;
  const gained = Math.round(obj.score * state.combo);
  state.score += gained;
  state.eaten += 1;
  if (!state.biggest || obj.tier > state.biggest.tier || (obj.tier === state.biggest.tier && obj.r > state.biggest.r)) {
    state.biggest = { name: obj.name, tier: obj.tier, r: obj.r };
  }
  popup(state, obj.x, obj.y - 8, '+' + gained, 'score');
  if (state.combo >= 2) popup(state, obj.x, obj.y - 28, 'x' + state.combo, 'combo');
  pushEvent(state, { type: 'eat', tier: obj.tier, combo: state.combo, name: obj.name, player: true });
  return growHole(state, hole, obj);
}

function moveToward(hole, tx, ty, dt, speedMul) {
  const dx = tx - hole.x;
  const dy = ty - hole.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.35) return;
  const max = (170 + hole.r * 2.15) * speedMul;
  const ease = 1 - Math.exp(-9 * dt);
  let step = dist * ease;
  const cap = max * dt;
  if (step > cap) step = cap;
  hole.x += (dx / dist) * step;
  hole.y += (dy / dist) * step;
}

function clampHole(hole, world) {
  const m = 24;
  hole.x = clamp(hole.x, m, world - m);
  hole.y = clamp(hole.y, m, world - m);
}

function activeHoles(state) {
  const list = [state.hole];
  for (const r of state.rivals) if (r.down <= 0) list.push(r);
  return list;
}

function pickGoal(state, rival) {
  const speedLook = state.mode === 'chaos' ? 760 : 520;
  let flee = null;
  let chase = null;
  let chaseD = Infinity;
  let fleeD = Infinity;
  const holes = activeHoles(state);
  for (const h of holes) {
    if (h === rival) continue;
    const d = Math.hypot(h.x - rival.x, h.y - rival.y);
    if (h.r > rival.r * 1.14 && d < 340 && d < fleeD) { flee = h; fleeD = d; }
    if (rival.r > h.r * 1.16 && d < speedLook && d < chaseD && h.invuln <= 0) { chase = h; chaseD = d; }
  }
  if (flee) {
    const dx = rival.x - flee.x;
    const dy = rival.y - flee.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: rival.x + (dx / len) * 160, y: rival.y + (dy / len) * 160 };
  }
  if (chase) return { x: chase.x, y: chase.y };
  let best = null;
  let bd = speedLook * speedLook;
  for (const o of state.objects) {
    if (o.phase === 'gone' || o.phase === 'fall' || o.phase === 'pull') continue;
    if (!canEat(rival.r, o.r)) continue;
    const d = (o.x - rival.x) ** 2 + (o.y - rival.y) ** 2;
    if (d < bd) { bd = d; best = o; }
  }
  if (best) return { x: best.x, y: best.y };
  return {
    x: rival.x + Math.cos(rival.wander) * 120,
    y: rival.y + Math.sin(rival.wander * 0.8) * 120
  };
}

function respawn(state, rival) {
  const world = state.world;
  let x = world / 2;
  let y = world / 2;
  for (let i = 0; i < 8; i++) {
    x = 80 + state.rng() * (world - 160);
    y = 80 + state.rng() * (world - 160);
    if (Math.hypot(x - state.hole.x, y - state.hole.y) > world * 0.22) break;
  }
  rival.x = x;
  rival.y = y;
  rival.mass = 3 + state.rng() * 8;
  rival.down = 0;
  rival.invuln = 1.3;
  syncRadius(rival);
  rival.displayR = rival.r;
  rival.goalX = x;
  rival.goalY = y;
}

function devour(state, big, small) {
  if (small.isPlayer) {
    const lost = small.mass * 0.45;
    small.mass = Math.max(0, small.mass - lost);
    syncRadius(small);
    small.invuln = 1.7;
    const ang = Math.atan2(small.y - big.y, small.x - big.x) || 0;
    small.x = big.x + Math.cos(ang) * (big.r + small.r + 8);
    small.y = big.y + Math.sin(ang) * (big.r + small.r + 8);
    clampHole(small, state.world);
    big.mass += lost * 0.35;
    syncRadius(big);
    state.shake = Math.max(state.shake, 14);
    popup(state, small.x, small.y - 20, big.name + ' swallowed me', 'hurt');
    pushEvent(state, { type: 'hurt', name: big.name });
    return;
  }
  const gain = small.mass * 0.82;
  big.mass += gain;
  const grew = syncRadius(big);
  small.down = 3.3;
  small.mass = 0;
  if (big.isPlayer) {
    const chained = state.comboTimer > 0;
    state.combo = chained ? state.combo + 1 : 1;
    state.comboTimer = COMBO_WINDOW;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;
    const bonus = 700 + Math.round(gain * 14);
    state.score += bonus * state.combo;
    popup(state, big.x, big.y - 16, '+' + bonus, 'score');
    popup(state, small.x, small.y - 30, small.name, 'combo');
    state.shake = Math.max(state.shake, 12);
    state.pulses.push({ x: big.x, y: big.y, life: 0.8, max: 0.8 });
    burst(state, small.x, small.y, big.colour, 18);
    pushEvent(state, { type: 'rival', name: small.name, combo: state.combo });
    if (grew) pushEvent(state, { type: 'tier', tier: big.tier, player: true });
  }
}

function resolveHoles(state) {
  const holes = activeHoles(state);
  const used = new Set();
  for (let i = 0; i < holes.length; i++) {
    for (let j = i + 1; j < holes.length; j++) {
      const a = holes[i];
      const b = holes[j];
      if (used.has(a) || used.has(b)) continue;
      const big = a.r >= b.r ? a : b;
      const small = big === a ? b : a;
      if (big.r < small.r * 1.16) continue;
      if (small.invuln > 0) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > big.r * 0.62) continue;
      devour(state, big, small);
      used.add(small);
    }
  }
}

function updateObject(state, obj, dt, holes, live) {
  if (obj.phase === 'gone') return;
  if (obj.phase === 'fall') {
    const eater = obj.eater;
    obj.fall += dt;
    if (eater) {
      const dx = eater.x - obj.x;
      const dy = eater.y - obj.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const pull = 1 - Math.exp(-9 * dt);
      const lip = eater.r * 0.55;
      const slide = obj.tilt > 0.45 ? 55 + eater.r * 0.15 : 22;
      if (dist > lip) {
        obj.x += (dx / dist) * Math.min(dist - lip * 0.5, slide * dt);
        obj.y += (dy / dist) * Math.min(dist - lip * 0.5, slide * dt);
      } else {
        obj.x += dx * pull * 0.2;
        obj.y += dy * pull * 0.2;
      }
      obj.tiltSign = dx >= 0 ? 1 : -1;
    }
    const cap = obj.tier >= 5 ? 0.62 : obj.group === 'vehicle' ? 1.2 : 0.95;
    obj.spin = Math.min(obj.tier >= 5 ? 1.5 : 3.4, obj.spin + dt * (obj.tier >= 5 ? 2.2 : 8));
    obj.tilt = Math.min(cap, obj.tilt + obj.spin * dt);
    obj.roll += dt * (obj.group === 'vehicle' ? 2.1 : 0.55);
    obj.vy -= 220 * dt;
    obj.py += obj.vy * dt;
    const deep = -(Math.max(22, obj.h * 0.45));
    obj.sink = Math.max(0, Math.min(1, -obj.py / -deep));
    if (obj.py < deep) {
      finishSwallow(state, obj);
      obj.phase = 'gone';
    }
    return;
  }
  if (live && obj.phase === 'idle' && obj.lane) {
    obj.t = (obj.t + (obj.speed * state.speed * dt) / obj.lane.length) % 1;
    obj.x = obj.lane.x0 + (obj.lane.x1 - obj.lane.x0) * obj.t;
    obj.y = obj.lane.y0 + (obj.lane.y1 - obj.lane.y0) * obj.t;
    obj.facing = Math.atan2(obj.lane.y1 - obj.lane.y0, obj.lane.x1 - obj.lane.x0);
  } else if (live && obj.phase === 'idle' && obj.move) {
    obj.x += obj.move.vx * state.speed * dt;
    obj.y += obj.move.vy * state.speed * dt;
    if (obj.x < obj.move.x || obj.x > obj.move.x + obj.move.w) obj.move.vx *= -1;
    if (obj.y < obj.move.y || obj.y > obj.move.y + obj.move.h) obj.move.vy *= -1;
    obj.facing = obj.move.vx >= 0 ? 0 : Math.PI;
  }

  if (!live) {
    obj.wobble = Math.max(0, obj.wobble - dt * 2);
    return;
  }

  if (obj.phase === 'pull' && obj.claim) {
    const h = obj.claim;
    if (h.down > 0 || !canEat(h.r, obj.r)) {
      obj.phase = 'idle';
      obj.claim = null;
      obj.wobble = 1;
      return;
    }
    const dx = h.x - obj.x;
    const dy = h.y - obj.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    const pull = 150 + h.r * 2.4;
    obj.x += (dx / dist) * pull * dt;
    obj.y += (dy / dist) * pull * dt;
    obj.tilt = Math.min(1, obj.tilt + dt * 2.6);
    obj.tiltSign = dx >= 0 ? 1 : -1;
    if (dist < Math.max(10, h.r * 0.72)) beginFall(state, h, obj);
    return;
  }

  let best = null;
  let bestD = Infinity;
  for (const h of holes) {
    const dx = obj.x - h.x;
    const dy = obj.y - h.y;
    const dist = Math.hypot(dx, dy);
    const reach = h.r * 0.9 + obj.r * 0.15;
    if (dist < reach && dist < bestD) { best = h; bestD = dist; }
  }
    if (best && canEat(best.r, obj.r)) {
    obj.phase = 'pull';
    obj.claim = best;
    obj.tiltSign = obj.x < best.x ? 1 : -1;
    return;
  }
  if (best && canWobble(best.r, obj.r) && bestD < best.r * 0.95) obj.wobble = 1;
  else obj.wobble = Math.max(0, obj.wobble - dt * 2.1);
}

export function step(state, dt) {
  dt = Math.max(0, Math.min(0.05, dt));
  const live = state.phase === 'play';
  state.elapsed += dt;
  if (live && state.timeLeft != null) {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.phase = 'end';
    }
  }
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.comboTimer = 0;
      state.combo = 0;
    }
  }

  const playing = state.phase === 'play';
  if (playing) {
    let tx = state.hole.x;
    let ty = state.hole.y;
    if (state.control === 'keys' && (state.keys.x || state.keys.y)) {
      const len = Math.hypot(state.keys.x, state.keys.y) || 1;
      const reach = 90 + state.hole.r;
      tx = state.hole.x + (state.keys.x / len) * reach;
      ty = state.hole.y + (state.keys.y / len) * reach;
    } else if (state.pointer.active) {
      tx = state.pointer.x;
      ty = state.pointer.y;
    }
    moveToward(state.hole, tx, ty, dt, state.speed);
    clampHole(state.hole, state.world);
    if (state.hole.invuln > 0) state.hole.invuln -= dt;
    if (!state.calm) resolveHoles(state);

    if (!state.calm) {
      for (const rival of state.rivals) {
        if (rival.down > 0) {
          rival.down -= dt;
          if (rival.down <= 0) respawn(state, rival);
          continue;
        }
        if (rival.invuln > 0) rival.invuln -= dt;
        rival.wander += dt * 0.8;
        rival.think -= dt;
        if (rival.think <= 0) {
          rival.think = state.mode === 'chaos' ? 0.12 : 0.2;
          const goal = pickGoal(state, rival);
          rival.goalX = goal.x;
          rival.goalY = goal.y;
        }
        const rivalSpeed = state.speed * (state.mode === 'chaos' ? 1.02 : 0.84);
        moveToward(rival, rival.goalX, rival.goalY, dt, rivalSpeed);
        clampHole(rival, state.world);
      }
      resolveHoles(state);
    }
  }

  const holes = activeHoles(state).filter((h) => h.down <= 0);
  for (const obj of state.objects) updateObject(state, obj, dt, holes, playing);
  state.objects = state.objects.filter((o) => o.phase !== 'gone');

  const spring = 1 - Math.exp(-7 * dt);
  state.hole.displayR += (state.hole.r - state.hole.displayR) * spring;
  for (const rival of state.rivals) rival.displayR += (rival.r - rival.displayR) * spring;

  state.shake = Math.max(0, state.shake - dt * 26);
  for (const p of state.pulses) p.life -= dt;
  state.pulses = state.pulses.filter((p) => p.life > 0);
  for (const p of state.popups) {
    p.life -= dt;
    p.y -= 22 * dt;
  }
  state.popups = state.popups.filter((p) => p.life > 0);
  for (const s of state.sparks) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 30 * dt;
  }
  state.sparks = state.sparks.filter((s) => s.life > 0);

  if (playing && state.mode === 'zen' && state.leftMass <= 0.05 && !state.objects.some((o) => o.phase === 'fall' || o.phase === 'pull')) {
    state.phase = 'clear';
    state.cleared = 1;
  }
}

export { radiusForMass, holeTier };
