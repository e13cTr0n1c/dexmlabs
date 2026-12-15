import { SITES, SPAN, ground, siteNear } from './world.js';
import { CEILING, startState, step } from './sim.js';

const $ = (id) => document.getElementById(id);
const canvas = $('flight');
const ctx = canvas.getContext('2d', { alpha: false });
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const poster = new URLSearchParams(location.search).has('poster');
const KEY = 'ingenuity:flights';
const FAULTS = {
  hard: 'Too hard. The skids took the hit.',
  side: 'Still moving sideways as the skids touched.',
  tilt: 'The craft was tipped as it touched.',
  slope: 'The ground sloped away and the blades came down.',
  rock: 'A rock under the skids.',
};

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const damp = (cur, to, dt, rate) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

function blankSave() {
  return { v: 1, sound: false, sites: [], markers: [], far: 0, hops: 0, lastX: 0, ceiling: false };
}
function loadSave() {
  const b = blankSave();
  if (poster) return b;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!v || typeof v !== 'object') return b;
    const ids = new Set(SITES.map((s) => s.id));
    b.sound = !!v.sound;
    b.sites = Array.isArray(v.sites) ? v.sites.filter((id) => ids.has(id)) : [];
    b.markers = Array.isArray(v.markers) ? v.markers.filter((m) => m && Number.isFinite(+m.x)).slice(-36) : [];
    b.far = Math.max(0, +v.far || 0);
    b.hops = Math.max(0, v.hops | 0);
    const x = +v.lastX;
    b.lastX = Number.isFinite(x) && x > SPAN.min + 80 && x < SPAN.max - 80 ? x : 0;
    b.ceiling = !!v.ceiling;
  } catch (e) { /* storage unavailable */ }
  return b;
}

const save = loadSave();
let state = startState(save.lastX || 0);
let padX = state.x;
const keys = { lift: false, drop: false, level: false, left: false, right: false };
const ptrs = new Map();
const input = { lift: 0, drop: 0, level: false, pitching: false, lean: 0 };
const cam = { x: state.x, ground: ground(state.x), scale: 12 };
const view = { w: 1, h: 1 };
let visT = 0;
let shake = 0;
let lineT = 0;
let lineHold = false;
let warned = false;
let tookOff = false;
let audio = null;
let xs = new Float64Array(900);
let ys = new Float64Array(900);

const air = Array.from({ length: 22 }, (_, i) => ({
  u: (i * 0.173) % 1,
  v: 0.03 + (i % 5) * 0.055,
  r: 0.55 + (i % 4) * 0.28,
  sp: 0.002 + (i % 4) * 0.0012,
  a: 0.1 + (i % 4) * 0.05,
}));
const wash = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, r: 1 }));

const veil = $('veil');
const lineEl = $('line');
const altEl = $('alt');
const heatEl = $('heat');
const heatWrap = $('heatwrap');
const placesEl = $('places');
const logEl = $('log');
const soundBtn = $('sound');

