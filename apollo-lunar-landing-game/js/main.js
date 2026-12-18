import {step, abort, ground, hoverSeconds, detentUp, detentDown, altitude, LIMITS, rcsJets, LANDERS, boulderSilhouette, readCraft} from './lm.js';
import {makeLanding, score, shareText, grid, streak, londonKey, dayNumber, precision, TIERS, padUnder, reachLine, REACH_KEY, recordReach, mayRecordReach, maySaveHopper, maySaveLow, noteLanding, refuel, padHere, preset, clampSetup, MODES, SETUP_KEY, HOPPER_KEY, LOW_KEY} from './game.js';
const $ = id => document.getElementById(id);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEG = 180 / Math.PI;
const app = {s: null, d: null, keys: {}, raf: 0, last: 0, said: {}, alarm: null, alarmsOk: true, frozen: null, parts: [], shake: 0, tier: 'commander', audio: null, far: 0, burst: false, reaches: null, setup: null, hop: {pads: [], streak: 0}, wasSettled: false, hopperBest: 0, lowBest: 0};
const store = () => read('apollo:stats', {history: {}, best: {}});
const loadReaches = () => { app.reaches = read(REACH_KEY, {marks: [], soft: null, far: null}); return app.reaches; };
function commitReach(ev) {
  const prev = app.reaches || loadReaches();
  const rec = recordReach(prev, ev, app.setup);
  if (!rec.skipped) { app.reaches = {...prev, ...rec.next}; write(REACH_KEY, app.reaches); }
  return rec;
}
function saveSetup() { write(SETUP_KEY, app.setup); }
function saveHopper() {
  if (!maySaveHopper(app.setup)) return;
  const best = Math.max(app.hopperBest || 0, app.hop?.streak || 0);
  if (best > (app.hopperBest || 0)) { app.hopperBest = best; write(HOPPER_KEY, {best}); }
}
function gLabel(v) {
  const table = [[0.2, 'Micro G 0.2x'], [0.5, 'Low G 0.5x'], [1, 'Moon 1x'], [2.3, 'Mars 2.3x'], [6, 'Earth 6x']];
  const hit = table.find(([n]) => Math.abs(n - v) < 0.051);
  return hit ? hit[1] : `${Number(v).toFixed(1)}x`;
}
function windLabel(v) { if (v < 0.03) return 'Off'; if (v < 0.25) return 'Light'; if (v < 0.5) return 'Medium'; return 'Strong'; }
function paintNote() {
  const el = $('setup-note'); if (!el) return;
  el.textContent = mayRecordReach(app.setup) ? 'I save Classic mission records with this setup.' : 'I leave Classic mission records alone with this setup.';
}
function paintBest() {
  const st = store();
  if (app.setup?.mode === 'hopper') $('best').textContent = `Best streak ${app.hopperBest || 0}.`;
  else if (app.setup?.mode === 'lowfuel') $('best').textContent = app.lowBest ? `Best low fuel score ${app.lowBest}.` : 'No low fuel score yet.';
  else $('best').textContent = st.best?.[app.tier] ? `Your best as ${TIERS[app.tier].name}: ${st.best[app.tier]}` : '';
}
function paintButtons() {
  const mode = app.setup.mode;
  const primary = {classic: "Today's landing", sandbox: 'Free fly', hopper: 'Start hopper', lowfuel: 'Low fuel run'};
  const secondary = {classic: 'Practice landing', sandbox: 'New flight', hopper: 'New flight', lowfuel: 'New flight'};
  $('play-daily').innerHTML = `${primary[mode] || primary.classic} <span aria-hidden="true">&rarr;</span>`;
  $('play-practice').textContent = secondary[mode] || secondary.classic;
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  document.querySelectorAll('[data-lander]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lander === app.setup.lander)));
  document.querySelectorAll('[data-hull]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hull === app.setup.phys.hull)));
  document.querySelectorAll('[data-boulders]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.boulders === app.setup.phys.boulders)));
  const end = $('end-flight'); if (end) end.hidden = !(mode === 'sandbox' || mode === 'hopper');
}
function syncForm() {
  const p = app.setup.phys;
  $('phys-g').value = p.gravity; $('g-read').textContent = gLabel(p.gravity);
  $('phys-thrust').value = p.thrust; $('thrust-read').textContent = `${Number(p.thrust).toFixed(1)}x`;
  $('phys-fuel').value = p.fuel; $('fuel-read').textContent = `${Number(p.fuel).toFixed(1)}x`;
  $('phys-infinite').checked = !!p.infinite;
  $('phys-rcs').value = p.rcs; $('rcs-read').textContent = `${Number(p.rcs).toFixed(1)}x`;
  $('phys-wind').value = p.wind; $('wind-read').textContent = windLabel(p.wind);
  $('random-terrain').checked = !!app.setup.random;
  paintButtons(); paintNote(); paintBest();
}
function applyLive() {
  if (!app.d) return;
  app.d.world.phys = app.setup.phys;
  app.d.world.lander = LANDERS[app.setup.lander];
  app.d.world.mode = app.setup.mode;
  app.d.setup = app.setup;
  paintButtons();
}
function dockSetup(close) {
  const panel = $('setup'), dock = $('setup-dock'), home = $('setup-home');
  if (!panel || !dock || !home) return;
  (document.body.dataset.screen === 'game' ? dock : home).appendChild(panel);
  if (close) panel.open = false;
}
function paintRun() {
  const el = $('run-note'); if (!el || !app.s) return;
  const mode = app.setup.mode;
  if (mode === 'hopper') el.textContent = `Streak ${app.hop?.streak || 0}. Best ${Math.max(app.hopperBest || 0, app.hop?.streak || 0)}.`;
  else if (mode === 'sandbox') el.textContent = app.s.settled ? 'Down safe. Throttle up to lift off.' : '';
  else if (mode === 'lowfuel') el.textContent = 'Low fuel. Keep the touchdown strict.';
  else el.textContent = '';
}
function onTouch() {
  const s = app.s;
  if (app.setup.mode === 'hopper') {
    const pad = padHere(app.d.world, s.x);
    const n = noteLanding(app.hop, pad);
    app.hop = n.run;
    if (n.refuel) { const next = refuel(s, 0.6); s.fuel = next.fuel; s.tank = next.tank; say(`Pad ${app.hop.streak}. I topped the tank up.`); }
    else if (pad) say('Already on this pad.');
    else say('Down, off the pads. No fuel from here.');
    saveHopper();
  } else if (app.setup.mode === 'sandbox') say('Down safe. Throttle up to lift off.');
  paintRun();
}
function paintReaches() { const el = $('reaches'); if (el) el.textContent = reachLine(app.reaches || loadReaches()); }
function setTier(t) { app.tier = t; document.querySelectorAll('[data-tier]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tier === t))); const st = store(); st.tier = t; write('apollo:stats', st); paintBest(); }
function say(t) { $('feedback').textContent = t; }
function start(d, keep) {
  cancelAnimationFrame(app.raf); app.d = d; app.s = {...d.world.start}; app.said = {}; app.keys = {}; app.alarm = null; app.alarmsOk = true; app.frozen = null; app.parts = []; app.shake = 0; app.far = 0; app.burst = false; app.wasSettled = false;
  if (!keep) app.hop = {pads: [], streak: 0};
  app.pending = d.world.alarms.map(a => ({...a}));
  $('flight').hidden = false; $('screen-title').hidden = true; document.body.dataset.screen = 'game'; dockSetup(true); scrollTo(0, 0); $('result').hidden = true; $('alarm').hidden = true; say('');
  const w = d.world;
  const head = w.mode === 'classic' && !d.practice ? `Landing #${d.number}` : w.mode === 'classic' ? 'Practice' : (MODES[w.mode]?.name || 'Flight');
  $('flight-h').textContent = `${head}: ${w.site.name}, ${TIERS[d.tier].name}, ${w.lander?.name || 'Apollo LM'}`;
  $('site-note').textContent = `${w.site.mission}. ${w.site.note}`;
  paintButtons(); paintRun();
  $('sky').focus({preventScroll: true});
  sound(true); app.last = performance.now(); app.raf = requestAnimationFrame(loop);
}
function loop(now) {
  const dt = Math.min(0.1, (now - app.last) / 1000); app.last = now; let s = app.s; const w = app.d.world;
  const input = {rot: app.keys.rl ? -1 : app.keys.rr ? 1 : 0, trans: app.keys.tl ? -1 : app.keys.tr ? 1 : 0};
  const n = Math.max(1, Math.round(dt * 60)); for (let k = 0; k < n; k++) s = step(w, s, input, dt / n); app.s = s;
  if (s.settled && !app.wasSettled) onTouch();
  app.wasSettled = !!s.settled;
  app.far = Math.max(app.far, Math.abs(s.x - w.start.x));
  if (!app.alarm && app.pending.length && s.t >= app.pending[0].t && !s.done) { app.alarm = {...app.pending.shift(), at: s.t}; app.frozen = readings(); $('alarm-code').textContent = app.alarm.code; $('alarm').hidden = false; beep(880, 0.25); }
  if (app.alarm && s.t - app.alarm.at > 10) { app.alarmsOk = false; ack(); }
  callouts(s); juice(s, dt); draw(); hud(); paintRun(); sound();
  if (s.done) return finish(); app.raf = requestAnimationFrame(loop);
}
function ack() { if (!app.alarm) return; if (app.s.t - app.alarm.at > 8) app.alarmsOk = false; app.alarm = null; app.frozen = null; $('alarm').hidden = true; say('Go on that alarm.'); }
function callouts(s) {
  const h = hoverSeconds(s), a = altitude(app.d.world, s), c = (k, t) => { if (!app.said[k]) { app.said[k] = 1; say(t); } };
  if (h < 60) c('60', 'Sixty seconds.'); if (h < 30) c('30', 'Thirty seconds.'); if (s.fuel <= 0 && !s.aborted) c('out', 'Out of descent fuel. Abort now, or ride it down.');
  if (s.limit) c('lim', 'Attitude limit, 45°.'); if (a < 30 && !s.aborted) c('dust', 'Picking up some dust.'); if (s.aborted) c('ab', 'Abort stage. Ascent engine firing.');
}
function readings() {
  const s = app.s, w = app.d.world, radar = Math.abs(s.angle) <= LIMITS.radarTilt, craft = readCraft(w);
  const fuel = craft.infinite ? 'Infinite' : `${Math.round(hoverSeconds(s, craft))} s`;
  return {alt: radar ? `${altitude(w, s).toFixed(altitude(w, s) < 100 ? 1 : 0)} m` : 'No data', vy: radar ? `${s.vy.toFixed(1)} m/s` : 'No data', vx: radar ? `${s.vx.toFixed(1)} m/s` : 'No data',
    range: `${Math.abs(s.x - w.target).toFixed(0)} m ${s.x < w.target ? 'ahead' : 'behind'}`, pitch: `${(s.angle * DEG).toFixed(0)}°`, th: s.throttle >= 1 ? 'Full' : `${Math.round(s.throttle * 100)}%`, fuel, rcs: `${Math.round(s.rcs / (s.rcsFull || TIERS[app.d.tier].rcs) * 100)}%`, radar};
}
function hud() {
  const r = app.frozen || readings(), s = app.s, a = altitude(app.d.world, s);
  for (const k of ['alt', 'vy', 'vx', 'range', 'pitch', 'th', 'fuel', 'rcs']) $('h-' + k).textContent = r[k];
  $('h-vy').parentElement.classList.toggle('warn', -s.vy > LIMITS.down && a < 40); $('h-vx').parentElement.classList.toggle('warn', Math.abs(s.vx) > LIMITS.side && a < 40);
  $('h-fuel').parentElement.classList.toggle('warn', hoverSeconds(s) < 30); $('h-pitch').parentElement.classList.toggle('warn', Math.abs(s.angle) > LIMITS.radarTilt);
  $('h-alt').parentElement.classList.toggle('warn', !r.radar); $('sky').classList.toggle('frozen', !!app.frozen);
}
function puff(x, y, vx, vy, life, r) { app.parts.push({x, y, vx, vy, life, max: life, r}); }
function juice(s, dt) {
  const w = app.d.world, a = altitude(w, s);
  if (s.done && s.touch && !s.safe && !app.burst) {
    app.burst = true;
    if (!reduced()) for (let i = 0; i < 26; i++) { const dir = Math.random() < 0.5 ? -1 : 1; puff(s.x + dir * Math.random() * 3, ground(w, s.x), dir * (6 + Math.random() * 22), 2 + Math.random() * 9, 0.9 + Math.random() * 0.4, 1.6 + Math.random() * 2); }
  }
  if (reduced()) { app.parts = []; app.shake = Math.max(0, app.shake - dt * 30); return; }
  if (!s.aborted && !s.done && (s.fuel > 0 || readCraft(w).infinite) && s.throttle > 0.08 && a < 30) {
    const k = (1 - a / 30) * Math.min(1, s.throttle / 0.4), n = k > 0.65 ? 2 : 1;
    for (let i = 0; i < n; i++) { const dir = Math.random() < 0.5 ? -1 : 1; puff(s.x + dir * Math.random() * 1.5, ground(w, s.x) + Math.random() * 0.3, dir * (12 + Math.random() * 34) * k, Math.random() * 2.4 * k, 0.45 + Math.random() * 0.3, 0.9 + Math.random() * 1.5); }
  }
  for (const p of app.parts) { p.life -= dt; p.vy -= 2.2 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  app.parts = app.parts.filter(p => p.life > 0);
  if (app.parts.length > 110) app.parts.splice(0, app.parts.length - 110);
  app.shake = Math.max(0, app.shake - dt * 30);
}
function earthrise(ctx, cx, cy) {
  const R = 34, glow = ctx.createRadialGradient(cx, cy, R * 0.15, cx, cy, R * 1.9);
  glow.addColorStop(0, 'rgba(170,206,255,.2)'); glow.addColorStop(0.5, 'rgba(80,140,220,.1)'); glow.addColorStop(1, 'rgba(80,140,220,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.9, 0, 7); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
  const sea = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  sea.addColorStop(0, '#163e78'); sea.addColorStop(0.42, '#3a7ec2'); sea.addColorStop(1, '#12325f');
  ctx.fillStyle = sea; ctx.fillRect(cx - R - 1, cy - R - 1, R * 2 + 2, R * 2 + 2);
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.beginPath(); ctx.ellipse(cx - 7, cy - 8, 13, 5, 0.45, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 9, cy + 1, 11, 4.2, -0.35, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx - 1, cy + 11, 10, 3.6, 0.15, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(214,228,196,.5)'; ctx.fillRect(cx - 5, cy + 3, 8, 4);
  ctx.fillStyle = 'rgba(0,0,8,.6)'; ctx.beginPath(); ctx.arc(cx - R * 0.7, cy + 1, R * 0.98, 0, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(190,218,255,.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
}
function drawRelic(ctx, kind, px, py) {
  ctx.save(); ctx.translate(px, py); ctx.lineWidth = 1.25; ctx.strokeStyle = '#e4dfd4'; ctx.fillStyle = '#8a857a';
  if (kind === 'flag') { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -16); ctx.stroke(); ctx.fillStyle = '#ece7dc'; ctx.fillRect(1, -16, 8, 5); }
  else if (kind === 'box') { ctx.fillRect(-5, -6, 10, 6); ctx.strokeRect(-5, -6, 10, 6); }
  else if (kind === 'tripod') { ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(-7, 0); ctx.moveTo(0, -14); ctx.lineTo(7, 0); ctx.moveTo(0, -14); ctx.lineTo(0, 0); ctx.moveTo(-2, -14); ctx.lineTo(6, -18); ctx.stroke(); }
  else if (kind === 'rover') { ctx.fillRect(-10, -6, 20, 5); ctx.beginPath(); ctx.arc(-6, 0, 2.4, 0, 7); ctx.arc(6, 0, 2.4, 0, 7); ctx.fill(); ctx.fillRect(4, -11, 1.4, 5); }
  else if (kind === 'cart') { ctx.strokeRect(-7, -6, 14, 5); ctx.beginPath(); ctx.arc(-4, 0, 2, 0, 7); ctx.arc(4, 0, 2, 0, 7); ctx.stroke(); }
  else if (kind === 'plaque') { ctx.fillStyle = '#c8c2b4'; ctx.fillRect(-3.5, -8, 7, 8); }
  else if (kind === 'rock' || kind === 'flat') { ctx.beginPath(); ctx.ellipse(-4, -2, 5, 3, 0, Math.PI, 0); ctx.ellipse(4, -1.5, 3.5, 2.4, 0, Math.PI, 0); ctx.fill(); }
  else if (kind === 'rim') { ctx.beginPath(); ctx.ellipse(0, 0, 16, 3.4, 0, Math.PI, 0); ctx.stroke(); }
  ctx.restore();
}
function drawCaption(ctx, text, px, py) {
  ctx.save(); ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  const words = text.split(' '), lines = []; let line = '';
  for (const word of words) { const trial = line ? `${line} ${word}` : word; if (line && ctx.measureText(trial).width > 300) { lines.push(line); line = word; } else line = trial; }
  if (line) lines.push(line);
  const show = lines.slice(0, 3), width = Math.max(...show.map(l => ctx.measureText(l).width));
  ctx.fillStyle = 'rgba(8,10,8,.62)'; ctx.fillRect(px - width / 2 - 6, py - show.length * 15 - 4, width + 12, show.length * 15 + 6);
  ctx.fillStyle = '#f4f1e8'; show.forEach((l, i) => ctx.fillText(l, px, py - (show.length - 1 - i) * 15));
  ctx.restore();
}
function drawRock(ctx, b, X, Y, w) {
  const gnd = ground(w, b.x), poly = boulderSilhouette(b);
  ctx.beginPath();
  poly.forEach((p, i) => { const px = X(b.x + p.x), py = Y(gnd + p.y); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
  ctx.closePath(); ctx.fillStyle = '#6a675f'; ctx.fill(); ctx.strokeStyle = '#2a2722'; ctx.lineWidth = 1.25; ctx.stroke();
  ctx.fillStyle = 'rgba(255,250,240,.22)';
  ctx.beginPath(); ctx.moveTo(X(b.x + poly[2].x), Y(gnd + poly[2].y)); ctx.lineTo(X(b.x + poly[3].x), Y(gnd + poly[3].y)); ctx.lineTo(X(b.x), Y(gnd + poly[3].y * 0.45)); ctx.closePath(); ctx.fill();
}
function drawLegs(ctx, L, reach, hip) {
  ctx.strokeStyle = '#d7d4cb'; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(-hip * L, -1.7 * L); ctx.lineTo(-reach * L, 0); ctx.moveTo(hip * L, -1.7 * L); ctx.lineTo(reach * L, 0); ctx.stroke();
}
function drawFlame(ctx, L, by, half, len) {
  ctx.fillStyle = 'rgba(255,120,40,.28)'; ctx.beginPath(); ctx.moveTo(-half * 1.85, by); ctx.lineTo(half * 1.85, by); ctx.lineTo(0, by + len * 1.18); ctx.fill();
  ctx.fillStyle = '#ff9a32'; ctx.beginPath(); ctx.moveTo(-half, by); ctx.lineTo(half, by); ctx.lineTo(0, by + len); ctx.fill();
  ctx.fillStyle = '#fff4d2'; ctx.beginPath(); ctx.moveTo(-half * 0.36, by); ctx.lineTo(half * 0.36, by); ctx.lineTo(0, by + len * 0.48); ctx.fill();
}
function drawJets(ctx, L, s, spread, top) {
  if (!(s.rcs > 0 || readCraft(app.d.world).infinite)) return;
  for (const j of rcsJets({rot: app.keys.rl ? -1 : app.keys.rr ? 1 : 0, trans: app.keys.tl ? -1 : app.keys.tr ? 1 : 0})) {
    const jy = j.level === 'top' ? top : -3.4 * L, jx = j.side * 2.6 * L * spread, len = 3.2 * L * (reduced() ? 1 : 0.75 + Math.random() * 0.45);
    ctx.fillStyle = 'rgba(210,230,255,.45)'; ctx.beginPath(); ctx.moveTo(jx, jy - 0.7 * L); ctx.lineTo(jx, jy + 0.7 * L); ctx.lineTo(jx + j.side * len, jy); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(jx, jy - 0.35 * L); ctx.lineTo(jx, jy + 0.35 * L); ctx.lineTo(jx + j.side * len * 0.55, jy); ctx.fill();
  }
}
function drawCraft(ctx, L, s, alt) {
  const id = app.d.world.lander?.id || 'apollo', craft = readCraft(app.d.world);
  const th = s.aborted ? 0.35 : (s.fuel > 0 || craft.infinite) ? s.throttle : 0;
  const fl = reduced() ? 1 : 0.78 + Math.random() * 0.4;
  if (id === 'scout') {
    drawLegs(ctx, L, 3.1, 1.15);
    ctx.fillStyle = '#9fd8cf'; ctx.beginPath(); ctx.ellipse(0, -3.4 * L, 1.65 * L, 2.05 * L, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#efe8d4'; ctx.fillRect(-0.7 * L, -5.3 * L, 1.4 * L, 1.35 * L);
    ctx.fillStyle = '#c9a227'; ctx.beginPath(); ctx.moveTo(-0.85 * L, -1.7 * L); ctx.lineTo(0.85 * L, -1.7 * L); ctx.lineTo(0.45 * L, -0.35 * L); ctx.lineTo(-0.45 * L, -0.35 * L); ctx.fill();
    if (th > 0) drawFlame(ctx, L, -0.35 * L, 0.5 * L, th * 9 * L * fl);
    drawJets(ctx, L, s, 0.62, -5.1 * L); return;
  }
  if (id === 'cargo') {
    drawLegs(ctx, L, 7.4, 3.1);
    ctx.fillStyle = '#b7c0a4'; ctx.fillRect(-3.5 * L, -4.8 * L, 7 * L, 2.7 * L);
    ctx.fillStyle = '#c46a3a'; ctx.fillRect(-5.05 * L, -4.4 * L, 1.45 * L, 1.9 * L); ctx.fillRect(3.6 * L, -4.4 * L, 1.45 * L, 1.9 * L);
    ctx.fillStyle = '#ece7dc'; ctx.fillRect(-1.55 * L, -7.4 * L, 3.1 * L, 2.5 * L);
    if (th > 0) drawFlame(ctx, L, -2.1 * L, 0.85 * L, th * 9 * L * fl);
    drawJets(ctx, L, s, 1.55, -6.6 * L); return;
  }
  if (id === 'booster') {
    const deployed = alt < 48 || s.settled || s.done;
    if (deployed) drawLegs(ctx, L, 3.4, 1.05);
    else { ctx.strokeStyle = '#d7d4cb'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-1.05 * L, -1.1 * L); ctx.lineTo(-1.25 * L, -4.4 * L); ctx.moveTo(1.05 * L, -1.1 * L); ctx.lineTo(1.25 * L, -4.4 * L); ctx.stroke(); }
    ctx.fillStyle = '#e8e8e4'; ctx.fillRect(-1.15 * L, -11.6 * L, 2.3 * L, 8.4 * L);
    ctx.fillStyle = '#9aa0a6'; ctx.fillRect(-1.35 * L, -6.4 * L, 2.7 * L, 1.15 * L);
    ctx.fillStyle = '#1c211e'; ctx.fillRect(-0.55 * L, -10.7 * L, 1.1 * L, 1.45 * L);
    ctx.fillStyle = '#c47a4a'; ctx.beginPath(); ctx.moveTo(-1.15 * L, -3.2 * L); ctx.lineTo(1.15 * L, -3.2 * L); ctx.lineTo(0.72 * L, -1.15 * L); ctx.lineTo(-0.72 * L, -1.15 * L); ctx.fill();
    if (th > 0) drawFlame(ctx, L, -1.15 * L, 0.62 * L, th * 11 * L * fl);
    drawJets(ctx, L, s, 0.55, -10.2 * L); return;
  }
  if (!s.aborted) { ctx.strokeStyle = '#ccc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-2.2 * L, -2 * L); ctx.lineTo(-4.5 * L, 0); ctx.moveTo(2.2 * L, -2 * L); ctx.lineTo(4.5 * L, 0); ctx.stroke(); ctx.fillStyle = '#c9a227'; ctx.fillRect(-2.6 * L, -4.2 * L, 5.2 * L, 2.4 * L); }
  ctx.fillStyle = '#ddd'; ctx.fillRect(-1.9 * L, (s.aborted ? -3 : -7.2) * L, 3.8 * L, 3 * L);
  if (th > 0) {
    const by = s.aborted ? 0 : -1.8 * L, len = th * 10 * L * fl;
    ctx.fillStyle = 'rgba(255,120,40,.28)'; ctx.beginPath(); ctx.moveTo(-1.35 * L, by); ctx.lineTo(1.35 * L, by); ctx.lineTo(0, by + len * 1.18); ctx.fill();
    ctx.fillStyle = '#ff9a32'; ctx.beginPath(); ctx.moveTo(-0.72 * L, by); ctx.lineTo(0.72 * L, by); ctx.lineTo(0, by + len); ctx.fill();
    ctx.fillStyle = '#fff4d2'; ctx.beginPath(); ctx.moveTo(-0.26 * L, by); ctx.lineTo(0.26 * L, by); ctx.lineTo(0, by + len * 0.48); ctx.fill();
  }
  drawJets(ctx, L, s, 1, -6.5 * L);
}
function draw() {
  const canvas = $('sky'), x = canvas.getContext('2d'), W = canvas.width, H = canvas.height, s = app.s, w = app.d.world, a = Math.max(0, altitude(w, s));
  const scale = Math.max(0.35, Math.min(7, (H - 170) / (a + 45))), gy = ground(w, s.x), ox = W / 2 + (Math.random() - 0.5) * app.shake, oy = (Math.random() - 0.5) * app.shake;
  const X = v => ox + (v - s.x) * scale, Y = v => oy + H - 110 - (v - gy) * scale;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { const sx = ((i * 151 - s.x * 0.02 * (i % 3)) % W + W) % W, sy = (i * 97) % (H - 160); x.globalAlpha = i % 5 === 0 ? 0.45 : 0.9; x.fillRect(sx, sy, i % 11 === 0 ? 2 : 1.2, i % 11 === 0 ? 2 : 1.2); }
  x.globalAlpha = 1;
  const hz = Y(gy) - 70 - Math.min(80, a * 0.15);
  earthrise(x, W * 0.2, Math.max(36, hz - 46));
  x.fillStyle = '#2a2926'; x.beginPath(); x.moveTo(0, H); for (let px = 0; px <= W; px += 8) { const m = px + s.x * 0.08; x.lineTo(px, hz - 18 - 26 * Math.abs(Math.sin(m / 240)) - 12 * Math.abs(Math.sin(m / 90 + 2))); } x.lineTo(W, H); x.fill();
  x.fillStyle = '#3b3a37'; x.beginPath(); x.moveTo(0, H); for (let px = 0; px <= W; px += 8) { const m = px + s.x * 0.15; x.lineTo(px, hz - 40 * Math.abs(Math.sin(m / 180)) - 22 * Math.abs(Math.sin(m / 67 + 1))); } x.lineTo(W, H); x.fill();
  const x0 = s.x - W / 2 / scale - 4, x1 = s.x + W / 2 / scale + 4, stepM = Math.max(1, 2 / scale);
  x.beginPath(); x.moveTo(0, H);
  for (let m = x0; m <= x1; m += stepM) x.lineTo(X(m), Y(ground(w, m)));
  x.lineTo(W, H); x.closePath();
  const skinTop = Y(gy), gr = x.createLinearGradient(0, skinTop - 6, 0, Math.min(H, skinTop + 260));
  gr.addColorStop(0, '#d2cdc2'); gr.addColorStop(0.07, '#b1aca1'); gr.addColorStop(0.28, '#7d786f'); gr.addColorStop(1, '#3a3834');
  x.fillStyle = gr; x.fill();
  let prevM = x0, prevX = X(x0), prevY = Y(ground(w, x0));
  const skin = Math.max(7, Math.min(20, 5 * scale));
  for (let m = x0 + stepM; m <= x1; m += stepM) {
    const px = X(m), py = Y(ground(w, m)), slope = (ground(w, m) - ground(w, prevM)) / Math.max(1e-3, m - prevM);
    const lit = Math.max(-1, Math.min(1, -slope * 1.35)), aLit = 0.05 + Math.abs(lit) * 0.22;
    x.fillStyle = lit >= 0 ? `rgba(255,250,236,${aLit.toFixed(3)})` : `rgba(18,14,10,${aLit.toFixed(3)})`;
    x.beginPath(); x.moveTo(prevX, prevY); x.lineTo(px, py); x.lineTo(px, py + skin); x.lineTo(prevX, prevY + skin); x.fill();
    prevM = m; prevX = px; prevY = py;
  }
  x.strokeStyle = '#e7e2d6'; x.lineWidth = 1.5; x.beginPath(); for (let m = x0; m <= x1; m += stepM) x.lineTo(X(m), Y(ground(w, m))); x.stroke();
  x.fillStyle = '#6d6a63'; for (let m = Math.floor(x0 / 3) * 3; m <= x1; m += 3) { const k = Math.sin(m * 12.9898) * 43758.5453 % 1; if (k > 0.3) x.fillRect(X(m), Y(ground(w, m)) + 6 + k * 40 * Math.min(1, scale / 2), Math.max(1, scale * 0.4), Math.max(1, scale * 0.25)); }
  for (const cr of w.craters) if (cr.x + cr.R > x0 && cr.x - cr.R < x1) { x.strokeStyle = 'rgba(20,18,14,.35)'; x.lineWidth = 1; x.beginPath(); x.ellipse(X(cr.x), Y(ground(w, cr.x)), cr.R * scale, Math.max(2, cr.R * scale * 0.13), 0, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke(); x.strokeStyle = 'rgba(255,250,240,.28)'; x.beginPath(); x.ellipse(X(cr.x), Y(ground(w, cr.x)), cr.R * scale, Math.max(2, cr.R * scale * 0.13), 0, 1.15 * Math.PI, 1.85 * Math.PI); x.stroke(); }
  const got = new Set((app.reaches && app.reaches.marks) || []);
  for (const p of w.pads || []) if (p.x + 40 > x0 && p.x - 40 < x1) { x.fillStyle = got.has(p.id) ? 'rgba(214,255,0,.32)' : 'rgba(255,246,230,.18)'; x.fillRect(X(p.x - 32), Y(ground(w, p.x)) + 1, 64 * scale, got.has(p.id) ? 3 : 2); }
  for (const [r, col] of [[100, 'rgba(214,255,0,.35)'], [30, '#d6ff00']]) { x.fillStyle = col; x.fillRect(X(w.target - r), Y(ground(w, w.target)) + 2, 2 * r * scale, 4); }
  x.fillStyle = '#d6ff00'; x.font = '13px monospace'; x.textAlign = 'center'; x.fillText('×3', X(w.target), Y(ground(w, w.target)) + 22); x.fillText('×2', X(w.target - 65), Y(ground(w, w.target - 65)) + 22); x.fillText('×2', X(w.target + 65), Y(ground(w, w.target + 65)) + 22);
  for (const b of w.boulders) if (b.x + b.w > x0 && b.x - b.w < x1) drawRock(x, b, X, Y, w);
  for (const relic of w.relics || []) if (relic.kind !== 'rille' && relic.x > x0 && relic.x < x1 && (scale > 0.9 || Math.abs(relic.x - s.x) < 80)) drawRelic(x, relic.kind, X(relic.x), Y(ground(w, relic.x)));
  for (const p of w.pads || []) if (got.has(p.id) && p.x > x0 && p.x < x1) { x.save(); x.translate(X(p.x + 8), Y(ground(w, p.x))); x.strokeStyle = '#d6ff00'; x.fillStyle = '#d6ff00'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -15); x.stroke(); x.beginPath(); x.moveTo(0, -15); x.lineTo(9, -11.5); x.lineTo(0, -8); x.fill(); x.restore(); }
  for (const p of app.parts) { const al = Math.max(0, Math.min(1, p.life / p.max)); x.fillStyle = `rgba(78,70,58,${(0.35 + 0.5 * al).toFixed(3)})`; x.beginPath(); x.arc(X(p.x), Y(p.y), Math.max(1.1, p.r * (1.7 - 0.3 * al) * Math.min(scale, 4)), 0, 7); x.fill(); }
  const L = Math.max(scale, 3.5), lx = X(s.x), ly = Y(s.y), powered = s.fuel > 0 || readCraft(w).infinite;
  if (!s.done && !s.aborted && powered && s.throttle > 0.08 && a < 30) { const k = (1 - a / 30) * s.throttle; x.fillStyle = `rgba(255,170,80,${(0.05 + 0.18 * k).toFixed(3)})`; x.beginPath(); x.ellipse(lx, Y(gy), (10 + 26 * k) * Math.min(scale, 3), 2.2 + 3 * k, 0, 0, 7); x.fill(); }
  if (!s.done) { x.strokeStyle = 'rgba(214,255,0,.35)'; x.setLineDash([4, 6]); x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx, Y(gy)); x.stroke(); x.setLineDash([]); }
  if (s.done && !s.landed && !s.safe) { x.fillStyle = '#ffb347'; x.beginPath(); x.arc(lx, ly, 6 * L, Math.PI, 0); x.fill(); } else {
  x.save(); x.translate(lx, ly); x.rotate(s.angle); drawCraft(x, L, s, a); x.restore(); }
  let note = null, noteD = 145;
  if (a < 110) for (const item of [...(w.relics || []), ...(w.pads || [])]) { if (!item.caption) continue; const d = Math.abs(item.x - s.x); if (d < noteD) { noteD = d; note = item; } }
  if (note) drawCaption(x, note.caption, X(note.x), Y(ground(w, note.x)) - 22);
  const sx = v => 20 + (v + w.W) / (2 * w.W) * (W - 40);
  x.fillStyle = '#333'; x.fillRect(20, 14, W - 40, 4); x.fillStyle = '#d6ff00'; x.fillRect(sx(w.target) - 2, 10, 4, 12);
  for (const p of w.pads || []) if (got.has(p.id)) { x.fillStyle = '#d6ff00'; x.fillRect(sx(p.x) - 1, 12, 2, 8); }
  x.fillStyle = '#fff'; x.fillRect(sx(s.x) - 3, 9, 6, 14);
}
function finish() {
  const s = app.s, d = app.d, setup = app.setup, official = mayRecordReach(setup), mode = setup.mode;
  const sc = score(s, d.tier), label = d.practice ? 'practice' : `#${d.number}`, craft = readCraft(d.world);
  app.share = shareText(s, label, d.tier, d.world.site, app.alarmsOk);
  if (mode === 'hopper') app.share = `Pad hopper streak ${app.hop.streak}.\n${app.share}`;
  if (mode === 'lowfuel') app.share = `Low fuel, ${sc} points.\n${app.share}`;
  const rec = commitReach({landed: !!s.landed, vy: s.touch && s.touch.vy, far: app.far, pad: s.landed ? padUnder(d.world, s.x) : null});
  saveHopper();
  sound(false); if (!reduced() && s.touch) app.shake = s.landed ? 4 : 12; if (s.done && !s.safe) beep(s.landed ? 520 : 110, 0.2);
  if (s.landed) say('Contact light.'); draw();
  $('result').hidden = false; $('alarm').hidden = true;
  let head = s.landed ? (mode === 'classic' && setup.lander === 'apollo' ? `The Eagle has landed. ${sc} points.` : `Down safe. ${sc} points.`) : s.safe ? 'Abort. Crew safe.' : 'Lost on landing.';
  if (mode === 'hopper') head = `${s.landed ? 'Down safe.' : head} Streak ${app.hop.streak}.`;
  $('result-head').textContent = head;
  const t = s.touch;
  const fuelBit = craft.infinite ? 'fuel still full' : `${Math.round(hoverSeconds(s, craft))} seconds of fuel left`;
  let text = s.landed && t ? `Touchdown at ${t.vy.toFixed(1)} m/s down and ${t.vx.toFixed(1)} m/s sideways, tilted ${(t.angle * DEG).toFixed(1)}°, ${t.dist.toFixed(0)} m from the target (×${precision(t.dist)}), with ${fuelBit}.${app.alarmsOk ? '' : ' An alarm sat unanswered for too long.'}` : (s.fault ? s.fault.text : 'I ended the flight.');
  if (mode === 'hopper') text += ` Streak ${app.hop.streak}.`;
  const st = store(); st.best = st.best || {};
  if (official && sc > (st.best[d.tier] || 0)) { st.best[d.tier] = sc; if (s.landed) text += ' A new personal best.'; }
  if (s.landed && maySaveLow(setup) && sc > (app.lowBest || 0)) { app.lowBest = sc; write(LOW_KEY, {best: sc}); text += ' A new low fuel best.'; }
  if (rec.softNew) text += ' Softest touchdown yet.';
  if (rec.farNew) text += ' Furthest from the start yet.';
  if (rec.marked) text += ` Marked. ${rec.marked.caption}`;
  else if (rec.again) text += ` Back on ${rec.again.name}.`;
  $('result-text').textContent = text;
  $('result-grid').textContent = grid(s, app.alarmsOk);
  if (official && !d.practice) { const prev = st.history[d.key] || 0; st.history[d.key] = Math.max(prev, sc); if (sc && !prev) window.DexmPoints?.earn('apollo', 100, `apollo:${d.key}`); }
  else if (official && sc) window.DexmPoints?.earnPractice('apollo', londonKey());
  if (official) write('apollo:stats', st);
  setTier(d.tier); stats(); paintBest(); $('again').focus({preventScroll: true});
}
function stats() { const s = streak(store().history || {}); $('stats').innerHTML = [['Played', s.played], ['Streak', s.streak], ['Best streak', s.best]].map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join(''); paintReaches(); }
// Sound: off unless switched on. Engine noise follows throttle.
function sound(on) {
  const st = store(); if (!st.sound) { if (app.audio) app.audio.g.gain.value = 0; return; }
  if (!app.audio) { const ac = new AudioContext(), b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const src = ac.createBufferSource(); src.buffer = b; src.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; const g = ac.createGain(); g.gain.value = 0; src.connect(f).connect(g).connect(ac.destination); src.start(); app.audio = {ac, g}; }
  const s = app.s; app.audio.g.gain.value = on === false || !s || s.done ? 0 : (s.aborted ? 0.15 : (s.fuel > 0 || (app.d && readCraft(app.d.world).infinite)) ? s.throttle * 0.25 : 0);
}
function beep(f, len) { const st = store(); if (!st.sound || !app.audio) return; const {ac} = app.audio, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = 0.1; o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + len); }
const HOLD = {ArrowLeft: 'rl', ArrowRight: 'rr', q: 'rl', Q: 'rl', e: 'rr', E: 'rr', a: 'tl', d: 'tr', A: 'tl', D: 'tr'};
addEventListener('keydown', e => {
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (!app.s || $('flight').hidden) return; const k = HOLD[e.key];
  if (k && !app.s.done) { app.keys[k] = true; e.preventDefault(); }
  else if ((e.key === 'ArrowUp' || e.key === 'w') && !app.s.done) { app.s.throttle = detentUp(app.s.throttle); e.preventDefault(); }
  else if ((e.key === 'ArrowDown' || e.key === 's') && !app.s.done) { app.s.throttle = detentDown(app.s.throttle); e.preventDefault(); }
  else if (e.key === ' ' && !app.s.done) { app.s = abort(app.s); e.preventDefault(); }
  else if ((e.key === 'g' || e.key === 'G') && app.alarm) ack();
  else if ((e.key === 'r' || e.key === 'R') && app.s.done) retry();
});
addEventListener('keyup', e => { const k = HOLD[e.key]; if (k) app.keys[k] = false; });
document.querySelectorAll('[data-hold]').forEach(b => { const k = b.dataset.hold; b.addEventListener('pointerdown', e => { e.preventDefault(); app.keys[k] = true; b.setPointerCapture(e.pointerId); }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, () => { app.keys[k] = false; })); });
$('th-up').addEventListener('click', () => { if (app.s && !app.s.done) app.s.throttle = detentUp(app.s.throttle); });
$('th-down').addEventListener('click', () => { if (app.s && !app.s.done) app.s.throttle = detentDown(app.s.throttle); });
$('abort').addEventListener('click', () => { if (app.s && !app.s.done) app.s = abort(app.s); });
$('go').addEventListener('click', ack);
$('share').addEventListener('click', () => navigator.clipboard?.writeText(app.share).then(() => say('Result copied.'), () => { $('share-text').hidden = false; $('share-text').value = app.share; }));
function launch(practice) {
  if (!practice && app.setup.mode === 'classic') start(makeLanding({tier: app.tier, setup: app.setup}));
  else start(makeLanding({seed: Math.floor(Math.random() * 2 ** 31), tier: app.tier, setup: app.setup}));
}
function retry() { if (app.d && !app.d.practice && app.setup.mode === 'classic') start(makeLanding({key: app.d.key, tier: app.d.tier, setup: app.setup})); else launch(true); }
function endFlight() {
  if (!app.s || app.s.done) return;
  cancelAnimationFrame(app.raf);
  if (app.s.settled) app.s = {...app.s, done: true, landed: true};
  else app.s = {...app.s, done: true, landed: false, fault: {k: 'end', text: 'I ended the flight before touchdown.'}};
  finish();
}
function selectMode(mode) {
  if (app.setup.mode === mode) return;
  const lander = app.setup.lander, random = app.setup.random, boulders = app.setup.phys.boulders;
  app.setup = preset(mode); app.setup.lander = lander; app.setup.random = random; app.setup.phys.boulders = boulders;
  syncForm(); saveSetup(); applyLive();
}
function nudge(key, value) { app.setup.phys[key] = value; syncForm(); saveSetup(); applyLive(); }
$('play-daily').addEventListener('click', () => launch(false));
$('play-practice').addEventListener('click', () => launch(true)); $('again').addEventListener('click', retry);
$('end-flight').addEventListener('click', endFlight);
document.querySelectorAll('[data-tier]').forEach(b => b.addEventListener('click', () => setTier(b.dataset.tier)));
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => selectMode(b.dataset.mode)));
document.querySelectorAll('[data-lander]').forEach(b => b.addEventListener('click', () => { app.setup.lander = b.dataset.lander; syncForm(); saveSetup(); applyLive(); }));
document.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => nudge('gravity', Number(b.dataset.g))));
document.querySelectorAll('[data-hull]').forEach(b => b.addEventListener('click', () => nudge('hull', b.dataset.hull)));
document.querySelectorAll('[data-boulders]').forEach(b => b.addEventListener('click', () => nudge('boulders', b.dataset.boulders)));
$('phys-g').addEventListener('input', () => nudge('gravity', Number($('phys-g').value)));
$('phys-thrust').addEventListener('input', () => nudge('thrust', Number($('phys-thrust').value)));
$('phys-fuel').addEventListener('input', () => nudge('fuel', Number($('phys-fuel').value)));
$('phys-rcs').addEventListener('input', () => nudge('rcs', Number($('phys-rcs').value)));
$('phys-wind').addEventListener('input', () => nudge('wind', Number($('phys-wind').value)));
$('phys-infinite').addEventListener('change', () => { app.setup.phys.infinite = $('phys-infinite').checked; syncForm(); saveSetup(); applyLive(); });
$('random-terrain').addEventListener('change', () => { app.setup.random = $('random-terrain').checked; syncForm(); saveSetup(); });
$('reset-classic').addEventListener('click', () => { app.setup = preset('classic'); syncForm(); saveSetup(); applyLive(); say('Classic setup. Boulders change on the next flight.'); });
$('new-terrain').addEventListener('click', () => {
  app.setup.random = true; syncForm(); saveSetup();
  if (app.s && !$('flight').hidden && !app.s.done) start(makeLanding({seed: Math.floor(Math.random() * 2 ** 31), tier: app.tier, setup: app.setup}), true);
  else say('The next flight uses new ground.');
});
$('sound').checked = !!store().sound; $('sound').addEventListener('change', e => { const st = store(); st.sound = e.target.checked; write('apollo:stats', st); });
$('header-day').textContent = `#${dayNumber(londonKey())}`;
loadReaches();
app.hopperBest = read(HOPPER_KEY, {best: 0}).best || 0;
app.lowBest = read(LOW_KEY, {best: 0}).best || 0;
app.setup = clampSetup(read(SETUP_KEY, null) || preset('classic'));
setTier(store().tier || 'commander'); syncForm(); stats();

$('back').addEventListener('click', () => { if (app.s && !app.s.done && app.far > 0) commitReach({far: app.far, landed: false}); saveHopper(); cancelAnimationFrame(app.raf); if (app.audio) app.audio.g.gain.value = 0; app.s = null; $('flight').hidden = true; $('screen-title').hidden = false; document.body.dataset.screen = 'title'; dockSetup(false); paintReaches(); paintBest(); scrollTo(0, 0); });
