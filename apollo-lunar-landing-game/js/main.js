import {step, abort, ground, boulderUnder, hoverSeconds, detentUp, detentDown, altitude, LIMITS, rcsJets} from './lm.js';
import {makeLanding, score, shareText, grid, streak, londonKey, dayNumber, precision, TIERS, padUnder, foldReach, reachLine, REACH_KEY} from './game.js';
const $ = id => document.getElementById(id);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEG = 180 / Math.PI;
const app = {s: null, d: null, keys: {}, raf: 0, last: 0, said: {}, alarm: null, alarmsOk: true, frozen: null, parts: [], shake: 0, tier: 'commander', audio: null, far: 0, burst: false, reaches: null};
const store = () => read('apollo:stats', {history: {}, best: {}});
const loadReaches = () => { app.reaches = read(REACH_KEY, {marks: [], soft: null, far: null}); return app.reaches; };
function commitReach(ev) {
  const prev = app.reaches || loadReaches();
  const rec = foldReach(prev, ev);
  app.reaches = {...prev, ...rec.next};
  write(REACH_KEY, app.reaches);
  return rec;
}
function paintReaches() { const el = $('reaches'); if (el) el.textContent = reachLine(app.reaches || loadReaches()); }
function setTier(t) { app.tier = t; document.querySelectorAll('[data-tier]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tier === t))); const st = store(); st.tier = t; write('apollo:stats', st); $('best').textContent = st.best?.[t] ? `Your best as ${TIERS[t].name}: ${st.best[t]}` : ''; }
function say(t) { $('feedback').textContent = t; }
function start(d) {
  cancelAnimationFrame(app.raf); app.d = d; app.s = {...d.world.start}; app.said = {}; app.keys = {}; app.alarm = null; app.alarmsOk = true; app.frozen = null; app.parts = []; app.shake = 0; app.far = 0; app.burst = false;
  app.pending = d.world.alarms.map(a => ({...a}));
  $('flight').hidden = false; $('screen-title').hidden = true; document.body.dataset.screen = 'game'; scrollTo(0, 0); $('result').hidden = true; $('alarm').hidden = true; say('');
  const w = d.world; $('flight-h').textContent = `${d.practice ? 'Practice' : `Landing #${d.number}`}: ${w.site.name}, ${TIERS[d.tier].name}`;
  $('site-note').textContent = `${w.site.mission}. ${w.site.note}`;
  $('sky').focus({preventScroll: true});
  sound(true); app.last = performance.now(); app.raf = requestAnimationFrame(loop);
}
function loop(now) {
  const dt = Math.min(0.1, (now - app.last) / 1000); app.last = now; let s = app.s; const w = app.d.world;
  const input = {rot: app.keys.rl ? -1 : app.keys.rr ? 1 : 0, trans: app.keys.tl ? -1 : app.keys.tr ? 1 : 0};
  const n = Math.max(1, Math.round(dt * 60)); for (let k = 0; k < n; k++) s = step(w, s, input, dt / n); app.s = s;
  app.far = Math.max(app.far, Math.abs(s.x - w.start.x));
  if (!app.alarm && app.pending.length && s.t >= app.pending[0].t && !s.done) { app.alarm = {...app.pending.shift(), at: s.t}; app.frozen = readings(); $('alarm-code').textContent = app.alarm.code; $('alarm').hidden = false; beep(880, 0.25); }
  if (app.alarm && s.t - app.alarm.at > 10) { app.alarmsOk = false; ack(); }
  callouts(s); juice(s, dt); draw(); hud(); sound();
  if (s.done) return finish(); app.raf = requestAnimationFrame(loop);
}
function ack() { if (!app.alarm) return; if (app.s.t - app.alarm.at > 8) app.alarmsOk = false; app.alarm = null; app.frozen = null; $('alarm').hidden = true; say('Go on that alarm.'); }
function callouts(s) {
  const h = hoverSeconds(s), a = altitude(app.d.world, s), c = (k, t) => { if (!app.said[k]) { app.said[k] = 1; say(t); } };
  if (h < 60) c('60', 'Sixty seconds.'); if (h < 30) c('30', 'Thirty seconds.'); if (s.fuel <= 0 && !s.aborted) c('out', 'Out of descent fuel. Abort now, or ride it down.');
  if (s.limit) c('lim', 'Attitude limit, 45°.'); if (a < 30 && !s.aborted) c('dust', 'Picking up some dust.'); if (s.aborted) c('ab', 'Abort stage. Ascent engine firing.');
}
function readings() {
  const s = app.s, w = app.d.world, radar = Math.abs(s.angle) <= LIMITS.radarTilt;
  return {alt: radar ? `${altitude(w, s).toFixed(altitude(w, s) < 100 ? 1 : 0)} m` : 'No data', vy: radar ? `${s.vy.toFixed(1)} m/s` : 'No data', vx: radar ? `${s.vx.toFixed(1)} m/s` : 'No data',
    range: `${Math.abs(s.x - w.target).toFixed(0)} m ${s.x < w.target ? 'ahead' : 'behind'}`, pitch: `${(s.angle * DEG).toFixed(0)}°`, th: s.throttle >= 1 ? 'Full' : `${Math.round(s.throttle * 100)}%`, fuel: `${Math.round(hoverSeconds(s))} s`, rcs: `${Math.round(s.rcs / TIERS[app.d.tier].rcs * 100)}%`, radar};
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
  if (!s.aborted && !s.done && s.fuel > 0 && s.throttle > 0.08 && a < 30) {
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
  x.fillStyle = '#5c5953'; for (const b of w.boulders) if (b.x > x0 && b.x < x1) { const gnd = ground(w, b.x); x.beginPath(); x.ellipse(X(b.x), Y(gnd), Math.max(1.5, b.w / 2 * scale), Math.max(1.5, b.h * scale), 0, Math.PI, 0); x.fill(); x.fillStyle = 'rgba(255,250,240,.18)'; x.beginPath(); x.ellipse(X(b.x) - 1, Y(gnd) - 1, Math.max(1, b.w / 3 * scale), Math.max(1, b.h * scale * 0.45), 0, Math.PI, 0); x.fill(); x.fillStyle = '#5c5953'; }
  for (const relic of w.relics || []) if (relic.kind !== 'rille' && relic.x > x0 && relic.x < x1 && (scale > 0.9 || Math.abs(relic.x - s.x) < 80)) drawRelic(x, relic.kind, X(relic.x), Y(ground(w, relic.x)));
  for (const p of w.pads || []) if (got.has(p.id) && p.x > x0 && p.x < x1) { x.save(); x.translate(X(p.x + 8), Y(ground(w, p.x))); x.strokeStyle = '#d6ff00'; x.fillStyle = '#d6ff00'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -15); x.stroke(); x.beginPath(); x.moveTo(0, -15); x.lineTo(9, -11.5); x.lineTo(0, -8); x.fill(); x.restore(); }
  for (const p of app.parts) { const al = Math.max(0, Math.min(1, p.life / p.max)); x.fillStyle = `rgba(78,70,58,${(0.35 + 0.5 * al).toFixed(3)})`; x.beginPath(); x.arc(X(p.x), Y(p.y), Math.max(1.1, p.r * (1.7 - 0.3 * al) * Math.min(scale, 4)), 0, 7); x.fill(); }
  // Lander, 4.5 m half-width to the leg tips. Shape unchanged.
  const L = Math.max(scale, 3.5), lx = X(s.x), ly = Y(s.y);
  if (!s.done && !s.aborted && s.fuel > 0 && s.throttle > 0.08 && a < 30) { const k = (1 - a / 30) * s.throttle; x.fillStyle = `rgba(255,170,80,${(0.05 + 0.18 * k).toFixed(3)})`; x.beginPath(); x.ellipse(lx, Y(gy), (10 + 26 * k) * Math.min(scale, 3), 2.2 + 3 * k, 0, 0, 7); x.fill(); }
  if (!s.done) { x.strokeStyle = 'rgba(214,255,0,.35)'; x.setLineDash([4, 6]); x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx, Y(gy)); x.stroke(); x.setLineDash([]); }
  if (s.done && !s.landed && !s.safe) { x.fillStyle = '#ffb347'; x.beginPath(); x.arc(lx, ly, 6 * L, Math.PI, 0); x.fill(); } else {
  x.save(); x.translate(lx, ly); x.rotate(s.angle);
  if (!s.aborted) { x.strokeStyle = '#ccc'; x.lineWidth = 2; x.beginPath(); x.moveTo(-2.2 * L, -2 * L); x.lineTo(-4.5 * L, 0); x.moveTo(2.2 * L, -2 * L); x.lineTo(4.5 * L, 0); x.stroke(); x.fillStyle = '#c9a227'; x.fillRect(-2.6 * L, -4.2 * L, 5.2 * L, 2.4 * L); }
  x.fillStyle = '#ddd'; x.fillRect(-1.9 * L, (s.aborted ? -3 : -7.2) * L, 3.8 * L, 3 * L);
  const th = s.aborted ? 0.35 : s.fuel > 0 ? s.throttle : 0;
  if (th > 0) {
    const fl = reduced() ? 1 : 0.78 + Math.random() * 0.4, by = s.aborted ? 0 : -1.8 * L, len = th * 10 * L * fl;
    x.fillStyle = 'rgba(255,120,40,.28)'; x.beginPath(); x.moveTo(-1.35 * L, by); x.lineTo(1.35 * L, by); x.lineTo(0, by + len * 1.18); x.fill();
    x.fillStyle = '#ff9a32'; x.beginPath(); x.moveTo(-0.72 * L, by); x.lineTo(0.72 * L, by); x.lineTo(0, by + len); x.fill();
    x.fillStyle = '#fff4d2'; x.beginPath(); x.moveTo(-0.26 * L, by); x.lineTo(0.26 * L, by); x.lineTo(0, by + len * 0.48); x.fill();
  }
  if (s.rcs > 0) { for (const j of rcsJets({rot: app.keys.rl ? -1 : app.keys.rr ? 1 : 0, trans: app.keys.tl ? -1 : app.keys.tr ? 1 : 0})) { const jy = j.level === 'top' ? -6.5 * L : -3.4 * L, jx = j.side * 2.6 * L, len = 3.2 * L * (reduced() ? 1 : 0.75 + Math.random() * 0.45); x.fillStyle = 'rgba(210,230,255,.45)'; x.beginPath(); x.moveTo(jx, jy - 0.7 * L); x.lineTo(jx, jy + 0.7 * L); x.lineTo(jx + j.side * len, jy); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(jx, jy - 0.35 * L); x.lineTo(jx, jy + 0.35 * L); x.lineTo(jx + j.side * len * 0.55, jy); x.fill(); } }
  x.restore(); }
  let note = null, noteD = 145;
  if (a < 110) for (const item of [...(w.relics || []), ...(w.pads || [])]) { if (!item.caption) continue; const d = Math.abs(item.x - s.x); if (d < noteD) { noteD = d; note = item; } }
  if (note) drawCaption(x, note.caption, X(note.x), Y(ground(w, note.x)) - 22);
  const sx = v => 20 + (v + w.W) / (2 * w.W) * (W - 40);
  x.fillStyle = '#333'; x.fillRect(20, 14, W - 40, 4); x.fillStyle = '#d6ff00'; x.fillRect(sx(w.target) - 2, 10, 4, 12);
  for (const p of w.pads || []) if (got.has(p.id)) { x.fillStyle = '#d6ff00'; x.fillRect(sx(p.x) - 1, 12, 2, 8); }
  x.fillStyle = '#fff'; x.fillRect(sx(s.x) - 3, 9, 6, 14);
}
function finish() {
  const s = app.s, d = app.d, sc = score(s, d.tier), label = d.practice ? 'practice' : `#${d.number}`; app.share = shareText(s, label, d.tier, d.world.site, app.alarmsOk);
  const rec = commitReach({landed: !!s.landed, vy: s.touch && s.touch.vy, far: app.far, pad: s.landed ? padUnder(d.world, s.x) : null});
  sound(false); if (!reduced() && s.touch) app.shake = s.landed ? 4 : 12; if (s.done && !s.safe) beep(s.landed ? 520 : 110, 0.2);
  if (s.landed) say('Contact light.'); draw();
  $('result').hidden = false; $('alarm').hidden = true;
  $('result-head').textContent = s.landed ? `The Eagle has landed. ${sc} points.` : s.safe ? 'Abort. Crew safe.' : 'Lost on landing.';
  const t = s.touch;
  $('result-text').textContent = s.landed ? `Touchdown at ${t.vy.toFixed(1)} m/s down and ${t.vx.toFixed(1)} m/s sideways, tilted ${(t.angle * DEG).toFixed(1)}°, ${t.dist.toFixed(0)} m from the target (×${precision(t.dist)}), with ${Math.round(hoverSeconds(s))} seconds of fuel left.${app.alarmsOk ? '' : ' An alarm sat unanswered for too long.'}` : s.fault.text;
  $('result-grid').textContent = grid(s, app.alarmsOk);
  const st = store(); st.best = st.best || {};
  if (sc > (st.best[d.tier] || 0)) { st.best[d.tier] = sc; if (s.landed) $('result-text').textContent += ' A new personal best.'; }
  if (rec.softNew) $('result-text').textContent += ' Softest touchdown yet.';
  if (rec.farNew) $('result-text').textContent += ' Furthest from the start yet.';
  if (rec.marked) $('result-text').textContent += ` Marked. ${rec.marked.caption}`;
  else if (rec.again) $('result-text').textContent += ` Back on ${rec.again.name}.`;
  if (!d.practice) { const prev = st.history[d.key] || 0; st.history[d.key] = Math.max(prev, sc); if (sc && !prev) window.DexmPoints?.earn('apollo', 100, `apollo:${d.key}`); }
  else if (sc) window.DexmPoints?.earnPractice('apollo', londonKey());
  write('apollo:stats', st); setTier(d.tier); stats(); $('again').focus({preventScroll: true});
}
function stats() { const s = streak(store().history || {}); $('stats').innerHTML = [['Played', s.played], ['Streak', s.streak], ['Best streak', s.best]].map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join(''); paintReaches(); }
// Sound: off unless switched on. Engine noise follows throttle.
function sound(on) {
  const st = store(); if (!st.sound) { if (app.audio) app.audio.g.gain.value = 0; return; }
  if (!app.audio) { const ac = new AudioContext(), b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const src = ac.createBufferSource(); src.buffer = b; src.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; const g = ac.createGain(); g.gain.value = 0; src.connect(f).connect(g).connect(ac.destination); src.start(); app.audio = {ac, g}; }
  const s = app.s; app.audio.g.gain.value = on === false || !s || s.done ? 0 : (s.aborted ? 0.15 : s.fuel > 0 ? s.throttle * 0.25 : 0);
}
function beep(f, len) { const st = store(); if (!st.sound || !app.audio) return; const {ac} = app.audio, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = 0.1; o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + len); }
const HOLD = {ArrowLeft: 'rl', ArrowRight: 'rr', q: 'rl', Q: 'rl', e: 'rr', E: 'rr', a: 'tl', d: 'tr', A: 'tl', D: 'tr'};
addEventListener('keydown', e => {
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
const practice = () => start(makeLanding({seed: Math.floor(Math.random() * 2 ** 31), tier: app.tier}));
function retry() { if (app.d.practice) practice(); else start(makeLanding({key: app.d.key, tier: app.d.tier})); }
$('play-daily').addEventListener('click', () => start(makeLanding({tier: app.tier})));
$('play-practice').addEventListener('click', practice); $('again').addEventListener('click', retry);
document.querySelectorAll('[data-tier]').forEach(b => b.addEventListener('click', () => setTier(b.dataset.tier)));
$('sound').checked = !!store().sound; $('sound').addEventListener('change', e => { const st = store(); st.sound = e.target.checked; write('apollo:stats', st); });
$('header-day').textContent = `#${dayNumber(londonKey())}`; loadReaches(); setTier(store().tier || 'commander'); stats();

$('back').addEventListener('click', () => { if (app.s && !app.s.done && app.far > 0) commitReach({far: app.far, landed: false}); cancelAnimationFrame(app.raf); if (app.audio) app.audio.g.gain.value = 0; app.s = null; $('flight').hidden = true; $('screen-title').hidden = false; document.body.dataset.screen = 'title'; paintReaches(); scrollTo(0, 0); });