function worldScale(width, alt) {
  const zoom = 1 - 0.3 * clamp(alt / CEILING, 0, 1);
  const metres = clamp(width * 0.38, 200, 480);
  return (width / metres) * zoom;
}
function fit() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  view.w = Math.max(1, canvas.clientWidth);
  view.h = Math.max(1, canvas.clientHeight);
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function say(text, hold) {
  lineEl.textContent = text || '';
  lineEl.classList.toggle('on', !!text);
  lineHold = !!hold;
  lineT = hold ? 0 : 5.4;
}
function distText(m) {
  if (m < 1000) return `${Math.round(m)} m`;
  const km = m / 1000;
  return `${km >= 10 ? Math.round(km) : km.toFixed(1)} km`;
}
function paintLog() {
  const n = save.sites.length;
  const far = save.far > 40 ? ` Farthest ${distText(save.far)}.` : '';
  logEl.textContent = `Flights ${save.hops}. Seen ${n} of ${SITES.length}.${far}`;
  placesEl.textContent = `${n} / ${SITES.length}`;
}
function persist() {
  paintLog();
  if (poster) return;
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
}
function rememberSite(s, announce) {
  if (!s || save.sites.includes(s.id)) return false;
  save.sites.push(s.id);
  placesEl.classList.remove('pop');
  void placesEl.offsetWidth;
  placesEl.classList.add('pop');
  if (announce) say(s.line);
  persist();
  return true;
}
function goTo(x) {
  state = startState(x);
  warned = false;
  say('');
}
function syncInput() {
  let lift = keys.lift;
  let pitching = keys.left || keys.right;
  let lean = keys.left && keys.right ? 0 : keys.left ? -1 : keys.right ? 1 : 0;
  for (const p of ptrs.values()) {
    if (p.role === 'lift') lift = true;
    if (p.role === 'pitch') { pitching = true; lean = p.lean; }
  }
  input.lift = lift ? 1 : 0;
  input.drop = keys.drop ? 1 : 0;
  input.level = keys.level;
  input.pitching = pitching;
  input.lean = lean;
}
function puff(x, y, n, speed) {
  if (reduced) return;
  let k = 0;
  for (const p of wash) {
    if (p.life > 0) continue;
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random());
    p.x = x + (Math.random() - 0.5) * 1.2;
    p.y = y;
    p.vx = Math.cos(a) * sp;
    p.vy = 0.4 + Math.random() * speed;
    p.life = p.max = 0.55 + Math.random() * 0.75;
    p.r = 1.1 + Math.random() * 1.8;
    if (++k >= n) break;
  }
}
function tickWash(dt) {
  for (const p of wash) {
    if (p.life <= 0) continue;
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 0.4 * dt;
    p.vx *= 0.98;
  }
  if (!reduced) {
    for (const p of air) {
      p.u += p.sp * dt;
      if (p.u > 1) p.u -= 1;
    }
  }
}

function ensureAudio() {
  if (audio || !save.sound) return;
  const ac = new AudioContext();
  const n = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = n;
  src.loop = true;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 180;
  bp.Q.value = 0.8;
  const g = ac.createGain();
  g.gain.value = 0;
  src.connect(bp).connect(g).connect(ac.destination);
  src.start();
  const wind = ac.createBufferSource();
  wind.buffer = n;
  wind.loop = true;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 500;
  const gw = ac.createGain();
  gw.gain.value = 0;
  wind.connect(lp).connect(gw).connect(ac.destination);
  wind.start();
  audio = { ac, bp, g, gw };
}
function applySound() {
  soundBtn.classList.toggle('off', !save.sound);
  soundBtn.setAttribute('aria-pressed', save.sound ? 'true' : 'false');
  if (!audio) return;
  if (audio.ac.state === 'suspended') audio.ac.resume();
  if (!save.sound) { audio.g.gain.value = 0; audio.gw.gain.value = 0; }
}
function mixSound() {
  if (!audio || !save.sound) return;
  const fly = state.mode === 'fly';
  const vol = state.rpm * (0.03 + state.collective * 0.05 + (fly ? 0.02 : 0));
  audio.g.gain.value = vol;
  audio.bp.frequency.value = 120 + state.rpm * 210;
  audio.gw.gain.value = fly ? Math.min(0.03, Math.abs(state.vx) * 0.004 + 0.008) : 0;
}
function blip(freq, len, vol) {
  if (!audio || !save.sound) return;
  const { ac } = audio;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.value = vol;
  o.connect(g).connect(ac.destination);
  o.start();
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + len);
  o.stop(ac.currentTime + len + 0.02);
}

function onTakeoff() {
  tookOff = true;
  save.hops += 1;
  warned = false;
  veil.classList.add('away');
  veil.setAttribute('aria-hidden', 'true');
  puff(state.x, ground(state.x), 12, 2.2);
  persist();
}
function onLand() {
  const d = Math.abs(state.x);
  let record = false;
  if (d > save.far + 120) record = true;
  if (d > save.far) save.far = d;
  padX = state.x;
  save.lastX = state.x;
  if (Math.abs(state.x) > 22 && !save.markers.some((m) => Math.abs(m.x - state.x) < 14)) {
    save.markers.push({ x: Math.round(state.x * 10) / 10 });
    if (save.markers.length > 36) save.markers.shift();
  }
  const alt = 0;
  const site = siteNear(state.x, alt + 1);
  const named = site && !save.sites.includes(site.id);
  if (named) rememberSite(site, true);
  else if (record) say(`${distText(d)} from the field. Farther than before.`);
  persist();
  puff(state.x, ground(state.x), 8, 1.4);
  shake = reduced ? 0 : 3;
  blip(160, 0.12, 0.05);
}
function onWreck() {
  say(FAULTS[state.fault] || 'The blades caught.', true);
  puff(state.x, ground(state.x), 16, 2.8);
  shake = reduced ? 0 : 8;
  blip(90, 0.22, 0.06);
}
function scanWorld() {
  if (state.mode === 'wreck') return;
  const alt = Math.max(0, state.y - ground(state.x));
  if (state.mode === 'fly' && alt <= 16) {
    const site = siteNear(state.x, alt);
    if (site && (tookOff || site.id !== 'field')) rememberSite(site, tookOff || site.id !== 'field');
  }
  if (state.mode === 'fly' && !save.ceiling && alt >= 23) {
    save.ceiling = true;
    persist();
    if (!lineEl.classList.contains('on')) say('24 metres. That was as high as it flew.');
  }
  if (state.mode === 'fly' && !warned && state.heat >= 0.86) {
    warned = true;
    if (!lineEl.classList.contains('on')) say('The motors are hot.');
  }
}

