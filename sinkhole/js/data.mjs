// Shared numbers for Sinkhole. Gameplay radius is the footprint that must fit in the hole.

export const START_RADIUS = 18;
export const RADIUS_K = 5.5;
export const FIT = 0.98;
export const WOBBLE_RATIO = 1.72;
export const COMBO_WINDOW = 1.35;
export const FALL_TIME = 0.56;
export const STORE_KEY = 'sinkhole:stats';

export const TIER_GATES = [0, 30, 46, 68, 102, 128];
export const TIER_NAMES = ['', 'Street', 'Kerb', 'Traffic', 'Block', 'District', 'Skyline'];

export const MASS = { 1: 1.1, 2: 3.1, 3: 7.4, 4: 17, 5: 38, 6: 88 };
export const SCORE = { 1: 18, 2: 42, 3: 100, 4: 240, 5: 520, 6: 1300 };

export const MODES = {
  blitz: { id: 'blitz', name: '2 Min Blitz', time: 120, rivals: 5, density: 1, growth: 1, speed: 1 },
  zen: { id: 'zen', name: 'Endless Zen', time: null, rivals: 0, density: 1, growth: 1, speed: 1 },
  chaos: { id: 'chaos', name: 'Chaos Rush', time: 90, rivals: 5, density: 1.55, growth: 1.62, speed: 1.38 }
};

export const MAPS = {
  downtown: {
    id: 'downtown', name: 'Downtown Grid', cols: 8, pitch: 360, road: 96,
    park: 0.14, harbour: false, core: 1.8,
    ground: '#f4e7d6', asphalt: '#6d5e52', grass: '#6fbf4a', water: '#2e9ec4'
  },
  park: {
    id: 'park', name: 'Park and Harbour', cols: 8, pitch: 360, road: 84,
    park: 0.48, harbour: true, core: 1.15,
    ground: '#f3efe4', asphalt: '#6a6158', grass: '#63c44e', water: '#2a9cc2'
  },
  industrial: {
    id: 'industrial', name: 'Industrial Yard', cols: 8, pitch: 360, road: 112,
    park: 0.06, harbour: false, core: 0,
    ground: '#e6e1d8', asphalt: '#5e584f', grass: '#8aaa62', water: '#2e9ec4'
  }
};

export const SKINS = [
  { id: 'void', name: 'Void Classic', rim: '#c4b5fd', deep: '#07060d', mid: '#2a1840', glow: '#8b6cff', ink: '#efe9ff' },
  { id: 'acid', name: 'Acid Ring', rim: '#d6ff00', deep: '#12160a', mid: '#2a3810', glow: '#d6ff00', ink: '#f4ffc2' },
  { id: 'molten', name: 'Molten Core', rim: '#ffb020', deep: '#1a0906', mid: '#5c220e', glow: '#ff6a2c', ink: '#ffe0c2' },
  { id: 'ice', name: 'Ice Rift', rim: '#d7fbff', deep: '#07141c', mid: '#14384a', glow: '#7ee7ff', ink: '#eefcff' },
  { id: 'neon', name: 'Neon Plasma', rim: '#ff4fd8', deep: '#140816', mid: '#3a1248', glow: '#6d7bff', ink: '#ffe6fa' }
];

export const RIVAL_NAMES = ['Pip', 'Mote', 'Nib', 'Pebble', 'Gullet'];
export const RIVAL_COLOURS = ['#ff5a36', '#14b8a6', '#ffc107', '#8b5cf6', '#38bdf8'];

