// Seeded city layouts. The same map and seed always rebuild the same streets.

import { KINDS, MAPS, MASS, SCORE, mulberry32, quotaFor } from './data.mjs';

function spec(kind) {
  const k = KINDS[kind];
  return {
    kind,
    tier: k.tier,
    r: k.r,
    h: k.h,
    name: k.name,
    group: k.group,
    mass: MASS[k.tier],
    score: Math.round(SCORE[k.tier] * (k.scoreMul || 1))
  };
}

function take(rng, list, backup) {
  if (list.length < 2 && backup && backup.length) {
    const b = backup[Math.floor(rng() * backup.length)];
    list.push({ x: b.x + (rng() - 0.5) * 22, y: b.y + (rng() - 0.5) * 22 });
  }
  if (!list.length) return null;
  const i = Math.floor(rng() * list.length);
  return list.splice(i, 1)[0];
}

function takeClosest(list, x, y) {
  if (!list.length) return null;
  let bi = 0;
  let bd = Infinity;
  for (let i = 0; i < list.length; i++) {
    const d = (list[i].x - x) ** 2 + (list[i].y - y) ** 2;
    if (d < bd) { bd = d; bi = i; }
  }
  return list.splice(bi, 1)[0];
}

export function generateCity(mapId, seed, density = 1) {
  const map = MAPS[mapId];
  if (!map) throw new Error('Unknown city ' + mapId);
  const rng = mulberry32((seed >>> 0) ^ 0x51f00d);
  const world = map.cols * map.pitch;
  const road = map.road;
  const pitch = map.pitch;
  const cols = map.cols;
  const cx = world / 2;
  const cy = world / 2;
  const objects = [];
  const roads = [];
  const parks = [];
  const waters = [];
  const yards = [];
  const lanes = [];
  const marks = [];
  let id = 1;

  const plots = [];
  const curbs = [];
  const greens = [];
  const walks = [];
  const parkBackup = [];

  function add(kind, x, y, extra = {}) {
    const s = spec(kind);
    objects.push({
      id: id++,
      kind,
      name: s.name,
      tier: s.tier,
      r: s.r,
      h: s.h,
      mass: s.mass,
      score: s.score,
      group: s.group,
      x, y,
      facing: extra.facing || 0,
      variant: extra.variant == null ? Math.floor(rng() * 8) : extra.variant,
      lane: extra.lane || null,
      t: extra.t || 0,
      speed: extra.speed || 0,
      move: extra.move || null
    });
  }

  if (map.harbour) {
    waters.push({ x: 0, y: world * 0.78, w: world, h: world * 0.22 });
  }
  const inWater = (x, y) => map.harbour && y > world * 0.78;

  for (let i = 0; i <= cols; i++) {
    const x = Math.min(i * pitch, world - road);
    if (!map.harbour || x < world) roads.push({ x, y: 0, w: road, h: map.harbour ? world * 0.78 : world, vertical: true });
  }
  for (let j = 0; j <= cols; j++) {
    const y = Math.min(j * pitch, world - road);
    if (inWater(0, y + road / 2)) continue;
    roads.push({ x: 0, y, w: world, h: road, vertical: false });
  }

  const laneFar = map.harbour ? world * 0.76 : world;
  function addLanes(vertical, fixed) {
    const a = fixed + road * 0.34;
    const b = fixed + road * 0.66;
    if (vertical) {
      lanes.push({ x0: a, y0: 0, x1: a, y1: laneFar, length: laneFar });
      lanes.push({ x0: b, y0: laneFar, x1: b, y1: 0, length: laneFar });
      marks.push({ x1: fixed + road / 2, y1: 8, x2: fixed + road / 2, y2: laneFar - 8 });
    } else {
      lanes.push({ x0: 0, y0: a, x1: world, y1: a, length: world });
      lanes.push({ x0: world, y0: b, x1: 0, y1: b, length: world });
      marks.push({ x1: 8, y1: fixed + road / 2, x2: world - 8, y2: fixed + road / 2 });
    }
  }
  for (let i = 0; i <= cols; i++) {
    const x = Math.min(i * pitch, world - road);
    addLanes(true, x);
  }
  for (let j = 0; j <= cols; j++) {
    const y = Math.min(j * pitch, world - road);
    if (inWater(world / 2, y + road / 2)) continue;
    addLanes(false, y);
  }

  const cells = [];
  for (let j = 0; j < cols; j++) {
    for (let i = 0; i < cols; i++) {
      const x = i * pitch + road;
      const y = j * pitch + road;
      const w = pitch - road;
      const h = pitch - road;
      const mx = x + w / 2;
      const my = y + h / 2;
      const dist = Math.hypot((mx - cx) / pitch, (my - cy) / pitch);
      const water = inWater(mx, my);
      let park = !water && rng() < map.park;
      if (!water && map.core && dist < map.core) park = false;
      cells.push({ i, j, x, y, w, h, mx, my, dist, water, park });
    }
  }
  const dry = cells.filter((c) => !c.water && !c.park);
  let parksNow = cells.filter((c) => c.park);
  if (parksNow.length < 2) {
    const spare = dry.slice().sort((a, b) => b.dist - a.dist);
    for (const c of spare) {
      if (parksNow.length >= 2) break;
      c.park = true;
      parksNow = cells.filter((cell) => cell.park);
    }
  }

  for (const c of cells) {
    if (c.water) continue;
    if (c.park) {
      const pond = rng() < (map.harbour ? 0.62 : 0.42);
      const blobs = [0, 1, 2].map(() => ({
        x: c.x + 16 + rng() * (c.w - 32),
        y: c.y + 16 + rng() * (c.h - 32),
        rx: 18 + rng() * 28,
        ry: 12 + rng() * 18
      }));
      const path = {
        x1: c.x + 10, y1: c.y + c.h * 0.5,
        x2: c.x + c.w - 10, y2: c.y + c.h * (0.35 + rng() * 0.3)
      };
      parks.push({
        x: c.x, y: c.y, w: c.w, h: c.h, blobs, path,
        pond: pond ? {
          x: c.mx + (rng() - 0.5) * c.w * 0.2,
          y: c.my + (rng() - 0.5) * c.h * 0.15,
          rx: c.w * (0.16 + rng() * 0.08),
          ry: c.h * (0.12 + rng() * 0.06)
        } : null
      });
      greens.push({ x: c.mx, y: c.my });
      greens.push({ x: c.x + c.w * 0.28, y: c.y + c.h * 0.3 });
      greens.push({ x: c.x + c.w * 0.72, y: c.y + c.h * 0.68 });
      parkBackup.push({ x: c.mx, y: c.my });
    } else {
      if (map.id === 'industrial') yards.push({ x: c.x, y: c.y, w: c.w, h: c.h });
      plots.push({ x: c.x + c.w * 0.32, y: c.y + c.h * 0.38, core: c.dist });
      plots.push({ x: c.x + c.w * 0.7, y: c.y + c.h * 0.66, core: c.dist });
    }
    const step = 34;
    for (let y = c.y + 12; y < c.y + c.h; y += step) {
      curbs.push({ x: c.x - 12, y });
      curbs.push({ x: c.x + c.w + 12, y });
      walks.push({ x: c.x - 8, y, w: 16, h: step });
    }
    for (let x = c.x + 18; x < c.x + c.w; x += step) {
      curbs.push({ x, y: c.y - 12 });
      curbs.push({ x, y: c.y + c.h + 12 });
    }
  }

  const curbBackup = curbs.slice();
  const plotBackup = plots.slice();
  const quota = quotaFor(map.id, density);
  const kinds = Object.keys(quota).sort((a, b) => KINDS[b].tier - KINDS[a].tier);
  const tall = new Set(['tower', 'clock', 'mast', 'office', 'flats', 'stadium']);

  for (const kind of kinds) {
    const group = KINDS[kind].group;
    const n = quota[kind];
    for (let k = 0; k < n; k++) {
      let spot = null;
      if (group === 'building') {
        if (map.id === 'downtown' && tall.has(kind)) spot = takeClosest(plots, cx, cy);
        else spot = take(rng, plots, plotBackup);
        if (!spot) spot = take(rng, curbs, curbBackup);
      } else if (group === 'plant' || group === 'park' || kind === 'bench') {
        spot = take(rng, greens, parkBackup) || take(rng, curbs, curbBackup);
      } else if (group === 'person') {
        spot = take(rng, walks, curbBackup) || take(rng, curbs, curbBackup);
      } else {
        spot = take(rng, curbs, curbBackup);
      }
      if (!spot) spot = { x: cx + (rng() - 0.5) * 200, y: cy + (rng() - 0.5) * 200 };
      const extra = {};
      if (group === 'person') {
        const speed = 10 + rng() * 14;
        extra.move = {
          x: spot.x - 30, y: spot.y - 30, w: 70, h: 70,
          vx: rng() < 0.5 ? speed : -speed,
          vy: rng() < 0.5 ? speed * 0.6 : -speed * 0.6
        };
        extra.facing = extra.move.vx > 0 ? 0 : Math.PI;
      }
      if (group === 'vehicle') {
        const drive = rng() < 0.62 && lanes.length;
        if (drive) {
          const lane = lanes[Math.floor(rng() * lanes.length)];
          extra.lane = lane;
          extra.t = rng();
          extra.speed = (kind === 'bus' ? 48 : kind === 'lorry' ? 42 : 70) + rng() * 28;
          extra.facing = Math.atan2(lane.y1 - lane.y0, lane.x1 - lane.x0);
          spot = {
            x: lane.x0 + (lane.x1 - lane.x0) * extra.t,
            y: lane.y0 + (lane.y1 - lane.y0) * extra.t
          };
        } else {
          extra.facing = rng() < 0.5 ? 0 : Math.PI / 2;
        }
      }
      if (inWater(spot.x, spot.y)) {
        spot = { x: clampCity(spot.x, 40, world - 40), y: Math.min(spot.y, world * 0.74) };
      }
      add(kind, spot.x, spot.y, extra);
    }
  }

  // Straight runs so a sweep of bollards, cones or trees chains a combo.
  function row(kind, x, y, dx, dy, n, gap) {
    for (let i = 0; i < n; i++) {
      const px = x + dx * gap * i;
      const py = y + dy * gap * i;
      if (px < 20 || py < 20 || px > world - 20 || py > world - 20) continue;
      if (inWater(px, py)) continue;
      add(kind, px, py, { variant: i % 8 });
    }
  }
  for (let i = 1; i < cols; i += 2) {
    const x = i * pitch + road + 14;
    row('bollard', x, pitch * 0.85, 0, 1, 7, 20);
    row('cone', x + 18, pitch * 1.6, 0, 1, 6, 22);
  }
  for (let p = 0; p < Math.min(3, parks.length); p++) {
    const park = parks[p];
    row('tree', park.x + 28, park.y + 36, 1, 0, 4, 46);
    row('bush', park.x + 24, park.y + park.h - 28, 1, 0, 4, 36);
  }

  const crossings = [];
  for (let j = 0; j <= cols; j++) {
    for (let i = 0; i <= cols; i++) {
      const x = Math.min(i * pitch + road / 2, world - road / 2);
      const y = Math.min(j * pitch + road / 2, world - road / 2);
      if (inWater(x, y)) continue;
      crossings.push({ x, y });
    }
  }

  return {
    map: map.id,
    name: map.name,
    road,
    world,
    seed: seed >>> 0,
    density,
    ground: map.ground,
    asphalt: map.asphalt,
    grass: map.grass,
    water: map.water,
    roads, parks, waters, yards, marks, crossings, lanes,
    objects
  };
}

function clampCity(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