const VEX = 2.7;
function horizonY(h) { return h * (poster ? 0.64 : 0.72); }
function X(w, x) { return w / 2 + (x - cam.x) * cam.scale; }
function gy(h, x) { return horizonY(h) - (ground(x) - cam.ground) * cam.scale * VEX; }
function sy(h, x, y) { return gy(h, x) - (y - ground(x)) * cam.scale; }

function drawSky(w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#241820');
  g.addColorStop(0.34, '#5a3044');
  g.addColorStop(0.58, '#c46a60');
  g.addColorStop(0.78, '#e8aa8c');
  g.addColorStop(1, '#f2d0b4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const sx = w * 0.2;
  const sy = h * 0.44;
  const aure = ctx.createRadialGradient(sx, sy, 8, sx, sy, w * 0.46);
  aure.addColorStop(0, 'rgba(214, 228, 238, 0.55)');
  aure.addColorStop(0.16, 'rgba(126, 164, 198, 0.32)');
  aure.addColorStop(0.42, 'rgba(196, 140, 120, 0)');
  ctx.fillStyle = aure;
  ctx.fillRect(0, 0, w, h);

  const sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, 48);
  sun.addColorStop(0, '#fff6ea');
  sun.addColorStop(0.35, '#ffd2b0');
  sun.addColorStop(1, 'rgba(255, 196, 160, 0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(sx, sy, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff8ee';
  ctx.beginPath();
  ctx.arc(sx, sy, 9, 0, Math.PI * 2);
  ctx.fill();

  const px = w * (0.74 + Math.sin(t * 0.015) * 0.02);
  const py = h * 0.14;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-0.4);
  ctx.fillStyle = '#cbb6a8';
  ctx.beginPath();
  ctx.ellipse(0, 0, 12, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(48, 28, 32, 0.38)';
  ctx.beginPath();
  ctx.ellipse(3.5, 1, 7, 6, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (const p of air) {
    const x = p.u * w;
    const y = p.v * h;
    const nearSun = Math.hypot(x - sx, y - sy) < w * 0.28;
    ctx.globalAlpha = p.a * (nearSun ? 1 : 0.45);
    ctx.fillStyle = nearSun ? '#fff4e6' : '#f0d2be';
    ctx.beginPath();
    ctx.arc(x, y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawRidge(w, h, parallax, base, amp, fill, crest) {
  const shift = cam.x * parallax;
  ctx.beginPath();
  const yAt = (x) => base
    + Math.sin((x + shift) * 0.0075) * amp
    + Math.sin((x + shift) * 0.017 + 1.1) * amp * 0.42
    + Math.sin((x + shift) * 0.0028 + 0.6) * amp * 1.15;
  ctx.moveTo(0, yAt(0));
  for (let x = 0; x <= w; x += 8) ctx.lineTo(x, yAt(x));
  ctx.strokeStyle = crest;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawTerrain(w, h) {
  const scale = cam.scale;
  const left = cam.x - w / 2 / scale - 6;
  const right = cam.x + w / 2 / scale + 6;
  const step = Math.max(1.6, 4 / scale);
  const n = Math.min(1600, Math.ceil((right - left) / step) + 1);
  if (xs.length < n) { xs = new Float64Array(n + 32); ys = new Float64Array(n + 32); }
  for (let i = 0; i < n; i++) {
    xs[i] = left + i * step;
    ys[i] = ground(xs[i]);
  }
  const Xr = (i) => w / 2 + (xs[i] - cam.x) * scale;
  const Yr = (i) => horizonY(h) - (ys[i] - cam.ground) * scale * VEX;

  ctx.beginPath();
  ctx.moveTo(Xr(0), h);
  for (let i = 0; i < n; i++) ctx.lineTo(Xr(i), Yr(i));
  ctx.lineTo(Xr(n - 1), h);
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, horizonY(h) - 40, 0, h);
  fill.addColorStop(0, '#e2a484');
  fill.addColorStop(0.28, '#c47858');
  fill.addColorStop(1, '#8d4638');
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(Xr(0), Yr(0));
  for (let i = 1; i < n; i++) ctx.lineTo(Xr(i), Yr(i));
  ctx.strokeStyle = 'rgba(255, 226, 208, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  for (let i = 0; i < n - 1; i++) {
    const dy = (ys[i + 1] - ys[i]) / step;
    const nx = -dy;
    const ny = 1;
    const len = Math.hypot(nx, ny) || 1;
    const dot = (nx / len) * -0.58 + (ny / len) * 0.81;
    const shade = clamp((0.74 - dot) / 0.74, 0, 1);
    if (shade < 0.08) continue;
    ctx.fillStyle = `rgba(42, 16, 20, ${shade * 0.55})`;
    ctx.beginPath();
    ctx.moveTo(Xr(i), Yr(i));
    ctx.lineTo(Xr(i + 1), Yr(i + 1));
    ctx.lineTo(Xr(i + 1), h);
    ctx.lineTo(Xr(i), h);
    ctx.fill();
  }

  const pool = ctx.createRadialGradient(w * 0.22, horizonY(h), 10, w * 0.22, horizonY(h), w * 0.28);
  pool.addColorStop(0, 'rgba(255, 220, 190, 0.16)');
  pool.addColorStop(1, 'rgba(255, 220, 190, 0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, horizonY(h) - 30, w, h);
}

function grit(n) {
  let x = Math.imul(n | 0, 0x6d2b79f5);
  x = Math.imul(x ^ (x >>> 15), 1 | x);
  x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
function drawGrit(w, h) {
  const left = cam.x - w / 2 / cam.scale - 4;
  const right = cam.x + w / 2 / cam.scale + 4;
  for (let x = Math.floor(left / 7) * 7; x < right; x += 7) {
    const hsh = grit(Math.round(x * 2));
    if (hsh < 0.62) continue;
    const px = X(w, x);
    const py = gy(h, x) + 4 + hsh * 22;
    ctx.fillStyle = hsh > 0.88 ? 'rgba(72, 32, 28, 0.38)' : 'rgba(255, 214, 188, 0.2)';
    ctx.fillRect(px, py, 1.2 + hsh * 2.2, 1.1);
  }
}
function drawCloth(w, h) {
  ctx.beginPath();
  ctx.moveTo(X(w, -12), gy(h, -12) + 7);
  for (let x = -12; x <= 12; x += 2) ctx.lineTo(X(w, x), gy(h, x));
  ctx.lineTo(X(w, 12), gy(h, 12) + 7);
  ctx.closePath();
  ctx.fillStyle = 'rgba(248, 232, 216, 0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 246, 236, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(X(w, -12), gy(h, -12));
  ctx.lineTo(X(w, 12), gy(h, 12));
  ctx.stroke();
}
function drawRover(w, h) {
  const x = X(w, 165);
  const y = gy(h, 165);
  if (x < -40 || x > w + 40) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#d9d3cb';
  ctx.fillRect(-16, -15, 30, 8);
  ctx.fillRect(8, -22, 3, 10);
  ctx.fillStyle = '#243e5c';
  ctx.fillRect(-6, -20, 10, 5);
  ctx.fillStyle = '#2a2422';
  for (const wx of [-12, -2, 8]) {
    ctx.beginPath();
    ctx.arc(wx, -2, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function drawChute(w, h) {
  const x = X(w, 360);
  const y = gy(h, 360);
  if (x < -30 || x > w + 30) return;
  const far = Math.abs(360 - cam.x) > 80;
  if (far) {
    ctx.fillStyle = 'rgba(255, 236, 220, 0.85)';
    ctx.beginPath();
    ctx.arc(x, y - 8, 2.4, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#e07040';
  ctx.beginPath();
  ctx.moveTo(x - 16, y);
  ctx.quadraticCurveTo(x - 8, y - 22, x, y - 4);
  ctx.quadraticCurveTo(x + 8, y - 22, x + 16, y);
  ctx.fill();
  ctx.fillStyle = '#f4f0ea';
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.quadraticCurveTo(x, y - 16, x + 6, y);
  ctx.fill();
  ctx.fillStyle = '#c8c2ba';
  ctx.beginPath();
  ctx.moveTo(x + 22, y);
  ctx.lineTo(x + 30, y);
  ctx.lineTo(x + 26, y - 10);
  ctx.fill();
}
function drawMarkers(w, h) {
  ctx.lineWidth = 1.2;
  for (const m of save.markers) {
    const x = X(w, m.x);
    if (x < -10 || x > w + 10) continue;
    const y = gy(h, m.x);
    ctx.strokeStyle = 'rgba(255, 246, 236, 0.75)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 15);
    ctx.stroke();
    ctx.fillStyle = '#f0c8a4';
    ctx.beginPath();
    ctx.moveTo(x, y - 15);
    ctx.lineTo(x + 7, y - 12);
    ctx.lineTo(x, y - 9);
    ctx.fill();
  }
}
function drawGlints(w, h) {
  const half = w / 2 / cam.scale + 24;
  let left = null;
  let right = null;
  for (const s of SITES) {
    if (save.sites.includes(s.id)) continue;
    const dx = s.x - cam.x;
    if (Math.abs(dx) < half || Math.abs(dx) > 1900) continue;
    if (dx < 0 && (!left || dx > left)) left = dx;
    if (dx > 0 && (!right || dx < right)) right = dx;
  }
  const gy = horizonY(h) - 6;
  for (const dx of [left, right]) {
    if (dx == null) continue;
    const edge = dx > 0 ? w - 22 : 22;
    const g = ctx.createRadialGradient(edge, gy, 0, edge, gy, 18);
    g.addColorStop(0, 'rgba(255, 240, 224, 0.95)');
    g.addColorStop(1, 'rgba(255, 240, 224, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(edge, gy, 18, 0, Math.PI * 2);
    ctx.fill();
  }
}
function drawCraft(w, h, t) {
  const alt = Math.max(0, state.y - ground(state.x));
  const px = X(w, state.x);
  const py = sy(h, state.x, state.y);
  const groundY = gy(h, state.x) - py;
  const sway = shake ? (Math.random() - 0.5) * shake : 0;
  ctx.save();
  ctx.translate(px + sway, py);
  const shadowA = clamp(0.22 - alt * 0.006, 0.05, 0.22);
  ctx.fillStyle = `rgba(48, 22, 18, ${shadowA})`;
  ctx.beginPath();
  ctx.ellipse(0, groundY, 26 + alt * 0.45, 5 + alt * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  if (alt < 3.2 && state.rpm > 0.4 && state.collective > 0.35 && state.mode === 'fly') {
    ctx.globalAlpha = (1 - alt / 3.2) * 0.28;
    ctx.fillStyle = '#a8644c';
    ctx.beginPath();
    ctx.ellipse(0, groundY, 22 + alt * 4, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.rotate(state.angle);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ece8e2';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(18, 0);
  ctx.moveTo(-13, 0);
  ctx.lineTo(-5, -22);
  ctx.moveTo(13, 0);
  ctx.lineTo(5, -22);
  ctx.moveTo(0, -20);
  ctx.lineTo(0, -34);
  ctx.stroke();
  ctx.fillStyle = '#f2eee8';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-9, -34, 18, 14, 3);
  else ctx.rect(-9, -34, 18, 14);
  ctx.fill();
  ctx.fillStyle = '#243e5c';
  ctx.fillRect(-3, -31, 7, 5);

  const spinning = state.rpm > 0.28 && state.mode !== 'wreck' && !reduced;
  if (spinning) {
    ctx.fillStyle = '#fff6ee';
    ctx.globalAlpha = 0.12 + state.rpm * 0.14;
    ctx.beginPath();
    ctx.ellipse(0, -40, 40, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.1 + state.rpm * 0.12;
    ctx.beginPath();
    ctx.ellipse(0, -46, 37, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#fff8f2';
    ctx.lineWidth = 1.15;
    const spin = t * (10 + state.rpm * 26);
    ctx.beginPath();
    ctx.moveTo(Math.cos(spin) * -40, -40);
    ctx.lineTo(Math.cos(spin) * 40, -40);
    ctx.moveTo(Math.cos(spin + 1.6) * -36, -46);
    ctx.lineTo(Math.cos(spin + 1.6) * 36, -46);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    ctx.strokeStyle = 'rgba(255, 248, 242, 0.92)';
    ctx.lineWidth = 1.3;
    const droop = state.mode === 'wreck' ? 0.5 : 0.15;
    ctx.beginPath();
    ctx.moveTo(-34, -40);
    ctx.lineTo(34, -40 - droop * 8);
    ctx.moveTo(-30, -46);
    ctx.lineTo(22, -46);
    ctx.stroke();
  }
  if (state.mode === 'wreck') {
    ctx.strokeStyle = 'rgba(255, 236, 220, 0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(16, 2);
    ctx.lineTo(36, 12);
    ctx.stroke();
  }
  ctx.fillStyle = '#1c3a5c';
  ctx.fillRect(-16, -52, 32, 4);
  ctx.fillStyle = '#e8c98a';
  ctx.fillRect(-16, -52, 32, 1.3);
  ctx.restore();
}
function drawVignette(w, h) {
  const v = ctx.createRadialGradient(w * 0.5, h * 0.45, h * 0.2, w * 0.5, h * 0.5, h * 0.78);
  v.addColorStop(0, 'rgba(20, 8, 12, 0)');
  v.addColorStop(1, 'rgba(16, 6, 12, 0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}
function draw() {
  const { w, h } = view;
  const t = visT;
  const jx = shake && !reduced ? (Math.random() - 0.5) * shake : 0;
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, jx * (canvas.width / w), 0);
  drawSky(w, h, t);
  drawRidge(w, h, 0.018, h * 0.56, 26, 'rgba(214, 164, 150, 0.45)', 'rgba(255, 226, 210, 0.28)');
  drawRidge(w, h, 0.055, h * 0.62, 16, 'rgba(176, 104, 92, 0.55)', 'rgba(255, 214, 196, 0.25)');
  const haze = ctx.createLinearGradient(0, h * 0.48, 0, horizonY(h) + 8);
  haze.addColorStop(0, 'rgba(232, 176, 154, 0)');
  haze.addColorStop(1, 'rgba(232, 186, 164, 0.5)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, h * 0.48, w, horizonY(h) - h * 0.48 + 8);
  drawTerrain(w, h);
  drawGrit(w, h);
  drawCloth(w, h);
  drawRover(w, h);
  drawChute(w, h);
  drawMarkers(w, h);
  for (const p of wash) {
    if (p.life <= 0) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.45;
    ctx.fillStyle = '#e8c2aa';
    ctx.fillRect(X(w, p.x), sy(h, p.x, p.y), p.r, p.r);
  }
  ctx.globalAlpha = 1;
  drawGlints(w, h);
  drawCraft(w, h, t);
  drawVignette(w, h);
}

function hud() {
  const alt = Math.max(0, state.y - ground(state.x));
  const flying = state.mode === 'fly';
  altEl.hidden = !flying;
  heatWrap.hidden = !flying;
  if (flying) {
    altEl.textContent = alt < 10 ? `${alt.toFixed(1)} m` : `${Math.round(alt)} m`;
    const heat = clamp(state.heat, 0, 1);
    heatEl.style.transform = `scaleX(${Math.max(0.04, heat)})`;
    heatEl.style.background = heat > 0.86 ? '#e07040' : '#f0d4c0';
  }
}
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000);
  frame.last = now;
  visT += dt;
  if (shake > 0) shake = Math.max(0, shake - dt * (reduced ? 40 : 16));
  if (!lineHold && lineT > 0) {
    lineT -= dt;
    if (lineT <= 0) lineEl.classList.remove('on');
  }
  tickWash(dt);
  if (!poster) {
    syncInput();
    const prev = state.mode;
    const n = Math.max(1, Math.round(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) step(state, input, h);
    if (prev !== 'fly' && state.mode === 'fly') onTakeoff();
    else if (prev === 'fly' && state.mode === 'down') onLand();
    else if (prev !== 'wreck' && state.mode === 'wreck') onWreck();
    if (state.mode !== 'wreck') scanWorld();
    const alt = Math.max(0, state.y - ground(state.x));
    const rate = reduced ? 14 : 2.5;
    const lead = clamp(state.vx * 0.9, -20, 26);
    cam.x = damp(cam.x, state.x + lead, dt, rate);
    cam.ground = damp(cam.ground, ground(state.x), dt, reduced ? 14 : 3.2);
    cam.scale = damp(cam.scale, worldScale(view.w, alt), dt, reduced ? 14 : 2.2);
    if (state.mode === 'fly' && alt < 3.2 && state.rpm > 0.55 && state.collective > 0.45 && Math.random() < 0.55) {
      puff(state.x, ground(state.x), 1, 1.6);
    }
  }
  draw();
  hud();
  mixSound();
  requestAnimationFrame(frame);
}

function bindPointer(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const role = x > rect.width * 0.5 ? 'lift' : 'pitch';
  const lean = clamp((x - rect.width * 0.25) / (rect.width * 0.2), -1, 1);
  ptrs.set(e.pointerId, { role, lean });
  canvas.setPointerCapture(e.pointerId);
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.button != null && e.button !== 0) return;
  e.preventDefault();
  if (state.mode === 'wreck') goTo(padX);
  bindPointer(e);
  canvas.focus({ preventScroll: true });
});
canvas.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId);
  if (!p || p.role !== 'pitch') return;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  p.lean = clamp((x - rect.width * 0.25) / (rect.width * 0.2), -1, 1);
});
function dropPointer(e) { ptrs.delete(e.pointerId); }
canvas.addEventListener('pointerup', dropPointer);
canvas.addEventListener('pointercancel', dropPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const HOLD = {
  ' ': 'lift', Spacebar: 'lift', ArrowUp: 'lift', w: 'lift', W: 'lift',
  ArrowDown: 'drop', s: 'drop', S: 'drop',
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
};
function typingTarget(e) {
  const el = e.target;
  return el && (el.closest?.('details') || el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'SUMMARY');
}
addEventListener('keydown', (e) => {
  if (e.repeat || typingTarget(e)) return;
  const hold = HOLD[e.key];
  if (hold) {
    if ((e.key === ' ' || e.key === 'Spacebar') && state.mode === 'wreck') goTo(padX);
    if (hold === 'drop') keys.level = true;
    keys[hold] = true;
    e.preventDefault();
    return;
  }
  if ((e.key === 'r' || e.key === 'R') && state.mode !== 'fly') { goTo(padX); e.preventDefault(); }
  else if ((e.key === 'h' || e.key === 'H') && state.mode !== 'fly') { goTo(0); padX = 0; save.lastX = 0; persist(); e.preventDefault(); }
});
addEventListener('keyup', (e) => {
  const hold = HOLD[e.key];
  if (!hold) return;
  keys[hold] = false;
  if (hold === 'drop') keys.level = false;
});
addEventListener('blur', () => {
  keys.lift = keys.drop = keys.level = keys.left = keys.right = false;
  ptrs.clear();
});

soundBtn.addEventListener('click', () => {
  save.sound = !save.sound;
  persist();
  ensureAudio();
  applySound();
});

fit();
addEventListener('resize', fit);
const bootAlt = Math.max(0, state.y - ground(state.x));
rememberSite(siteNear(state.x, bootAlt + 1), false);
paintLog();
applySound();
cam.x = state.x;
cam.ground = ground(state.x);
cam.scale = worldScale(view.w, 0);

if (poster) {
  document.body.classList.add('poster');
  state.mode = 'fly';
  state.x = 2960;
  state.y = ground(2960) + 8;
  state.vx = 3.2;
  state.angle = 0.22;
  state.collective = 0.74;
  state.rpm = 1;
  state.heat = 0.2;
  cam.x = 3090;
  cam.ground = ground(3020);
  cam.scale = Math.max(2.2, view.w / 540);
  veil.classList.add('away', 'now');
} else if (save.hops > 0) {
  veil.classList.add('away', 'now');
  veil.setAttribute('aria-hidden', 'true');
}

window.__ing = {
  get state() { return state; },
  get save() { return save; },
  get cam() { return cam; },
};

requestAnimationFrame(frame);
