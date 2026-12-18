import assert from 'assert/strict';
import fs from 'fs';
const L = await import('../js/lm.js'), G = await import('../js/game.js'), S = await import('../js/sites.js'), P = await import('./pilot.mjs');
let pass = 0, fail = 0; const t = async (n, f) => { try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + e.message); } };
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`);
const flat = {W: 2400, ground: new Float32Array(2401), boulders: [], target: 0};
const st = o => ({x: 0, y: 1000, vx: 0, vy: 0, angle: 0, omega: 0, fuel: 0, rcs: 50, throttle: 0, t: 0, ...o});
await t('Free fall with the engine off: v = g t and h = h0 minus half g t squared', () => { let s = st(); for (let i = 0; i < 300; i++) s = L.step(flat, s); near(s.vy, -16.2, 0.01, 'v'); near(s.y, 1000 - 0.5 * 1.62 * 100, 1, 'h'); });
await t('Hover: thrust equal to weight holds vertical speed, and it lies between two detents', () => {
  let s = st({fuel: 400}); s.throttle = L.hoverThrottle(L.DRY + s.fuel); s = L.step(flat, s); near(s.vy, 0, 1e-3, 'vy');
  assert.ok(!L.DETENTS.some(d => Math.abs(d - s.throttle) < 0.01), 'hover is not on a detent');
});
await t('Mass flow: thrust over (Isp g0), 14.8 kg/s at full thrust', () => near(L.massFlow(1), 45040 / (311 * 9.80665), 1e-9, 'flow'));
await t('Throttle detents: 10% to 60% in 5% steps, then full, nothing in the forbidden band', () => {
  assert.equal(L.detentUp(0.6), 1); assert.equal(L.detentDown(1), 0.6); assert.equal(L.detentUp(0.25), 0.3); assert.ok(!L.DETENTS.some(d => d > 0.6 && d < 1));
});
await t('Tilting moves you sideways: 20° at hover thrust gives a = T sin(a) / m', () => { let s = st({fuel: 400, angle: 20 / 57.2958}); s.throttle = L.hoverThrottle(L.DRY + 400); const a = s.throttle * L.THRUST * Math.sin(s.angle) / (L.DRY + 400); s = L.step(flat, s, {}, 0.1); near(s.vx, a * 0.1, 1e-3, 'ax'); });
await t('RCS: rotation is rate limited to 10°/s, attitude stops at 45°, translation is about 0.1 m/s²', () => {
  let s = st({fuel: 400}); for (let i = 0; i < 300; i++) s = L.step(flat, s, {rot: 1}); near(s.omega, 0, 1e-9, 'stopped'); near(s.angle, L.LIMITS.attitude, 1e-9, 'limit'); assert.ok(s.rcs < 50);
  let u = st({fuel: 400}); u = L.step(flat, u, {trans: 1}, 1); near(u.vx, 890 / (L.DRY + 400), 1e-3, 'trans');
});
await t('RCS plume sits opposite the direction of travel, and the physics agrees', () => {
  for (const d of [1, -1]) { let u = st({fuel: 400}); u = L.step(flat, u, {trans: d}, 1); assert.equal(Math.sign(u.vx), d, 'trans moves that way');
    const j = L.rcsJets({trans: d}); assert.equal(j.length, 2); assert.ok(j.every(q => q.side === -d), 'plume on the far side'); }
  for (const d of [1, -1]) { let u = st({fuel: 400}); for (let i = 0; i < 30; i++) u = L.step(flat, u, {rot: d}); assert.equal(Math.sign(u.angle), d, 'rot turns that way');
    const j = L.rcsJets({rot: d}), top = j.find(q => q.level === 'top'), bot = j.find(q => q.level === 'bottom'); assert.equal(top.side, -d, 'top jet pushes the top the right way'); assert.equal(bot.side, d); }
  assert.deepEqual(L.rcsJets({}), []);
});
await t('Touchdown limits: 3 m/s, 1.2 m/s sideways, 6° tilt, 12° slope, 0.6 m boulder', () => {
  assert.equal(L.touchdownFault(flat, 0, 2.9, 1.1, 0.1), null);
  assert.equal(L.touchdownFault(flat, 0, 3.1, 0, 0).k, 'hard'); assert.equal(L.touchdownFault(flat, 0, 1, 1.3, 0).k, 'side'); assert.equal(L.touchdownFault(flat, 0, 1, 0, 0.12).k, 'tilt');
  const slope = {...flat, ground: Float32Array.from({length: 2401}, (_, i) => i * 2 * Math.tan(15 / 57.3))}; assert.equal(L.touchdownFault(slope, 0, 1, 0, 0).k, 'slope');
  assert.equal(L.touchdownFault({...flat, boulders: [{x: 2, w: 2, h: 1}]}, 0, 1, 0, 0).k, 'boulder');
});
await t('Abort stage: falling at 10 m/s from 150 m, the ascent stage climbs away', () => { let s = L.abort(st({y: 150, vy: -10, fuel: 0})); while (!s.done) s = L.step(flat, s); assert.equal(s.safe, true); });
await t('Abort too low is too late', () => { let s = L.abort(st({y: 3, vy: -8, fuel: 0})); while (!s.done) s = L.step(flat, s); assert.equal(s.safe, undefined); assert.equal(s.fault.k, 'abortcrash'); });
await t('Sites: six real sites, each with a landable target patch, in every tier', () => {
  assert.equal(S.SITES.length, 6); for (const site of S.SITES) for (const tier of Object.keys(S.TIERS)) assert.notEqual(P.spot(S.makeWorld(site, 99, tier)), null, site.id + tier);
});
await t('Tiers: Armstrong has less fuel and more alarms than Cadet; the first alarm is a 1202', () => {
  const c = G.makeLanding({key: '2026-10-20', tier: 'cadet'}).world, a = G.makeLanding({key: '2026-10-20', tier: 'armstrong'}).world;
  assert.ok(L.hoverSeconds(a.start) < L.hoverSeconds(c.start)); assert.equal(c.alarms.length, 0); assert.equal(a.alarms[0].code, 1202);
});
await t('A careful autopilot lands nearly every landing in every tier', () => {
  for (const tier of Object.keys(S.TIERS)) { let ok = 0; for (let k = 0; k < 30; k++) if (P.fly(G.makeLanding({seed: k * 7919, tier}).world).s.landed) ok++; assert.ok(ok >= 25, `${tier} ${ok}`); }
});
await t('Daily: same landing for everyone, sites rotate, scoring by precision and fuel, share grid', () => {
  const d = G.makeLanding({key: '2026-10-20'}); assert.deepEqual(d.world.start, G.makeLanding({key: '2026-10-20'}).world.start);
  assert.notEqual(d.world.site.id, G.makeLanding({key: '2026-10-21'}).world.site.id);
  const {s} = P.fly(d.world); assert.equal(s.landed, true); const sc = G.score(s, 'commander'); assert.ok(sc > 0);
  const far = {...s, touch: {...s.touch, dist: 150}}, close = {...s, touch: {...s.touch, dist: 10}}; assert.ok(G.score(close) > G.score(far) * 2.5);
  assert.ok(G.score({...s, fuel: s.fuel + 100}) > G.score(s)); assert.ok(G.score(s, 'armstrong') > G.score(s, 'cadet'));
  assert.match(G.shareText(s, '#7', 'commander', d.world.site, true), /^Apollo landing #7 Commander, .+\nLanded, \d+ points\n(🟩|🟨|🟥){5}\n/u);
  assert.equal(G.grid({safe: true}), '⬜⬜⬜⬜⬜');
});
await t('Far pads are landable and stay clear of the target', () => {
  for (const site of S.SITES) for (const tier of Object.keys(S.TIERS)) {
    const w = S.makeWorld(site, 99, tier);
    assert.ok(w.pads.length >= 2, site.id);
    for (const p of w.pads) {
      assert.ok(Math.abs(p.x) >= 1300 && Math.abs(p.x) <= w.W - 400, p.id);
      assert.equal(L.touchdownFault(w, p.x, 1, 0, 0), null, p.id + ' ' + tier);
      assert.ok(L.boulderUnder(w, p.x) <= L.LIMITS.boulder, p.id);
      assert.ok(L.slopeAt(w, p.x) < L.LIMITS.slope, p.id);
    }
    assert.notEqual(P.spot(w), null, site.id + tier);
  }
});
await t('Landmarks name the real places, and the copy has no dashes', () => {
  const blob = JSON.stringify(S.PADS) + JSON.stringify(S.RELICS);
  for (const phrase of ['Tranquility Base', 'Surveyor 3', 'Hadley Rille', 'Elbow crater', 'Shorty crater', "Tracy's Rock", 'Taurus Littrow', 'Cone crater']) assert.ok(blob.includes(phrase), phrase);
  const hadley = S.makeWorld(S.SITES.find(s => s.id === 'hadley'), 3, 'commander');
  assert.ok(hadley.relics.some(r => r.name === 'Hadley Rille' && /400 m/.test(r.caption)));
  assert.ok(!/[\u2013\u2014]|\s-\s/.test(blob));
  assert.ok(!/\bA\.?I\b/.test(blob));
});
await t('Records keep an older save and only announce a beaten mark', () => {
  const first = G.foldReach({history: {a: 1}, best: {commander: 10}}, {landed: true, vy: 1.2, far: 840, pad: {id: 'hadley:east', name: 'Elbow crater', caption: 'Elbow'}});
  assert.equal(first.softNew, false); assert.equal(first.farNew, false); assert.equal(first.marked.name, 'Elbow crater');
  assert.deepEqual(first.next.marks, ['hadley:east']); assert.equal(first.next.soft, 1.2); assert.equal(first.next.far, 840);
  const again = G.foldReach({...first.next, tier: 'commander'}, {landed: true, vy: 0.4, far: 2200, pad: {id: 'hadley:east', name: 'Elbow crater', caption: 'Elbow'}});
  assert.equal(again.softNew, true); assert.equal(again.farNew, true); assert.equal(again.again.name, 'Elbow crater'); assert.equal(again.marked, null);
  assert.equal(again.next.soft, 0.4); assert.equal(again.next.far, 2200); assert.deepEqual(again.next.marks, ['hadley:east']);
  const kept = G.foldReach(again.next, {landed: true, vy: 2.2, far: 100});
  assert.equal(kept.next.soft, 0.4); assert.equal(kept.next.far, 2200);
  assert.equal(G.reachLine(again.next), 'Softest touchdown 0.4 m/s. Furthest from the start 2,200 m.');
  assert.equal(G.padUnder({pads: [{id: 'a', x: 2080, land: 40}]}, 2100).id, 'a');
  assert.equal(G.padUnder({pads: [{id: 'a', x: 2080, land: 40}]}, 0), null);
  const main = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("'apollo:stats'") && main.includes('REACH_KEY'));
});
await t('Boulders stay off every pad, with a fair hit inside the rock', () => {
  assert.ok(S.PAD_ZONE >= 60 && S.APPROACH >= 160);
  const densities = ['light', 'normal', 'heavy'];
  let light = 0, heavy = 0;
  for (const site of S.SITES) {
    assert.equal(S.makeWorld(site, 3, 'commander', {density: 'off'}).boulders.length, 0, site.id);
    for (const tier of Object.keys(S.TIERS)) for (const density of densities) for (const seed of [1, 17, 99, 404]) {
      const w = S.makeWorld(site, seed, tier, {density});
      if (density === 'light' && tier === 'commander' && seed === 99) light += w.boulders.length;
      if (density === 'heavy' && tier === 'commander' && seed === 99) heavy += w.boulders.length;
      assert.ok(w.boulders.every(b => Math.abs(b.x - w.target) > S.PAD_ZONE - 1), `${site.id} ${tier} ${density} pad`);
      assert.ok(w.boulders.every(b => b.x < w.target - 240 || b.x > w.target + 60), `${site.id} approach`);
      for (const p of w.pads) {
        assert.ok(w.boulders.every(b => Math.abs(b.x - p.x) > 60), p.id);
        const dir = Math.sign(w.target - p.x) || -1;
        const along = p.x + dir * 150;
        assert.ok(w.boulders.every(b => Math.abs(b.x - along) > 12), p.id + ' corridor');
      }
      for (let i = 0; i < w.boulders.length; i++) for (let j = i + 1; j < w.boulders.length; j++) assert.ok(Math.abs(w.boulders[i].x - w.boulders[j].x) >= 18, 'gap');
      for (const b of w.boulders) {
        const poly = L.boulderSilhouette(b);
        assert.ok(Math.max(...poly.map(p => Math.abs(p.x))) > b.w / 2);
        assert.ok(Math.max(...poly.map(p => p.y)) > b.h);
        for (const pt of [{x: 0, y: b.h * 0.8}, {x: b.w * 0.32, y: b.h * 0.45}, {x: -b.w * 0.32, y: b.h * 0.45}]) assert.ok(L.pointInPoly(pt, poly), 'hit inside rock');
      }
      if (density === 'normal') assert.ok(w.boulders.some(b => b.x > S.PAD_ZONE && b.x < S.PAD_ZONE + 70), 'nearby rock');
    }
    const field = S.makeWorld(site, 5, 'armstrong');
    if (site.field) assert.ok(field.boulders.some(b => b.x < -450 && b.x > -820), 'west field');
    for (const lander of Object.values(L.LANDERS)) {
      const w = S.makeWorld(site, 11, 'commander'); w.lander = lander;
      for (const x of [0, -40, 40, ...w.pads.flatMap(p => [p.x, p.x - 40, p.x + 40])]) assert.equal(L.touchdownFault(w, x, 1, 0, 0), null, `${site.id} ${lander.id} ${x}`);
    }
  }
  assert.ok(heavy > light, `${heavy} vs ${light}`);
});
await t('Four landers fly differently', () => {
  const ids = Object.keys(L.LANDERS);
  assert.equal(new Set(ids).size, 4);
  for (const key of ['mass', 'thrust', 'fuel', 'rcs', 'legs']) assert.equal(new Set(ids.map(id => L.LANDERS[id][key])).size, 4, key);
  assert.ok(L.LANDERS.scout.thrust / L.LANDERS.scout.mass > L.LANDERS.apollo.thrust / L.LANDERS.apollo.mass);
  assert.ok(L.LANDERS.scout.rcs > L.LANDERS.apollo.rcs && L.LANDERS.scout.legs < L.LANDERS.apollo.legs && L.LANDERS.scout.fuel < 1);
  assert.ok(L.LANDERS.cargo.legs > L.LANDERS.apollo.legs && L.LANDERS.cargo.fuel > 1 && L.LANDERS.cargo.mass > L.LANDERS.apollo.mass);
  assert.ok(L.LANDERS.booster.thrust > L.LANDERS.apollo.thrust && L.LANDERS.booster.tilt < 1);
  const kick = id => { let s = st({y: 200, fuel: 80, throttle: 1}); const w = {...flat, lander: L.LANDERS[id]}; s = L.step(w, s, {}, 0.4); return s.vy; };
  assert.ok(kick('scout') > kick('apollo') && kick('apollo') > kick('cargo') && kick('booster') > kick('apollo'));
  let turned = st({y: 50, fuel: 40, rcs: 80});
  const w = {...flat, lander: L.LANDERS.scout};
  for (let i = 0; i < 40; i++) turned = L.step(w, turned, {rot: 1});
  near(turned.omega, L.RCS.rate * L.LANDERS.scout.rcs, 1e-6, 'scout turn');
  for (const lander of Object.values(L.LANDERS)) assert.ok(lander.blurb && !/[\u2013\u2014]|\s-\s/.test(lander.blurb + lander.name));
});
await t('Physics overrides and the four modes', () => {
  const fall = phys => { let s = st({y: 800, fuel: 0, throttle: 0}); const w = {...flat, phys, lander: L.LANDERS.apollo}; for (let i = 0; i < 300; i++) s = L.step(w, s); return s; };
  near(fall({gravity: 0.5}).vy, -8.1, 0.05, 'half g');
  near(fall({wind: 0.4}).vx, 4, 0.05, 'wind');
  let inf = st({y: 100, fuel: 5, throttle: 1}); inf = L.step({...flat, phys: {infinite: true}}, inf, {}, 1); assert.equal(inf.fuel, 5); assert.ok(inf.vy > 0);
  let soft = st({y: 100, fuel: 200, throttle: 1}), hard = {...soft};
  soft = L.step({...flat, phys: {thrust: 0.5}, lander: L.LANDERS.apollo}, soft, {}, 0.5);
  hard = L.step({...flat, phys: {thrust: 2}, lander: L.LANDERS.apollo}, hard, {}, 0.5);
  assert.ok(hard.vy > soft.vy);
  assert.equal(L.touchdownFault({...flat, phys: {hull: 'forgiving'}}, 0, 4.5, 0, 0), null);
  assert.equal(L.touchdownFault({...flat, phys: {hull: 'strict'}}, 0, 2.2, 0, 0).k, 'hard');
  assert.equal(L.touchdownFault({...flat, phys: {hull: 'indestructible'}}, 0, 20, 5, 1), null);
  assert.equal(L.touchdownFault(flat, 0, 3.1, 0, 0).k, 'hard');
  const w = {...flat, mode: 'sandbox', phys: {infinite: true, gravity: 1, hull: 'normal'}};
  let s = st({y: 1, vy: -1, fuel: 30, throttle: 0});
  for (let i = 0; i < 40; i++) s = L.step(w, s);
  assert.equal(s.settled, true); assert.ok(!s.done);
  s.throttle = 1; for (let i = 0; i < 90; i++) s = L.step(w, s);
  assert.ok(s.y > 3 && !s.done, 'lift off');
  let crash = st({y: 8, vy: -12, fuel: 0, throttle: 0});
  for (let i = 0; i < 50; i++) crash = L.step({...flat, mode: 'sandbox', phys: {hull: 'normal'}}, crash);
  assert.equal(crash.done, true); assert.equal(crash.landed, false);
  const classic = G.makeLanding({seed: 4, setup: G.preset('classic')});
  const sand = G.makeLanding({seed: 4, setup: G.preset('sandbox')});
  const low = G.makeLanding({seed: 4, setup: G.preset('lowfuel')});
  const hopper = G.makeLanding({seed: 4, setup: G.preset('hopper')});
  assert.equal(classic.world.mode, 'classic'); assert.equal(classic.world.phys.infinite, false);
  assert.equal(sand.world.mode, 'sandbox'); assert.equal(sand.world.phys.infinite, true);
  assert.equal(low.world.phys.hull, 'strict'); assert.ok(low.world.start.fuel < classic.world.start.fuel * 0.5);
  assert.equal(L.touchdownFault(low.world, 0, 2.4, 0, 0).k, 'hard');
  assert.ok(!L.touchdownFault(classic.world, 0, 2.4, 0, 0) || L.touchdownFault(classic.world, 0, 2.4, 0, 0).k !== 'hard');
  assert.ok(hopper.world.pads.length >= 4);
  assert.equal(G.mayRecordReach(G.preset('classic')), true);
  assert.equal(G.mayRecordReach(G.preset('sandbox')), false);
  assert.equal(G.mayRecordReach({...G.preset('classic'), lander: 'scout'}), false);
  assert.equal(G.mayRecordReach({...G.preset('classic'), phys: {...G.CLASSIC_PHYS, infinite: true}}), false);
  assert.equal(G.mayRecordReach({...G.preset('classic'), phys: {...G.CLASSIC_PHYS, gravity: 0.5}}), false);
  assert.equal(G.mayRecordReach({...G.preset('classic'), phys: {...G.CLASSIC_PHYS, hull: 'indestructible'}}), false);
  const kept = G.recordReach({marks: ['hadley:east'], soft: 0.4, far: 2200}, {landed: true, vy: 0.1, far: 9000, pad: {id: 'x', name: 'X', caption: 'Pad'}}, {...G.preset('classic'), phys: {...G.CLASSIC_PHYS, infinite: true}});
  assert.equal(kept.skipped, true); assert.equal(kept.next.soft, 0.4); assert.equal(kept.next.far, 2200);
  const hop = G.noteLanding({pads: [], streak: 0}, {id: 'a'});
  assert.equal(hop.run.streak, 1); assert.equal(G.noteLanding(hop.run, {id: 'a'}).fresh, false); assert.equal(G.noteLanding(hop.run, {id: 'b'}).run.streak, 2);
  assert.equal(G.refuel({fuel: 10, tank: 100}, 0.6).fuel, 70);
  assert.equal(G.maySaveHopper(G.preset('hopper')), true);
  assert.equal(G.maySaveHopper({...G.preset('hopper'), phys: {...G.preset('hopper').phys, gravity: 0.5}}), false);
  assert.equal(G.maySaveLow(G.preset('lowfuel')), true);
  assert.equal(G.maySaveLow({...G.preset('lowfuel'), phys: {...G.preset('lowfuel').phys, infinite: true}}), false);
  const rangeA = G.makeLanding({seed: 3, setup: {...G.preset('sandbox'), random: true}});
  const rangeB = G.makeLanding({seed: 9, setup: {...G.preset('sandbox'), random: true}});
  assert.equal(rangeA.world.site.id, 'range'); assert.notEqual(rangeA.world.ground[400], rangeB.world.ground[400]);
  assert.equal(L.touchdownFault(rangeA.world, 0, 1, 0, 0), null);
  for (const mode of Object.values(G.MODES)) assert.ok(!/[\u2013\u2014]|\s-\s/.test(mode.name + mode.blurb));
  const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const name of ['Classic mission', 'Free fly', 'Pad hopper', 'Low fuel', 'Apollo LM', 'Scout Hopper', 'Heavy Cargo', 'Tall Booster', 'Reset to classic', 'Infinite fuel', 'Side wind']) assert.ok(page.includes(name), name);
  const main = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.ok(main.includes('mayRecordReach') && main.includes('recordReach'));
  assert.ok(main.includes("id === 'scout'") && main.includes("id === 'cargo'") && main.includes("id === 'booster'"));
  assert.ok(game.includes("'apollo:setup'") && game.includes("'apollo:hopper'") && game.includes("'apollo:lowfuel'"));
});
await t('Page: SEO and copy', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const re of [/<title>Apollo Lunar Landing Game/, /<h1[^>]*>Apollo Lunar Landing Game/, /"@type":\s*"VideoGame"/, /"@type":\s*"FAQPage"/, /og:image/, /data-stl/, /\.\.\/orbit\//, /1202/, /cloudflareinsights/]) assert.match(h, re);
  const text = h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' '); assert.ok(!/[\u2013\u2014]|\s-\s/.test(text)); assert.ok(!/\bA\.?I\b/.test(text));
});
console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
