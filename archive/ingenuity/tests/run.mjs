import assert from 'assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const W = await import('../js/world.js');
const S = await import('../js/sim.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
let pass = 0, fail = 0;
const t = (n, f) => { try { f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } };
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`);

t('places are in order and the pads are flat', () => {
  const ids = W.SITES.map((s) => s.id);
  assert.deepEqual(ids, ['field', 'butler', 'chute', 'seitah', 'delta', 'forks', 'valinor']);
  for (let i = 1; i < W.SITES.length; i++) assert.ok(W.SITES[i].x > W.SITES[i - 1].x);
  for (const s of W.SITES) {
    const sl = Math.abs(W.slope(s.x)) * 180 / Math.PI;
    assert.ok(sl < 2, s.id + ' slope ' + sl.toFixed(2));
    assert.ok(Number.isFinite(W.ground(s.x)), s.id);
  }
});
t('the ripple field has slopes a landing cannot stand on', () => {
  let steep = 0;
  for (let x = 6900; x <= 8000; x += 1) {
    if (Math.abs(x - 7380) < 70) continue;
    if (Math.abs(W.slope(x)) > S.LIMITS.slope) steep++;
  }
  assert.ok(steep > 40, 'steep samples ' + steep);
});
t('the crater walls rise past the floor', () => {
  assert.ok(W.ground(-2300) > W.ground(0) + 30);
  assert.ok(W.ground(8500) > W.ground(7380) + 20);
});
t('hover holds height away from the ground', () => {
  const s = S.startState(0);
  s.mode = 'fly';
  s.y = W.ground(0) + 8;
  s.rpm = 1;
  s.collective = 1 / S.TWR;
  for (let i = 0; i < 180; i++) S.step(s, { collective: 1 / S.TWR, rpm: 1 }, 1 / 60);
  near(s.y - W.ground(s.x), 8, 0.35, 'alt');
  near(s.vy, 0, 0.15, 'vy');
});
t('a lean builds speed towards the delta and the ceiling stops the climb', () => {
  const s = S.startState(400);
  s.mode = 'fly';
  s.y = W.ground(400) + 6;
  s.rpm = 1;
  s.angle = 0.28;
  const hold = (1 / S.TWR) / Math.cos(0.28);
  for (let i = 0; i < 240; i++) S.step(s, { collective: hold, rpm: 1, pitching: true, lean: 0.28 / 0.42 }, 1 / 60);
  assert.ok(s.vx > 3, 'vx ' + s.vx);
  assert.ok(s.vx <= S.VMAX + 0.01, 'cap');
  const c = S.startState(0);
  c.mode = 'fly';
  c.y = W.ground(0) + 4;
  c.rpm = 1;
  for (let i = 0; i < 900; i++) S.step(c, { collective: 1, rpm: 1 }, 1 / 60);
  const alt = c.y - W.ground(c.x);
  assert.ok(alt < S.CEILING + 0.6, 'ceiling ' + alt);
  assert.ok(alt > 15, 'reached ' + alt);
});
t('motors warm in flight and a gentle touchdown cools them', () => {
  const s = S.startState(0);
  s.mode = 'fly';
  s.y = W.ground(0) + 8;
  s.rpm = 1;
  for (let i = 0; i < 300; i++) S.step(s, { collective: 1 / S.TWR, rpm: 1 }, 1 / 60);
  assert.ok(s.heat > 0.02 && s.heat < 0.08, 'heat ' + s.heat);
  s.y = W.ground(s.x) + 0.004;
  s.vy = -0.45;
  s.vx = 0;
  s.angle = 0;
  S.step(s, { collective: 0, rpm: 1 }, 1 / 60);
  assert.equal(s.mode, 'down');
  assert.equal(s.heat, 0);
});
t('a hard hit and a ripple slope both end the hop', () => {
  const hard = S.startState(0);
  hard.mode = 'fly';
  hard.y = W.ground(0) + 0.01;
  hard.vy = -3.2;
  hard.rpm = 1;
  S.step(hard, { collective: 0, rpm: 1 }, 1 / 60);
  assert.equal(hard.mode, 'wreck');
  assert.equal(hard.fault, 'hard');
  let x = 7600;
  for (; x < 8000; x += 0.5) if (Math.abs(W.slope(x)) > S.LIMITS.slope + 0.02) break;
  const rip = S.startState(x);
  rip.mode = 'fly';
  rip.y = W.ground(x) + 0.002;
  rip.vy = -1.1;
  rip.vx = 0;
  rip.angle = 0;
  rip.rpm = 1;
  S.step(rip, { collective: 0, rpm: 1 }, 1 / 30);
  assert.equal(rip.mode, 'wreck');
  assert.equal(rip.fault, 'slope');
});
t('copy has no banned tokens and no dash punctuation', () => {
  const banned = new RegExp(['art', 'hur', 'jo', 'nes', 'cho', 'pin', 'jor', 'ja', 'f', '1', '\\+', '44', '78', '51', 'launch', '25'].reduce((re, part, i) => re + (i % 2 ? part + '|' : part), '').slice(0, -1), 'i');
  const files = ['index.html', 'css/style.css', 'js/world.js', 'js/sim.js', 'js/main.js'];
  for (const f of files) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!banned.test(text), f + ' banned');
    assert.ok(!/[\u2013\u2014]/.test(text), f + ' en or em dash');
  }
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  assert.ok(!/\s-\s/.test(html), 'visible hyphen');
});

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
