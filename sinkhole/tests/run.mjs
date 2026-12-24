// Sinkhole: cities, swallows, rivals and the three modes. Run: node sinkhole/tests/run.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIT, KINDS, TIER_GATES, holeTier, radiusForMass } from '../js/data.mjs';
import { generateCity } from '../js/city.mjs';
import { canEat, canWobble, createMatch, leaderboard, step, summary } from '../js/sim.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const maps = ['downtown', 'park', 'industrial'];
const modes = ['blitz', 'zen', 'chaos'];

function eat(state, obj) {
  let guard = 0;
  while (obj.phase !== 'gone' && guard++ < 200) {
    if (obj.phase !== 'fall') {
      state.hole.x = obj.x;
      state.hole.y = obj.y;
    }
    step(state, 1 / 60);
  }
  return obj.phase === 'gone';
}

test('each city has every tier and every prop, and the same seed repeats', () => {
  for (const map of maps) {
    const city = generateCity(map, 5, 1);
    const tiers = [...new Set(city.objects.map((o) => o.tier))].sort();
    assert.deepEqual(tiers, [1, 2, 3, 4, 5, 6], map);
    for (const kind of Object.keys(KINDS)) {
      assert.ok(city.objects.some((o) => o.kind === kind), map + ' missing ' + kind);
    }
    assert.ok(city.objects.length > 200, map);
  }
  const a = generateCity('downtown', 9, 1);
  const b = generateCity('downtown', 9, 1);
  assert.equal(a.objects.length, b.objects.length);
  assert.equal(a.objects[20].x, b.objects[20].x);
  assert.equal(a.objects[20].kind, b.objects[20].kind);
  const c = generateCity('downtown', 10, 1);
  const sig = (city) => city.objects.map((o) => o.kind + o.x.toFixed(1) + o.y.toFixed(1)).join('|');
  assert.notEqual(sig(a), sig(c));
  assert.ok(generateCity('park', 5, 1).waters.length > 0);
  assert.equal(generateCity('downtown', 5, 1).waters.length, 0);
  assert.equal(generateCity('industrial', 5, 1).waters.length, 0);
  const parkWh = generateCity('park', 5, 1).objects.filter((o) => o.kind === 'warehouse').length;
  const yardWh = generateCity('industrial', 5, 1).objects.filter((o) => o.kind === 'warehouse').length;
  assert.ok(yardWh > parkWh);
});

test('a cone falls in, a bench that is slightly too big only wobbles', () => {
  const state = createMatch({ mode: 'zen', map: 'downtown', seed: 3 });
  assert.equal(state.hole.tier, 1);
  assert.equal(holeTier(radiusForMass(0)), 1);
  const cone = state.objects.find((o) => o.kind === 'cone');
  assert.equal(canEat(state.hole.r, cone.r), true);
  assert.equal(eat(state, cone), true);
  assert.ok(state.hole.mass >= cone.mass);
  assert.equal(state.eaten, 1);
  assert.equal(state.biggest.name, 'Cone');

  const bench = state.objects.find((o) => o.kind === 'bench' && o.phase === 'idle');
  state.hole.r = bench.r / (FIT * 1.08);
  state.hole.x = bench.x;
  state.hole.y = bench.y;
  assert.equal(canEat(state.hole.r, bench.r), false);
  assert.equal(canWobble(state.hole.r, bench.r), true);
  step(state, 1 / 60);
  assert.ok(bench.wobble > 0);
  assert.equal(bench.phase, 'idle');
});

test('swallowing grows the hole from tier 1 to tier 6', () => {
  const state = createMatch({ mode: 'zen', map: 'downtown', seed: 6 });
  assert.equal(state.hole.tier, 1);
  let guard = 0;
  while (state.hole.tier < 6 && guard++ < 5000) {
    const obj = state.objects
      .filter((o) => (o.phase === 'idle' || o.phase === 'pull') && canEat(state.hole.r, o.r))
      .sort((a, b) => a.r - b.r)[0];
    assert.ok(obj, 'nothing left that fits at tier ' + state.hole.tier + ' r ' + state.hole.r);
    assert.equal(eat(state, obj), true, obj.kind);
  }
  assert.equal(state.hole.tier, 6);
  assert.ok(state.hole.r + 1e-6 >= TIER_GATES[5]);
  assert.ok(state.bestCombo >= 2);
  assert.ok(state.score > 0);
});

