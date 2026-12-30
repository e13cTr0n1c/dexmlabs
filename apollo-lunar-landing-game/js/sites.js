function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const seedOf = s => hash(s);
// Real Apollo landing sites; the terrain is made up in their character.
export const SITES = [
  {id: 'tranquillity', name: 'Sea of Tranquillity', mission: 'Apollo 11', hills: 4, ridge: 0, craters: 9, boulders: 70, field: true, note: 'Flat mare, but a boulder field near West crater, as Armstrong found.'},
  {id: 'storms', name: 'Ocean of Storms', mission: 'Apollo 12', hills: 6, ridge: 0, craters: 14, boulders: 40, note: 'Pocked with craters. Conrad landed beside the Surveyor 3 probe.'},
  {id: 'framauro', name: 'Fra Mauro highlands', mission: 'Apollo 14', hills: 14, ridge: 8, craters: 10, boulders: 50, note: 'Rolling, hilly ground with few flat spots.'},
  {id: 'hadley', name: 'Hadley Rille', mission: 'Apollo 15', hills: 8, ridge: 0, craters: 8, boulders: 40, rille: true, note: 'A deep winding channel runs past the target. Scott landed on a slope.'},
  {id: 'descartes', name: 'Descartes highlands', mission: 'Apollo 16', hills: 18, ridge: 12, craters: 12, boulders: 80, note: 'The roughest site. Highland ridges and blocky craters.'},
  {id: 'taurus', name: 'Taurus Littrow valley', mission: 'Apollo 17', hills: 6, ridge: 0, craters: 10, boulders: 50, valley: true, note: 'A narrow valley between massifs over 2,000 m high.'},
];
export const TIERS = {
  cadet: {name: 'Cadet', hover: 120, alt: [350, 450], dist: [250, 450], speed: [8, 14], alarms: 0, rcs: 80, mult: 1},
  commander: {name: 'Commander', hover: 110, alt: [450, 600], dist: [500, 850], speed: [12, 20], alarms: 1, rcs: 60, mult: 1.5},
  armstrong: {name: 'Armstrong', hover: 95, alt: [550, 700], dist: [750, 1100], speed: [18, 25], alarms: 2, rcs: 45, mult: 2},
};
// Far pads sit past ±1300 m so the approach and the target patch are untouched.
// Relics are drawings only. Captions are the historical facts, kept short.
const PAD = (id, x, name, kind, caption) => ({id, x, land: 40, name, kind, caption});
export const PADS = {
  tranquillity: [
    PAD('tranquillity:west', -1420, 'West reach', 'flat', 'Open mare, far west of Tranquility Base. Eagle stopped well short of here.'),
    PAD('tranquillity:east', 1420, 'East reach', 'flat', 'Open mare downrange of West crater, further than the crew walked.'),
  ],
  storms: [
    PAD('storms:west', -1420, 'Snowman reach', 'flat', 'Well past the Snowman craters Conrad used to line up on.'),
    PAD('storms:east', 1420, 'Storms reach', 'flat', 'Open ground in the Ocean of Storms, far beyond Surveyor crater.'),
  ],
  framauro: [
    PAD('framauro:west', -1420, 'Highland reach', 'flat', 'Highlands west of Antares. The walk to Cone crater went the other way.'),
    PAD('framauro:east', 1420, 'Past Cone', 'rim', 'Beyond Cone crater, further out across the Fra Mauro highlands.'),
  ],
  hadley: [
    PAD('hadley:west', -1420, 'Hadley Delta', 'rock', 'The lower slope of Hadley Delta, the massif beside the rille.'),
    PAD('hadley:east', 1420, 'Elbow crater', 'rim', 'Elbow crater, on the bend in Hadley Rille. Scott and Irwin drove about 3.2 km from Falcon to reach it.'),
  ],
  descartes: [
    PAD('descartes:west', -1420, 'North Ray', 'rock', 'North Ray crater, about 1 km across and 240 m deep. House Rock on the rim is about 12 m tall. The drive from Orion was about 4.4 km.'),
    PAD('descartes:east', 1420, 'South Ray', 'rim', 'South Ray crater. Young and Duke sampled the bright ejecta on their second moonwalk.'),
  ],
  taurus: [
    PAD('taurus:west', -1420, 'Shorty crater', 'rim', 'Shorty crater. Schmitt scuffed the rim and found orange soil, volcanic glass from an ancient fire fountain.'),
    PAD('taurus:east', 1420, "Tracy's Rock", 'rock', "A split boulder on the North Massif, named for Cernan's daughter Tracy. He wrote her initials in the dust."),
  ],
};
const RELIC = (x, kind, name, caption) => ({x, kind, name, caption});
export const RELICS = {
  tranquillity: [
    RELIC(28, 'flag', 'Tranquility Base', 'The flag at Tranquility Base. Armstrong and Aldrin planted it on 20 July 1969.'),
    RELIC(-34, 'box', 'EASEP', 'The early experiments and the laser reflector, left for Earth to range against.'),
    RELIC(-60, 'rim', 'Little West', 'Little West crater, about 60 m from Eagle. Armstrong walked out to the rim.'),
    RELIC(-550, 'rim', 'West crater', 'West crater, about 180 m across. Eagle came down about 550 m clear of its boulder field.'),
  ],
  storms: [
    RELIC(160, 'tripod', 'Surveyor 3', 'Surveyor 3, which landed softly in April 1967. Conrad set Intrepid down about 160 m from it, and they took the camera home.'),
    RELIC(-48, 'rim', 'Head crater', 'Head crater, just beside Intrepid, in the Snowman pattern Conrad recognised from above.'),
  ],
  framauro: [
    RELIC(22, 'cart', 'Cart', 'The two wheeled cart Shepard and Mitchell pulled over the Fra Mauro highlands.'),
    RELIC(-18, 'plaque', 'Golf', 'Shepard fitted a six iron head to a sample tool and hit two golf balls.'),
    RELIC(1100, 'rim', 'Cone crater', 'Cone crater, about 1.1 km from Antares. They turned back a few tens of metres short of the rim, and never saw into it.'),
  ],
  hadley: [
    RELIC(24, 'rover', 'Rover', 'The first lunar rover. Scott and Irwin drove it 27.9 km.'),
    RELIC(-16, 'plaque', 'Memorial', 'A small figurine and a plaque Scott left by Falcon, for the flyers who had died.'),
  ],
  descartes: [
    RELIC(22, 'rover', 'Rover', 'Young and Duke\'s rover. They patched a broken fender with a map and clamps.'),
    RELIC(-70, 'rim', 'Plum crater', 'Plum crater, close by Orion, sampled on the first moonwalk.'),
  ],
  taurus: [
    RELIC(26, 'rover', 'Rover', 'The last rover, in Taurus Littrow. Cernan and Schmitt drove it 35.7 km, the longest traverse.'),
    RELIC(-900, 'rim', 'Camelot', 'Camelot crater, about 600 m across, roughly a kilometre from Challenger. They sampled boulders on the rim.'),
  ],
};
const RILLE_NOTE = {kind: 'rille', name: 'Hadley Rille', caption: 'Hadley Rille. Beside the landing site the real channel is over a kilometre wide and about 400 m deep.'};
// No boulder centres inside this radius of a pad, plus a clear run in from the side you approach.
export const PAD_ZONE = 64, APPROACH = 200;
export const DENSITY = {off: 0, light: 0.42, normal: 1, heavy: 1.8};
const SCATTER_GAP = 28, FIELD_GAP = 26;
export function landingBlocked(x, target, pads) {
  if (x >= target - PAD_ZONE - APPROACH && x <= target + PAD_ZONE) return true;
  for (const p of pads || []) {
    const dir = Math.sign(target - p.x) || -1;
    const inner = p.x + dir * (PAD_ZONE + APPROACH);
    const lo = Math.min(p.x - PAD_ZONE, p.x + PAD_ZONE, inner);
    const hi = Math.max(p.x - PAD_ZONE, p.x + PAD_ZONE, inner);
    if (x >= lo && x <= hi) return true;
  }
  return false;
}
function clearPad(g, W, x) {
  const inner = 55, outer = 100, i0 = Math.max(0, Math.min(g.length - 1, Math.round((x + W) / 2))), base = g[i0];
  for (let i = 0; i < g.length; i++) {
    const px = -W + 2 * i, d = Math.abs(px - x);
    if (d >= outer) continue;
    const k = d <= inner ? 1 : (outer - d) / (outer - inner);
    g[i] = g[i] * (1 - k) + base * k;
  }
}
function tooClose(boulders, x, gap) { for (const b of boulders) if (Math.abs(b.x - x) < gap) return true; return false; }
export function randomSite(seed) {
  const r = rng((seed ^ 0x51A11) >>> 0), f = (a, b) => a + (b - a) * r();
  return {
    id: 'range', name: 'Open range', mission: 'Free fly',
    hills: Math.round(f(3, 18)), ridge: Math.round(f(0, 10)), craters: 6 + Math.floor(r() * 10),
    boulders: 36 + Math.floor(r() * 44), field: r() < 0.45, valley: r() < 0.2,
    note: 'Open ground I laid out for a free flight, with a clear pad in the middle.',
  };
}
export function makeWorld(site, seed, tier = 'commander', opts = {}) {
  const r = rng(seed), f = (a, b) => a + (b - a) * r(), W = 2400, n = W + 1, g = new Float32Array(n), T = TIERS[tier];
  const waves = Array.from({length: 4}, (_, i) => ({k: (i + 1) * f(0.6, 1.4) * 2 * Math.PI / 1600, p: f(0, 6.3), a: site.hills / (i + 1)}));
  for (let i = 0; i < n; i++) { const x = -W + 2 * i; let h = 0; for (const w of waves) h += w.a * Math.sin(w.k * x + w.p); h += site.ridge * Math.max(0, Math.sin(x / 260 + 1)) ** 3; if (site.valley) h += 0.00012 * x * x; g[i] = h; }
  let rilleX = null;
  if (site.rille) { rilleX = f(150, 260) * (r() < 0.5 ? -1 : 1); for (let i = 0; i < n; i++) { const x = -W + 2 * i, d = Math.abs(x - rilleX); if (d < 120) g[i] -= 60 * (1 - (d / 120) ** 2); } }
  const craters = []; for (let k = 0; k < site.craters * (tier === 'cadet' ? 0.6 : 1); k++) { const R = f(8, 90) * (k === 0 && site.id === 'tranquillity' ? 2 : 1), cx = f(-W + 200, W - 200); craters.push({x: cx, R});
    for (let i = 0; i < n; i++) { const x = -W + 2 * i, d = Math.abs(x - cx) / R; if (d < 1) g[i] -= R * 0.18 * (1 - d * d); else if (d < 1.4) g[i] += R * 0.04 * (1 - (d - 1) / 0.4); } }
  // The target: a flat-ish 140 m patch, so a careful pilot can always land.
  const target = 0;
  const base = g[(target + W) / 2]; for (let i = 0; i < n; i++) { const x = -W + 2 * i, d = Math.abs(x - target); if (d < 140) { const k = d < 90 ? 0.95 : 0.95 * (1 - (d - 90) / 50); g[i] = g[i] * (1 - k) + base * k; } }
  const pads = (PADS[site.id] || [
    PAD(`${site.id}:west`, -1420, 'West pad', 'flat', 'A clear pad on the west side.'),
    PAD(`${site.id}:east`, 1420, 'East pad', 'flat', 'A clear pad on the east side.'),
  ]).map(p => ({...p}));
  if (opts.mode === 'hopper') {
    pads.push(PAD(`${site.id}:mid-west`, -760, 'West shelf', 'flat', 'A clear pad on the way west.'));
    pads.push(PAD(`${site.id}:mid-east`, 760, 'East shelf', 'flat', 'A clear pad on the way east.'));
  }
  for (const p of pads) clearPad(g, W, p.x);
  const density = DENSITY[opts.density] ?? DENSITY.normal;
  const boulders = [];
  const rb = rng((seed ^ 0xB01DE5) >>> 0), fb = (a, b) => a + (b - a) * rb();
  const place = (x, w, h, gap) => {
    if (x < -W + 20 || x > W - 20 || landingBlocked(x, target, pads) || tooClose(boulders, x, gap)) return false;
    boulders.push({x, w, h}); return true;
  };
  // The Tranquillity field sits by West crater, well clear of the pad and the final approach.
  if (site.field && density > 0) {
    const count = Math.max(4, Math.round(8 * density));
    for (let k = 0; k < count; k++) place(-620 + (k - (count - 1) / 2) * FIELD_GAP + (rb() - 0.5) * 4, fb(1.3, 3.2), fb(0.9, 2.4), 20);
  }
  if (density > 0) {
    const near = density < 0.7 ? 1 : density < 1.4 ? 2 : 3;
    for (let k = 0; k < near; k++) place(target + PAD_ZONE + 4 + k * 26, fb(1.4, 2.8), fb(1.0, 2.2), 20);
  }
  const want = Math.round(site.boulders * density * (tier === 'armstrong' ? 1.25 : 1));
  let tries = 0;
  while (boulders.length < want && tries < want * 16) {
    tries++;
    place(fb(-W + 40, W - 40), fb(0.6, 3.2), fb(0.35, 2.3), SCATTER_GAP);
  }
  for (let i = boulders.length - 1; i >= 0; i--) if (landingBlocked(boulders[i].x, target, pads)) boulders.splice(i, 1);
  // Burn the old boulder rolls so the approach (distance, height, speed, fuel) stays on the classic stream.
  for (let k = 0; k < site.boulders; k++) { const x = f(-W, W); if (Math.abs(x - target) < 140 && r() < 0.7) continue; f(0.5, 3); f(0.2, 2.5); }
  if (site.field || tier === 'armstrong') { for (let k = 0; k < 18; k++) { f(-25, 25); f(1, 3.5); f(0.7, 2.5); } }
  const dist = f(...T.dist), alt = f(...T.alt), speed = f(...T.speed), fuel = Math.round(T.hover * (0.28 * 45040 / (311 * 9.80665)));
  const alarms = Array.from({length: T.alarms}, (_, i) => ({t: f(12, 30) + i * f(20, 35), code: i === 0 ? 1202 : 1201}));
  const start = {x: target - dist, y: base + alt, vx: speed, vy: -f(8, 14), angle: -f(10, 20) * Math.PI / 180, omega: 0, fuel, rcs: T.rcs, throttle: 0.3, t: 0};
  const relics = (RELICS[site.id] || []).map(rel => ({...rel}));
  if (rilleX !== null) relics.push({...RILLE_NOTE, x: rilleX});
  return {W, ground: g, boulders, craters, target, start, alarms, site, tier, pads, relics};
}
