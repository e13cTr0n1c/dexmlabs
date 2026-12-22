// Physics and balance tests: node booster-landing-game/tests/run.mjs
import assert from 'assert/strict'; import fs from 'fs';
const P = await import('../js/physics.js'), {LEVELS, level} = await import('../js/levels.js'), {fly} = await import('./pilot.mjs');
let pass = 0, fail = 0; const t = async (n, f) => { try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + e.message); } };
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`);
const still = {level: {...LEVELS[0], wind: {base: 0, gust: 0, turb: 0}, sea: {heave: 0, pitch: 0, period: 9}}, waves: [], rolls: [], gusts: [], turb: [], deck: {half: 45, h: 3.2}};
const st = o => ({x: 5000, y: 20000, vx: 0, vy: 0, angle: 0, omega: 0, gimbal: 0, fuel: 2000, rcs: 100, throttle: 0, legs: 0, legsOut: false, legsBroken: false, heat: 0, t: 0, ...o});
await t('Throttle: off, then 40% to 100% in 5% steps', () => { assert.equal(P.throttleUp(0), 0.4); assert.equal(P.throttleUp(0.95), 1); assert.equal(P.throttleUp(1), 1); assert.equal(P.throttleDown(0.4), 0); assert.equal(P.throttleDown(0.6), 0.55); });
await t('Hover sits between 40% and 100%, so you can come down gently or stop', () => { const h = P.hoverThrottle(P.DRY + 3000); assert.ok(h > 0.4 && h < 0.7, h); assert.ok(P.THRUST * 0.4 < P.DRY * P.G); });
await t('Hover thrust holds vertical speed in near vacuum', () => { let s = st(); s.throttle = P.hoverThrottle(P.DRY + s.fuel); s = P.step(still, s); near(s.vy, 0, 2e-3, 'vy'); });
await t('Free fall high up: v = g t', () => { let s = st({y: 26000}); for (let i = 0; i < 60; i++) s = P.step(still, s); near(s.vy, -9.81, 0.05, 'vy'); });
await t('Thick air: the booster settles near 140 m/s', () => { let s = st({y: 3000, vy: -200}); for (let i = 0; i < 60 * 15 && s.y > 400; i++) s = P.step(still, s); assert.ok(-s.vy > 120 && -s.vy < 160, s.vy); });
await t('Q/E rate command with attitude hold and a 40° limit, using gas', () => { let s = st(); for (let i = 0; i < 30; i++) s = P.step(still, s, {rot: 1}); assert.ok(s.angle > 0 && s.rcs < 100); for (let i = 0; i < 60; i++) s = P.step(still, s); const a = s.angle; for (let i = 0; i < 120; i++) s = P.step(still, s); near(s.angle, a, 1e-9, 'holds'); near(s.omega, 0, 1e-9, 'stopped'); for (let i = 0; i < 600; i++) s = P.step(still, s, {rot: 1}); near(s.angle, P.RCS.limit, 1e-9, 'limit'); });
await t('Gimbal pushes sideways only when the engine burns', () => { let s = st({throttle: 0.6}); for (let i = 0; i < 60; i++) s = P.step(still, s, {gim: 1}); assert.ok(s.vx > 0.3, s.vx); let u = st(); for (let i = 0; i < 60; i++) u = P.step(still, u, {gim: 1}); near(u.vx, 0, 1e-9, 'off'); });
await t('Grid fins: leaning while falling glides you the way you lean', () => { for (const d of [1, -1]) { let s = st({y: 2000, vy: -130, angle: d * 0.15}); for (let i = 0; i < 120; i++) s = P.step(still, s); assert.equal(Math.sign(s.vx), d); } });
await t('Legs: take time, and tear off above 90 m/s', () => { let s = P.deployLegs(st({vy: -50})); for (let i = 0; i < 60; i++) s = P.step(still, s); assert.ok(s.legs > 0.5 && s.legs < 1); let f = P.deployLegs(st({vy: -120})); f = P.step(still, f); assert.equal(f.legsBroken, true); });
await t('Touchdown limits: 4 m/s, 2 m/s sliding, 8° to the deck, legs down and on the deck', () => { const d = {x: 0, half: 45}, ok = {x: 0, legs: 1, legsBroken: false};
  assert.equal(P.touchdownFault(ok, d, 3.9, 1.9, 0.13), null); assert.equal(P.touchdownFault(ok, d, 4.1, 0, 0).k, 'hard'); assert.equal(P.touchdownFault(ok, d, 1, 2.1, 0).k, 'side'); assert.equal(P.touchdownFault(ok, d, 1, 0, 0.15).k, 'tilt');
  assert.equal(P.touchdownFault({...ok, legs: 0}, d, 1, 0, 0).k, 'nolegs'); assert.equal(P.touchdownFault({...ok, x: 40}, d, 1, 0, 0).k, 'edge'); });
await t('The deck heaves and pitches more on each level', () => { const r = LEVELS.filter(L => L.kind === 'ship').map(L => { const w = P.makeWorld(L, 5); let m = 0, p = 0; for (let k = 0; k < 600; k++) { const d = P.deck(w, k / 10); m = Math.max(m, Math.abs(d.y - w.deck.h)); p = Math.max(p, Math.abs(d.pitch)); } return [m, p]; }); for (let i = 1; i < r.length; i++) assert.ok(r[i][0] > r[i - 1][0] && r[i][1] > r[i - 1][1]); });
await t('Night and storm start supersonic; storm cooks you with no entry burn', () => { for (const id of ['night', 'storm']) assert.ok(-level(id).start.vy > 340); const w = P.makeWorld(level('storm'), 3); let s = {...w.start}; while (!s.done && s.y > 1500) s = P.step(w, s); assert.equal(s.fault?.k, 'heat'); });
await t('A careful autopilot lands nearly every flight on every level', () => { for (const L of LEVELS) { let ok = 0; for (let k = 0; k < 20; k++) if (fly(P.makeWorld(L, k * 7919 + 3)).landed) ok++; assert.ok(ok >= (L.id === 'storm' || L.id === 'catch-night' ? 16 : 19), `${L.id} ${ok}/20`); } });
await t('A late, sloppy, 5%-step "decent player" lands Calm most tries, and it gets harder', () => { const rate = L => { let ok = 0; for (let k = 0; k < 30; k++) if (fly(P.makeWorld(L, k * 7919 + 3), {steps: true, lag: 0.35, err: 0.15, every: 6, rand: P.rng(k)}).landed) ok++; return ok / 30; };
  const ship = LEVELS.filter(L => L.kind === 'ship'), r = ship.map(rate); console.log('    human-ish success', ship.map((L, i) => `${L.id} ${Math.round(r[i] * 100)}%`).join(', ')); assert.ok(r[0] >= 0.75, 'calm'); assert.ok(r[0] >= r[1] && r[1] >= r[2] && r[2] > r[3], 'each level harder'); });
await t('Score rewards softness, centring and fuel, and pays more on harder levels', () => { const w = P.makeWorld(LEVELS[0], 3), s = fly(w); assert.ok(s.landed); const sc = P.score(s, w);
  assert.ok(P.score({...s, touch: {...s.touch, dist: 30}}, w) < sc); assert.ok(P.score({...s, touch: {...s.touch, impact: 3.5}}, w) < sc); assert.ok(P.score({...s, fuel: s.fuel + 500}, w) > sc);
  assert.ok(P.score(s, {...w, level: LEVELS[3], fuel: w.fuel}) > sc * 2.5); assert.equal(P.score({...s, landed: false}, w), 0); });
await t('Tower: no legs, the ground or the tower ends it, and a careful pilot catches it', () => { const w = P.makeWorld(level('catch-calm'), 3); assert.equal(w.v.legs, false);
  let s = {...w.start, x: 0, y: 5, vy: -5}; s = P.step(w, s); for (let i = 0; i < 120 && !s.done; i++) s = P.step(w, s); assert.equal(s.fault.k, 'ground');
  let u = {...w.start, x: -25, y: 60, vy: -1, vx: 0}; u = P.step(w, u); assert.equal(u.fault.k, 'tower'); });
await t('Tower: the arms close on the pins inside the window, miss and reopen outside it, and clip the body when the pins are off', () => { const w = P.makeWorld(level('catch-calm'), 3);
  const hov = o => ({...w.start, x: 0, vx: 0, vy: 0, angle: 0, y: P.TOWER.armY - w.v.pin, throttle: P.hoverThrottle(w.v.dry + w.start.fuel, w.v), ...o});
  let s = P.closeArms(hov()); for (let i = 0; i < 90 && !s.done; i++) { s.throttle = P.hoverThrottle(w.v.dry + s.fuel, w.v); s = P.step(w, s); } assert.equal(s.caught, true); assert.ok(P.score(s, w) > 0);
  let m = P.closeArms(hov({x: 20})); for (let i = 0; i < 60 && !m.done; i++) { m.throttle = P.hoverThrottle(w.v.dry + m.fuel, w.v); m = P.step(w, m); } assert.equal(m.misses, 1); assert.ok(!m.done);
  let c = P.closeArms(hov({y: P.TOWER.armY - w.v.pin + 10})); for (let i = 0; i < 60 && !c.done; i++) { c.throttle = P.hoverThrottle(w.v.dry + c.fuel, w.v); c = P.step(w, c); } assert.equal(c.fault?.k, 'clip'); });
await t('Arm assist closes the arms for you and pays less', () => { const L = level('catch-calm'), a = P.makeWorld(L, 3, {assist: true}), m = P.makeWorld(L, 3); const sa = fly(a), sm = fly(m); assert.ok(sa.caught && sm.caught); assert.ok(P.score(sa, a) < P.score(sm, m)); });
await t('Every level has 25 to 30% more fuel than the first version', () => { const old = {calm: 3600, windy: 3800, night: 4600, storm: 5400}; for (const [id, f] of Object.entries(old)) { const r = level(id).fuel / f; assert.ok(r >= 1.25 && r <= 1.3, id + r); } });
await t('Page: title, structured data, the fan-made notice and no dashes', () => { const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const re of [/<title>Booster Landing Game/, /"@type": "VideoGame"/, /"@type": "FAQPage"/, /og:image/, /Content-Security-Policy/, /cloudflareinsights/]) assert.match(h, re);
  const note = 'Independent fan-made game inspired by real reusable rockets. Not affiliated with or endorsed by SpaceX.';
  assert.ok(h.split(note).length - 1 >= 2, 'notice on the title and the footer'); assert.match(h, /class="footer-disclaimer">Independent fan-made game/); assert.ok(!/spacex/i.test(h.split(note).join('')), 'SpaceX only in the notice');
  const text = h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' '); assert.ok(!/[\u2013\u2014]|\s-\s/.test(text)); });
// Ship Catch and Double Catch
await t('Ship Catch: the ship starts flat in a belly flop, falls at about 90 m/s in thick air, and the flaps glide and brake it', () => { const L = level('ship-catch'), w = P.makeWorld(L, 3);
  assert.equal(w.v.id, 'ship'); assert.equal(w.kind, 'tower'); near(w.start.angle * P.DEG, -90, 1e-9, 'flat'); assert.ok(w.fuel < P.makeWorld(level('catch-calm'), 3).fuel / 3, 'a small landing burn only');
  const calm = {...w, level: {...L, wind: {base: 0, gust: 0, turb: 0}}};
  let s = {...w.start, y: 2500, vx: 0, vy: -60}; for (let i = 0; i < 60 * 12; i++) s = P.step(calm, s); assert.ok(-s.vy > 75 && -s.vy < 105, s.vy); near(s.vx, 0, 0.5, 'no drift flat');
  for (const [rot, sign] of [[-1, -1], [1, 1]]) { let u = {...w.start, y: 2500, vx: 0, vy: -90}; for (let i = 0; i < 60 * 2; i++) u = P.step(calm, u, {rot}); for (let i = 0; i < 60 * 4; i++) u = P.step(calm, u); assert.equal(Math.sign(u.vx), sign, `rot ${rot} vx ${u.vx}`); }
  let a = {...w.start, y: 2500, vx: 0, vy: -90}, b = {...a}; for (let i = 0; i < 60 * 6; i++) { a = P.step(calm, a, {gim: -1}); b = P.step(calm, b, {gim: 1}); } assert.ok(-a.vy > -b.vy + 5, `tucked ${a.vy} spread ${b.vy}`); assert.equal(a.gimbal, 0); });
await t('Ship Catch: lit, the gimbal flips it upright in a few seconds; unlit it pitches at the booster rate and holds its angle', () => { const w = P.makeWorld(level('ship-catch'), 3);
  let s = {...w.start, y: 900, vy: -90, throttle: 1}, n = 0; while (s.angle < -0.1 && n < 600) { s = P.step(w, s, {rot: 1}); n++; } assert.ok(n / 60 < 3.5, `flip ${n / 60} s`); assert.ok(s.angle > -0.1);
  let u = {...w.start, y: 3000}; for (let i = 0; i < 60; i++) u = P.step(w, u, {rot: 1}); assert.ok(u.angle * P.DEG > -84 && u.angle * P.DEG < -80, u.angle * P.DEG); for (let i = 0; i < 60; i++) u = P.step(w, u); const a = u.angle; for (let i = 0; i < 60; i++) u = P.step(w, u); near(u.angle, a, 0.01, 'holds'); });
await t('Ship Catch: a careful pilot catches it, and catching scores like the tower with a ×3 level', () => { const L = level('ship-catch'); let ok = 0; for (let k = 0; k < 20; k++) { const w = P.makeWorld(L, k * 7919 + 3), s = fly(w); if (s.caught && P.score(s, w) > 0) ok++; } assert.ok(ok >= 18, `${ok}/20`);
  const w = P.makeWorld(L, 3), s = fly(w); assert.ok(s.caught); assert.ok(Math.abs(s.angle) < P.CATCH.tilt); assert.equal(P.parts(s, w).mult, 3); });
await t('Ship Catch: a late, sloppy "decent player" still catches it a fair share of the time', () => { const L = level('ship-catch'); let ok = 0; for (let k = 0; k < 30; k++) if (fly(P.makeWorld(L, k * 7919 + 3), {steps: true, lag: 0.35, err: 0.15, every: 6, rand: P.rng(k)}).caught) ok++; console.log(`    human-ish ship catch ${Math.round(ok / 30 * 100)}%`); assert.ok(ok / 30 >= 0.5, ok); });
await t('Ship Catch fails: no flip hits the ground flat, a flip over the tower hits it, a late flip cannot stop, and the arms clip a ship out of the window', () => { const w = P.makeWorld(level('ship-catch'), 3);
  let s = {...w.start}; for (let i = 0; i < 60 * 400 && !s.done; i++) s = P.step(w, s); assert.equal(s.fault.k, 'ground'); assert.match(s.fault.text, /before it flipped/);
  let t2 = {...w.start, x: -10, y: 120, vx: 0, vy: -10}; t2 = P.step(w, t2); assert.equal(t2.fault?.k, 'tower'); assert.match(t2.fault.text, /flat on your belly/);
  let l = {...w.start, x: 30, y: 150, vx: 0, vy: -90, throttle: 1}; for (let i = 0; i < 60 * 30 && !l.done; i++) l = P.step(w, l, {rot: l.angle < 0 ? 1 : 0}); assert.ok(!l.caught && ['ground', 'tower'].includes(l.fault.k), l.fault?.k);
  const hov = o => ({...w.start, angle: 0, x: 0, vx: 0, vy: 0, y: P.TOWER.armY - w.v.pin, throttle: P.hoverThrottle(w.v.dry + w.start.fuel, w.v), ...o});
  let c = P.closeArms(hov()); for (let i = 0; i < 90 && !c.done; i++) { c.throttle = P.hoverThrottle(w.v.dry + c.fuel, w.v); c = P.step(w, c); } assert.equal(c.caught, true);
  let m = P.closeArms(hov({y: P.TOWER.armY - w.v.pin + 10})); for (let i = 0; i < 90 && !m.done; i++) { m.throttle = P.hoverThrottle(w.v.dry + m.fuel, w.v); m = P.step(w, m); } assert.equal(m.fault?.k, 'clip'); assert.match(m.fault.text, /side of the ship/);
  let tl = P.closeArms(hov({angle: 10 * Math.PI / 180})); for (let i = 0; i < 60 && !tl.done; i++) { tl.throttle = P.hoverThrottle(w.v.dry + tl.fuel, w.v); tl = P.step(w, tl); } assert.ok(!tl.caught); });
await t('Double Catch: the booster stage then the ship, both catchable by the careful pilot', () => { const D = level('double-catch'); assert.deepEqual(D.double, ['double-booster', 'ship-catch']); const b = level('double-booster');
  assert.equal(b.vehicle, 'sh'); assert.equal(b.mission, 'shipcatch'); assert.ok(!LEVELS.includes(b)); for (const id of D.double) { const w = P.makeWorld(level(id), 11), s = fly(w); assert.ok(s.caught, id); } });
await t('Names: no real vehicle names on the levels, missions or vehicles', async () => { const {MISSIONS} = await import('../js/levels.js'); const txt = JSON.stringify([LEVELS, MISSIONS, P.VEHICLES]) + fs.readFileSync(new URL('../js/draw-vehicles.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  assert.ok(!/starship|super heavy|spacex|falcon/i.test(txt)); assert.match(txt, /Giant ship/); });
await t('Page: Ship Catch in the description, the FAQ and its schema, the level list and a deep link, Flight 15 named once in the text', () => { const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const meta = h.match(/<meta name="description" content="([^"]+)"/)[1]; assert.match(meta, /ship catch/i); const head = h.slice(0, h.indexOf('</title>')) + h.match(/<meta[^>]+(og|twitter):[^>]+>/g).join('');
  assert.ok(!/starship|super heavy|spacex|falcon|flight 15/i.test(head + meta), 'no product names in the title, meta or share tags');
  const faq = JSON.parse(h.match(/<script type="application\/ld\+json">(\{[^<]*FAQPage[^<]*)<\/script>/)[1]); assert.ok(faq.mainEntity.some(q => /ship catch/i.test(q.name)) && faq.mainEntity.some(q => /Double Catch/.test(q.name)));
  const text = h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' '); assert.equal(text.split('Flight 15').length - 1, 1); assert.match(text, /Ship Catch/); assert.match(h, /\?level=ship-catch/); assert.match(text, /Double Catch, booster then ship/); });
// Daily Drop
const Dd = await import('../js/daily.js'), {dailyLevel} = await import('../js/daily-level.js');
await t('Daily Drop: the UK date, puzzle numbers from 2026-10-20, and the next drop at UK midnight across the clock change', () => {
  assert.equal(Dd.ukDate(new Date('2026-10-19T23:30:00Z')), '2026-10-20'); assert.equal(Dd.ukDate(new Date('2026-12-01T23:30:00Z')), '2026-12-01');
  assert.equal(Dd.puzzleNo('2026-10-20'), 0); assert.equal(Dd.puzzleNo('2026-11-01'), 12); assert.equal(Dd.puzzleNo('2027-10-20'), 365);
  assert.equal(new Date(Dd.nextDrop(new Date('2026-10-20T12:00:00Z'))).toISOString(), '2026-10-20T23:00:00.000Z');
  assert.equal(new Date(Dd.nextDrop(new Date('2026-10-25T12:00:00Z'))).toISOString(), '2026-10-26T00:00:00.000Z');
  assert.equal(new Date(Dd.nextDrop(new Date('2027-03-28T12:00:00Z'))).toISOString(), '2027-03-28T23:00:00.000Z'); assert.match(Dd.countdown(new Date('2026-10-20T22:00:00Z')), /^1:00:00$/); });
await t('Daily Drop: the same flight all day for everyone, a different one tomorrow, and the levels untouched', () => { const a = dailyLevel('2026-10-21'), b = dailyLevel('2026-10-21'), c = dailyLevel('2026-10-22');
  assert.deepEqual(a, b); assert.notDeepEqual(a.start, c.start); assert.equal(a.no, 1); assert.equal(a.start.jitter, 0); assert.equal(LEVELS.length, 9); assert.ok(!LEVELS.some(L => L.daily));
  assert.deepEqual(P.makeWorld(a, a.seed).start, P.makeWorld(b, b.seed).start); });
await t('Daily Drop: one scored attempt a day is kept, practice never overwrites it', () => { const m = new Map(), ls = {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v)}, S = Dd.makeStore('x', ls);
  assert.equal(S.put('2026-10-21', {score: 900}), true); assert.equal(S.put('2026-10-21', {score: 10}), false); assert.equal(S.get('2026-10-21').score, 900); S.put('2026-10-22', {score: 1}); assert.equal(S.streak('2026-10-22'), 2); });
await t('Daily Drop: mixes ship and tower days with real variety', () => { const ls = Array.from({length: 60}, (_, i) => dailyLevel(Dd.addDays('2026-10-20', i)));
  assert.ok(ls.some(L => L.kind === 'tower') && ls.some(L => L.kind === 'ship')); assert.ok(new Set(ls.map(L => L.start.y)).size > 40); assert.ok(new Set(ls.map(L => L.wind.base)).size > 30); });
await t('Ship Catch theme: 16 to 19 November 2026 is the upper stage, the days either side are not, and the pilot catches each one', () => {
  for (const d of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19']) {
    const L = dailyLevel(d); assert.equal(L.theme, 'ship-catch'); assert.equal(L.vehicle, 'ship'); assert.equal(L.kind, 'tower'); assert.equal(L.start.jitter, 0); assert.equal(L.start.angle, level('ship-catch').start.angle);
    assert.match(L.themeLine, /tower arms/); assert.match(L.themeLine, /orbit/); assert.match(L.blurb, /Ship Catch/);
    assert.ok(!/starship|super heavy|spacex|falcon/i.test(L.themeLine + L.name + L.blurb)); assert.ok(!/[\u2013\u2014]|\s-\s/.test(L.themeLine + L.blurb));
    const s = fly(P.makeWorld(L, L.seed)); assert.ok(s.caught, d + ' ' + s.fault?.k);
  }
  assert.equal(dailyLevel('2026-11-15').theme, undefined); assert.notEqual(dailyLevel('2026-11-20').vehicle, 'ship'); assert.equal(dailyLevel('2026-11-16').no, 27);
});
await t('Daily Drop: the autopilot lands or catches every one of the next 60 drops', () => { const bad = [], from = Dd.ukDate();
  for (let i = 0; i < 60; i++) { const d = Dd.addDays(from, i), L = dailyLevel(d), s = fly(P.makeWorld(L, L.seed)); if (!s.landed || P.score(s, P.makeWorld(L, L.seed)) <= 0) bad.push(`${d} ${L.kind} ${s.fault?.k}`); }
  console.log(`    60 drops from ${from}: ${60 - bad.length} solved`); assert.deepEqual(bad, []); });
// Flight 16: one seeded double catch, booster then a bigger slower ship, and a share line.
const flight = await import('../js/flight16.js');
await t('Flight 16: UTC wind, a bigger slower ship, scoring and share text', async () => {
  assert.equal(flight.utcDate(new Date('2026-12-15T23:30:00Z')), '2026-12-15');
  assert.equal(flight.utcDate(new Date('2026-12-16T00:30:00Z')), '2026-12-16');
  const a = flight.flight16Plan('2026-12-20'), b = flight.flight16Plan('2026-12-20'), c = flight.flight16Plan('2026-12-21');
  assert.equal(a.seed, b.seed); assert.deepEqual(a.stages[0].wind, b.stages[0].wind); assert.deepEqual(a.stages[1].start, b.stages[1].start);
  assert.notDeepEqual(a.stages[0].wind, c.stages[0].wind); assert.equal(a.stages[0].vehicle, 'sh'); assert.equal(a.stages[1].vehicle, 'ship16');
  assert.equal(a.stages[0].start.jitter, 0); assert.equal(a.stages[1].start.jitter, 0); assert.equal(LEVELS.length, 9);
  const ship = P.VEHICLES.ship, big = P.VEHICLES.ship16;
  assert.ok(big.height > ship.height && big.radius > ship.radius && big.side > ship.side, 'bigger, more drag');
  const fall = (v, L) => { const w = P.makeWorld({...L, vehicle: v, wind: {base: 0, gust: 0, turb: 0}}, 3); let s = {...w.start, y: 2500, vx: 0, vy: -40}; for (let i = 0; i < 60 * 14; i++) s = P.step(w, s); return -s.vy; };
  const slow = fall('ship16', level('ship-catch')), fast = fall('ship', level('ship-catch'));
  assert.ok(slow < fast - 8, `ship16 ${slow} vs ship ${fast}`);
  const both = flight.flight16Score({caught: true, score: 2000}, {caught: true, score: 4000});
  assert.equal(both.total, Math.round(6000 * 1.25)); assert.equal(both.booster, 2000); assert.equal(both.ship, 4000);
  const shipOnly = flight.flight16Score({caught: false, score: 1800}, {caught: true, score: 4000});
  assert.equal(shipOnly.total, 4000); assert.ok(shipOnly.total < both.total, 'a missed booster scores lower');
  assert.equal(flight.flight16Score({caught: true, score: 2000}, {caught: false, score: 0}).total, 2000);
  assert.equal(flight.flight16Score({caught: false, score: 0}, {caught: false, score: 0}).total, 0);
  assert.equal(flight.flight16Share({boosterCaught: true, shipCaught: true, score: 8420}), 'Caught both. Flight 16 score: 8,420. 🟩🟩 dexmlabs.app/booster-landing-game/?mode=flight16');
  assert.equal(flight.flight16Share({boosterCaught: true, shipCaught: false, score: 1200}), 'Caught the booster. Flight 16 score: 1,200. 🟩🟥 dexmlabs.app/booster-landing-game/?mode=flight16');
  assert.equal(flight.flight16Share({boosterCaught: false, shipCaught: true, score: 800}), 'Caught the ship. Flight 16 score: 800. 🟥🟩 dexmlabs.app/booster-landing-game/?mode=flight16');
  assert.equal(flight.flight16Share({boosterCaught: false, shipCaught: false, score: 0}), 'Missed both. Flight 16 score: 0. 🟥🟥 dexmlabs.app/booster-landing-game/?mode=flight16');
  const shared = [], navShare = {share: async ({text}) => { shared.push(text); }, clipboard: {writeText: async () => { throw new Error('should not copy'); }}};
  assert.equal(await flight.deliverShare('Caught both. Flight 16 score: 8,420.', navShare), 'shared'); assert.equal(shared[0], 'Caught both. Flight 16 score: 8,420.');
  const copied = []; assert.equal(await flight.deliverShare('hi', {clipboard: {writeText: async t => { copied.push(t); }}}), 'copied'); assert.deepEqual(copied, ['hi']);
  assert.equal(await flight.deliverShare('hi', {share: async () => { const e = new Error('no'); e.name = 'AbortError'; throw e; }}), 'cancelled');
  assert.equal(await flight.deliverShare('hi', {}), 'shown');
  assert.equal(flight.flight16Line(new Date('2026-12-15T12:00:00Z')), 'Booster 23 was caught on 21 Dec. Ship 43\'s tower catch is due around 7:46pm GMT today (22 Dec). Now you try the ship.');
  assert.equal(flight.flight16Line(new Date('2026-12-22T22:00:00Z')), 'Booster 23 was caught on 21 Dec. Ship 43\'s tower catch is due around 7:46pm GMT today (22 Dec). Now you try the ship.');
  const later = flight.flight16Line(new Date('2026-12-23T00:30:00Z'));
  assert.match(later, /Booster 23 was caught/); assert.ok(!/today/.test(later)); assert.ok(!/caught the ship|ship was caught/i.test(later)); assert.match(flight.flight16Countdown(new Date('2026-12-15T21:00:00Z')), /^Window opens in 5d 0:00:00$/);
  assert.equal(flight.flight16Countdown(new Date('2026-12-20T21:00:00Z')), ''); assert.equal(flight.flight16Countdown(new Date('2026-12-24T12:00:00Z')), '');
  const meta = flight.flight16Meta(new Date('2026-12-15T12:00:00Z'));
  assert.match(meta.title, /Flight 16: double catch/); assert.match(meta.description, /Ship 43's tower catch is due around 7:46pm GMT today/); assert.match(meta.description, /Not affiliated with SpaceX/);
  assert.match(flight.flight16Meta(new Date('2026-12-23T12:00:00Z')).description, /still here to fly/);
  assert.ok(!/ship was caught|caught the ship/i.test(meta.description));
  const copy = later + flight.flight16Line(new Date('2026-12-20T12:00:00Z')) + meta.description + flight.flight16Share({boosterCaught: true, shipCaught: true, score: 10});
  assert.ok(!/[\u2013\u2014]|\s-\s/.test(copy), 'no dashes');
  for (const d of ['2026-12-15', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-24', '2027-01-04']) {
    const plan = flight.flight16Plan(d);
    for (const L of plan.stages) { const w = P.makeWorld(L, plan.seed), s = fly(w); assert.ok(s.caught, `${d} ${L.id} ${s.fault?.k} x ${s.x?.toFixed?.(0)}`); }
  }
});
await t('Flight 16 page: start card, direct link, hedged line, and mode tags on the flight16 path', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(h, /id="flight16-play"/); assert.match(h, /\?mode=flight16/); assert.match(h, /\?level=ship-catch/); assert.match(h, /Booster 23 was caught on 21 Dec/); assert.match(h, /Ship 43's tower catch is due around 7:46pm GMT today \(22 Dec\)/); assert.match(h, /Now you try the ship/); assert.ok(!/ship was caught|Ship 43 was caught/i.test(h));
  const head = h.slice(0, h.indexOf('</title>')) + (h.match(/<meta[^>]+(og|twitter):[^>]+>/g) || []).join('');
  const meta = h.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(!/starship|super heavy|spacex|falcon|flight 15/i.test(head + meta), 'default title and meta stay clear of product names');
  const text = h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  assert.equal(text.split('Flight 15').length - 1, 1); assert.ok(!/[\u2013\u2014]|\s-\s/.test(text));
  assert.match(text, /Starship Flight 16/);
  const f = fs.readFileSync(new URL('../flight16/index.html', import.meta.url), 'utf8');
  assert.match(f, /property="og:title"/); assert.match(f, /Flight 16: double catch/); assert.match(f, /mode=flight16/); assert.match(f, /og:description/);
  assert.ok(!/[\u2013\u2014]|\s-\s/.test(f.replace(/<[^>]+>/g, ' ')));
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