test('rival holes roam, and a bigger hole swallows a smaller one', () => {
  const state = createMatch({ mode: 'blitz', map: 'downtown', seed: 8 });
  assert.equal(state.rivals.length, 5);
  const starts = state.rivals.map((r) => r.x);
  for (let i = 0; i < 120; i++) step(state, 1 / 60);
  assert.ok(state.rivals.some((r, i) => Math.abs(r.x - starts[i]) > 5 || r.down > 0));

  const hunt = createMatch({ mode: 'blitz', map: 'park', seed: 2 });
  const cone = hunt.objects.find((o) => o.tier === 1);
  const rival = hunt.rivals[0];
  hunt.hole.x = 80;
  hunt.hole.y = 80;
  rival.x = cone.x;
  rival.y = cone.y;
  rival.mass = 30;
  rival.r = radiusForMass(30);
  rival.displayR = rival.r;
  for (let i = 0; i < 90 && cone.phase !== 'gone'; i++) step(hunt, 1 / 60);
  assert.ok(cone.phase === 'gone' || cone.phase === 'fall' || cone.phase === 'pull');

  const duel = createMatch({ mode: 'blitz', map: 'industrial', seed: 4 });
  const big = duel.rivals[0];
  const small = duel.rivals[1];
  big.mass = 400;
  big.r = radiusForMass(400);
  small.mass = 2;
  small.r = radiusForMass(2);
  big.x = small.x = 500;
  big.y = small.y = 500;
  duel.hole.x = 2200;
  duel.hole.y = 2200;
  const before = big.mass;
  step(duel, 1 / 60);
  assert.ok(small.down > 0);
  assert.ok(big.mass > before);

  const you = createMatch({ mode: 'blitz', map: 'downtown', seed: 1 });
  const prey = you.rivals[2];
  prey.mass = 2;
  prey.r = radiusForMass(2);
  you.hole.mass = 180;
  you.hole.r = radiusForMass(180);
  you.hole.x = prey.x;
  you.hole.y = prey.y;
  you.pointer.active = false;
  step(you, 1 / 60);
  assert.ok(prey.down > 0);
  assert.ok(you.hole.mass > 180);
  assert.ok(you.events.some((e) => e.type === 'rival') || you.score > 0);
});

test('blitz keeps a clock and a leaderboard, zen reaches 100 percent, chaos is faster and denser', () => {
  const blitz = createMatch({ mode: 'blitz', map: 'downtown', seed: 12 });
  assert.equal(blitz.timeLeft, 120);
  assert.equal(leaderboard(blitz).length, 6);
  assert.equal(leaderboard(blitz).filter((r) => r.you).length, 1);
  for (let i = 0; i < 60; i++) step(blitz, 1 / 60);
  assert.ok(Math.abs(blitz.timeLeft - 119) < 0.02);
  blitz.timeLeft = 0.01;
  step(blitz, 1 / 60);
  assert.equal(blitz.phase, 'end');
  const sum = summary(blitz);
  assert.ok(sum.rank >= 1 && sum.rank <= 6);

  const chaos = createMatch({ mode: 'chaos', map: 'downtown', seed: 12 });
  const calm = createMatch({ mode: 'blitz', map: 'downtown', seed: 12 });
  assert.equal(chaos.timeLeft, 90);
  assert.ok(chaos.growth > calm.growth);
  assert.ok(chaos.speed > calm.speed);
  assert.ok(chaos.objects.length > calm.objects.length);
  const biteA = calm.objects.find((o) => o.tier === 1);
  const biteB = chaos.objects.find((o) => o.tier === 1);
  assert.equal(eat(calm, biteA), true);
  assert.equal(eat(chaos, biteB), true);
  assert.ok(chaos.hole.r > calm.hole.r);

  const zen = createMatch({ mode: 'zen', map: 'park', seed: 7 });
  assert.equal(zen.timeLeft, null);
  assert.equal(zen.rivals.length, 0);
  let guard = 0;
  while (zen.phase === 'play' && guard++ < 8000) {
    const obj = zen.objects
      .filter((o) => (o.phase === 'idle' || o.phase === 'pull') && canEat(zen.hole.r, o.r))
      .sort((a, b) => a.r - b.r)[0];
    assert.ok(obj, 'stuck at r ' + zen.hole.r);
    assert.equal(eat(zen, obj), true, obj.kind);
  }
  assert.equal(zen.phase, 'clear');
  assert.ok(zen.cleared > 0.999);
  assert.equal(summary(zen).cleared > 0.999, true);
});