// r is the swallow footprint. h is the drawn height in world units.
export const KINDS = {
  cone: { tier: 1, r: 8, h: 14, name: 'Cone', group: 'street' },
  bollard: { tier: 1, r: 8, h: 12, name: 'Bollard', group: 'street' },
  hydrant: { tier: 1, r: 9, h: 14, name: 'Hydrant', group: 'street' },
  bin: { tier: 1, r: 10, h: 16, name: 'Bin', group: 'street' },
  sign: { tier: 1, r: 9, h: 22, name: 'Street sign', group: 'street' },
  pedestrian: { tier: 1, r: 7, h: 12, name: 'Pedestrian', group: 'person' },
  bush: { tier: 1, r: 11, h: 12, name: 'Bush', group: 'plant' },
  bench: { tier: 2, r: 22, h: 10, name: 'Bench', group: 'street' },
  lamp: { tier: 2, r: 20, h: 36, name: 'Lamp post', group: 'street' },
  letterbox: { tier: 2, r: 20, h: 22, name: 'Letter box', group: 'street' },
  stall: { tier: 2, r: 28, h: 22, name: 'Market stall', group: 'street' },
  scooter: { tier: 2, r: 22, h: 16, name: 'Scooter', group: 'street' },
  fence: { tier: 2, r: 24, h: 12, name: 'Fence', group: 'street' },
  hedge: { tier: 2, r: 26, h: 16, name: 'Hedge', group: 'plant' },
  car: { tier: 3, r: 36, h: 12, name: 'Car', group: 'vehicle' },
  taxi: { tier: 3, r: 36, h: 12, name: 'Taxi', group: 'vehicle' },
  van: { tier: 3, r: 42, h: 16, name: 'Delivery van', group: 'vehicle' },
  tree: { tier: 3, r: 34, h: 52, name: 'Tree', group: 'plant' },
  busstop: { tier: 3, r: 34, h: 28, name: 'Bus stop', group: 'street' },
  phonebox: { tier: 3, r: 34, h: 32, name: 'Phone box', group: 'street' },
  kiosk: { tier: 3, r: 38, h: 28, name: 'Kiosk', group: 'street' },
  bus: { tier: 4, r: 56, h: 28, name: 'Bus', group: 'vehicle' },
  lorry: { tier: 4, r: 62, h: 24, name: 'Lorry', group: 'vehicle' },
  house: { tier: 4, r: 64, h: 58, name: 'House', group: 'building' },
  shop: { tier: 4, r: 58, h: 48, name: 'Corner shop', group: 'building' },
  fountain: { tier: 4, r: 52, h: 18, name: 'Fountain', group: 'park' },
  statue: { tier: 4, r: 52, h: 48, name: 'Statue', group: 'park' },
  office: { tier: 5, r: 84, h: 150, name: 'Office block', group: 'building' },
  flats: { tier: 5, r: 80, h: 132, name: 'Flats', group: 'building' },
  warehouse: { tier: 5, r: 96, h: 54, name: 'Warehouse', group: 'building' },
  crane: { tier: 5, r: 76, h: 168, name: 'Crane', group: 'building' },
  tower: { tier: 6, r: 112, h: 250, name: 'Skyscraper', group: 'building' },
  clock: { tier: 6, r: 108, h: 220, name: 'Clock tower', group: 'building' },
  mast: { tier: 6, r: 108, h: 280, name: 'Radio mast', group: 'building' },
  stadium: { tier: 6, r: 120, h: 62, name: 'Stadium block', group: 'building', scoreMul: 1.25 }
};

const BASE_QUOTA = {
  cone: 34, bollard: 44, hydrant: 10, bin: 12, sign: 12, pedestrian: 24, bush: 16,
  bench: 10, lamp: 18, letterbox: 8, stall: 6, scooter: 8, fence: 10, hedge: 12,
  car: 14, taxi: 6, van: 6, tree: 24, busstop: 5, phonebox: 4, kiosk: 5,
  bus: 4, lorry: 4, house: 16, shop: 10, fountain: 2, statue: 2,
  office: 7, flats: 6, warehouse: 3, crane: 2,
  tower: 5, clock: 1, mast: 1, stadium: 1
};

const MAP_QUOTA = {
  downtown: { tree: 0.55, office: 1.35, tower: 1.3, flats: 1.2, warehouse: 0.5, crane: 0.5, stall: 1.4, house: 1.1 },
  park: { tree: 2.1, bush: 1.8, hedge: 1.7, bench: 1.6, fountain: 2.4, statue: 2, house: 0.65, office: 0.4, tower: 0.45, flats: 0.55, warehouse: 0.34, crane: 0.5, stall: 0.7 },
  industrial: { warehouse: 3.6, crane: 3.5, lorry: 2.6, van: 1.7, fence: 1.8, house: 0.3, office: 0.45, tower: 0.4, flats: 0.4, tree: 0.4, stall: 0.3, fountain: 0.5, mast: 2, cone: 1.2, bollard: 1.15 }
};

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function radiusForMass(mass) {
  return START_RADIUS + RADIUS_K * Math.sqrt(Math.max(0, mass));
}

export function holeTier(radius) {
  let t = 1;
  for (let i = 0; i < TIER_GATES.length; i++) if (radius + 1e-6 >= TIER_GATES[i]) t = i + 1;
  return t;
}

export function tierProgress(radius) {
  const t = holeTier(radius);
  if (t >= 6) return 1;
  const a = t === 1 ? START_RADIUS : TIER_GATES[t - 1];
  const b = TIER_GATES[t];
  return clamp((radius - a) / (b - a), 0, 1);
}

export function skinById(id) {
  return SKINS.find((s) => s.id === id) || SKINS[0];
}

export function quotaFor(mapId, density) {
  const bias = MAP_QUOTA[mapId] || {};
  const out = {};
  for (const kind of Object.keys(BASE_QUOTA)) {
    const group = KINDS[kind].group;
    const mul = (bias[kind] == null ? 1 : bias[kind]) * (group === 'building' ? 1 : density);
    out[kind] = Math.max(1, Math.round(BASE_QUOTA[kind] * mul));
  }
  return out;
}

export function formatTime(seconds) {
  const t = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(t / 60);
  const r = t % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

export function formatScore(n) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function placeWord(rank) {
  const names = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
  return names[rank - 1] || (rank + 'th');
}