test('a swallow tips in 3D and drops below the street', () => {
  const state = createMatch({ mode: 'zen', map: 'downtown', seed: 3 });
  const cone = state.objects.find((o) => o.kind === 'cone');
  state.pointer.active = false;
  let dropped = false;
  let tipped = false;
  let guard = 0;
  while (cone.phase !== 'gone' && guard++ < 200) {
    if (cone.phase !== 'fall') {
      state.hole.x = cone.x;
      state.hole.y = cone.y;
    }
    step(state, 1 / 60);
    if (cone.py < -1) dropped = true;
    if (cone.tilt > 0.25) tipped = true;
  }
  assert.equal(cone.phase, 'gone');
  assert.equal(dropped, true);
  assert.equal(tipped, true);
  assert.ok(state.hole.mass >= cone.mass);

  const tower = createMatch({ mode: 'zen', map: 'downtown', seed: 6 });
  const block = tower.objects.find((o) => o.kind === 'tower');
  tower.hole.mass = 700;
  tower.hole.r = radiusForMass(700);
  tower.hole.displayR = tower.hole.r;
  tower.pointer.active = false;
  let lean = 0;
  guard = 0;
  while (block.phase !== 'gone' && guard++ < 200) {
    if (block.phase !== 'fall') {
      tower.hole.x = block.x;
      tower.hole.y = block.y;
    }
    step(tower, 1 / 60);
    if (block.tilt > lean) lean = block.tilt;
  }
  assert.equal(block.phase, 'gone');
  assert.ok(lean > 0.3, 'tower tilt ' + lean);
});

test('modes run without throwing, and the page is a local 3D bundle', () => {
  for (const mode of modes) {
    for (const map of maps) {
      const state = createMatch({ mode, map, seed: 4 });
      for (let i = 0; i < 30; i++) step(state, 1 / 60);
    }
  }
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const view = fs.readFileSync(path.join(root, 'js/render.mjs'), 'utf8');
  assert.match(html, /src="\.\/js\/bundle\.js"/);
  assert.equal(/unpkg|jsdelivr|skypack|esm\.sh|cdnjs/.test(html), false);
  assert.match(view, /stencil:\s*true/);
  assert.match(view, /EqualStencilFunc/);
  assert.match(view, /BackSide/);
  assert.ok(fs.existsSync(path.join(root, 'js/bundle.js')));
});

test('page copy has no dash punctuation and none of the blocked tokens', () => {
  const banned = ['F' + '1', '+' + '44', '78' + '51', 'Cho' + 'pin', 'LAUNCH' + '25', 'Jor' + 'ja', 'Art' + 'hur', 'Jo' + 'nes'];
  const files = [];
  (function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) {
        if (name === 'node_modules') continue;
        walk(p);
      }
      else if (name !== 'bundle.js' && name !== 'package-lock.json') files.push(p);
    }
  })(root);
  let html = '';
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const word of banned) assert.equal(text.includes(word), false, path.basename(file) + ' has ' + word);
    assert.equal(/[\u2013\u2014]/.test(text), false, file);
    if (file.endsWith('index.html')) html = text;
  }
  const visible = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  assert.equal(/\s-\s/.test(visible), false);
  assert.match(html, /dexm-homebar/);
  assert.match(html, /href="https:\/\/dexmlabs\.app\/"/);
});
