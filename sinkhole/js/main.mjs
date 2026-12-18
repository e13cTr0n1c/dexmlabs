import { createAudio } from './audio.mjs';
import {
  MAPS, MODES, SKINS, STORE_KEY, TIER_NAMES,
  formatScore, formatTime, holeTier, placeWord, radiusForMass, skinById, tierProgress
} from './data.mjs';
import { render } from './render.mjs';
import { createMatch, leaderboard, step, summary } from './sim.mjs';

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d', { alpha: false });
const startEl = document.getElementById('start');
const endEl = document.getElementById('end');
const hudEl = document.getElementById('hud');
const blurb = document.querySelectorAll('.blurb');
const timeEl = document.getElementById('time');
const timeLabel = document.getElementById('time-label');
const tierEl = document.getElementById('tier');
const tierName = document.getElementById('tier-name');
const meterEl = document.getElementById('meter');
const scoreEl = document.getElementById('score');
const comboEl = document.getElementById('combo');
const boardEl = document.getElementById('board');
const muteBtn = document.getElementById('mute');
const clearEl = document.getElementById('clear-pct');
const clearMeter = document.getElementById('clear-meter');
const chipTime = document.getElementById('chip-time');
const chipClear = document.getElementById('chip-clear');

const shot = new URLSearchParams(location.search).get('shot');
const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const audio = createAudio();

let store = loadStore();
let screen = 'menu';
let match = null;
let preview = null;
let camX = 0;
let camY = 0;
let last = 0;
let clock = 0;
let dpr = 1;
let boardSig = '';
let ended = false;
let booted = false;
const keys = new Set();

function loadStore() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
  } catch (e) {
    return {};
  }
}

function saveStore(patch) {
  store = { ...loadStore(), ...patch };
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* private mode */ }
  return store;
}

function selected(name) {
  const el = document.querySelector('input[name="' + name + '"]:checked');
  return el ? el.value : null;
}

function applyStoredPicks() {
  const mode = store.mode && MODES[store.mode] ? store.mode : 'blitz';
  const map = store.map && MAPS[store.map] ? store.map : 'downtown';
  const skin = store.skin && SKINS.some((s) => s.id === store.skin) ? store.skin : 'void';
  const modeInput = document.querySelector('input[name="mode"][value="' + mode + '"]');
  const mapInput = document.querySelector('input[name="map"][value="' + map + '"]');
  const skinInput = document.querySelector('input[name="skin"][value="' + skin + '"]');
  if (modeInput) modeInput.checked = true;
  if (mapInput) mapInput.checked = true;
  if (skinInput) skinInput.checked = true;
  showBlurb(mode);
}

function showBlurb(mode) {
  blurb.forEach((p) => { p.hidden = p.getAttribute('data-for') !== mode; });
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(2, Math.round(rect.width * dpr));
  const h = Math.max(2, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function makePreview() {
  preview = createMatch({
    mode: 'zen',
    map: selected('map') || 'downtown',
    seed: 11,
    skin: selected('skin') || 'void',
    colour: skinById(selected('skin') || 'void').rim
  });
  preview.hole.x = preview.world / 2 + 150;
  preview.hole.y = preview.world / 2 + 30;
  preview.hole.r = 96;
  preview.hole.displayR = 96;
  camX = preview.hole.x;
  camY = preview.hole.y - 20;
}

function startMatch(seed, extra) {
  const mode = shot === 'late' || shot === 'mid' ? (shot === 'late' ? 'blitz' : 'blitz') : (selected('mode') || 'blitz');
  const map = shot ? 'downtown' : (selected('map') || 'downtown');
  const skinId = shot === 'mid' ? 'acid' : (selected('skin') || 'void');
  const skin = skinById(skinId);
  match = createMatch({
    mode, map, seed: seed || ((Date.now() ^ (Math.random() * 1e9)) >>> 0) || 1,
    skin: skinId,
    colour: skin.rim
  });
  if (extra === 'mid') armMid(match);
  if (extra === 'late') armLate(match);
  camX = match.hole.x;
  camY = match.hole.y;
  screen = 'play';
  ended = false;
  boardSig = '';
  startEl.hidden = true;
  endEl.hidden = true;
  hudEl.hidden = false;
  chipClear.hidden = match.mode !== 'zen';
  chipTime.hidden = match.mode === 'zen';
  boardEl.hidden = match.mode === 'zen';
  paintHud();
}

function armMid(state) {
  const props = state.objects.filter((o) => o.tier <= 3 && !o.lane && !o.move);
  let best = null;
  let score = -1;
  for (const p of props) {
    if (p.kind !== 'car' && p.kind !== 'taxi') continue;
    let n = 0;
    let trees = 0;
    for (const q of props) {
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 240 * 240) n++;
      if (q.kind === 'tree' && d2 < 240 * 240) trees++;
    }
    if (!trees) continue;
    const rank = trees * 20 + n;
    if (rank > score) { score = rank; best = p; }
  }
  if (!best) best = props.find((p) => p.kind === 'car' || p.kind === 'taxi') || props[0];
  const cluster = props.filter((q) => best && Math.hypot(q.x - best.x, q.y - best.y) < 260);
  cluster.sort((a, b) => a.x - b.x || a.y - b.y);
  state.plan = cluster;
  state.hole.mass = 36;
  state.hole.r = radiusForMass(36);
  state.hole.displayR = state.hole.r;
  state.hole.tier = holeTier(state.hole.r);
  if (cluster[0]) {
    state.hole.x = cluster[0].x;
    state.hole.y = cluster[0].y;
  }
  state.pointer.active = true;
  state.control = 'pointer';
  state.autopilot = 'mid';
}

function armLate(state) {
  const towers = state.objects.filter((o) => o.kind === 'tower');
  towers.sort((a, b) => Math.hypot(a.x - state.world / 2, a.y - state.world / 2) - Math.hypot(b.x - state.world / 2, b.y - state.world / 2));
  const tower = towers[0];
  state.hole.mass = 520;
  state.hole.r = radiusForMass(520);
  state.hole.displayR = state.hole.r;
  state.hole.tier = holeTier(state.hole.r);
  if (tower) {
    state.hole.x = tower.x;
    state.hole.y = tower.y + Math.min(30, tower.r * 0.12);
    state.pointer.x = tower.x;
    state.pointer.y = tower.y;
  }
  state.pointer.active = true;
  state.control = 'pointer';
  const masses = [680, 430, 260, 140, 70];
  state.rivals.forEach((r, i) => {
    r.mass = masses[i] || 40;
    r.r = radiusForMass(r.mass);
    r.displayR = r.r;
    r.tier = holeTier(r.r);
    r.down = 0;
    const ang = -0.4 + i * 0.95;
    const dist = i === 0 ? state.hole.r + r.r + 80 : 220 + i * 50;
    r.x = state.hole.x + Math.cos(ang) * dist;
    r.y = state.hole.y + Math.sin(ang) * dist * 0.72;
  });
  state.autopilot = 'late';
}

function driveAutopilot() {
  if (!match || match.held) return;
  if (match.autopilot === 'mid') {
    const left = (match.plan || []).filter((o) => o.phase !== 'gone' && o.phase !== 'fall');
    const target = left[0];
    if (target) {
      match.pointer.x = target.x;
      match.pointer.y = target.y;
      match.pointer.active = true;
    }
    const juicy = match.objects.find((o) => o.phase === 'fall' && (o.kind === 'car' || o.kind === 'taxi' || o.kind === 'tree' || o.kind === 'van') && o.sink > 0.18 && o.sink < 0.62);
    if (match.combo >= 2 && juicy) match.held = true;
    if (match.elapsed > 9) match.held = true;
  } else if (match.autopilot === 'late') {
    const falling = match.objects.find((o) => o.phase === 'fall' && o.tier >= 6);
    if (falling && falling.sink > 0.25 && falling.sink < 0.75) match.held = true;
    if (match.elapsed > 2.4) match.held = true;
  }
}

function openMenu() {
  screen = 'menu';
  match = null;
  ended = false;
  startEl.hidden = false;
  endEl.hidden = true;
  hudEl.hidden = true;
  makePreview();
}

function showEnd() {
  if (ended || !match) return;
  ended = true;
  const sum = summary(match);
  const bests = { ...(store.best || {}) };
  const prev = bests[match.mode] || 0;
  const fresh = match.score > prev;
  if (fresh) {
    bests[match.mode] = match.score;
    saveStore({ best: bests });
  }
  document.getElementById('end-title').textContent = match.phase === 'clear' ? 'The city is gone' : (sum.rank === 1 ? 'First place' : 'Round over');
  document.getElementById('end-rank').textContent = match.mode === 'zen'
    ? 'I had the city to myself.'
    : 'I rank you ' + placeWord(sum.rank) + ' of ' + sum.players + '.';
  document.getElementById('end-eaten').textContent = String(sum.eaten);
  document.getElementById('end-big').textContent = sum.biggest;
  document.getElementById('end-combo').textContent = sum.bestCombo ? 'x' + sum.bestCombo : 'None';
  document.getElementById('end-clear').textContent = Math.round(sum.cleared * 100) + '%';
  document.getElementById('end-best').textContent = formatScore(bests[match.mode] || match.score);
  document.getElementById('end-note').textContent = fresh ? 'New personal best.' : '';
  document.getElementById('again').textContent = match.phase === 'clear' ? 'New city' : 'Play again';
  endEl.hidden = false;
}

function paintHud() {
  if (!match) return;
  if (match.mode === 'zen') {
    const pct = Math.round((match.cleared || 0) * 100);
    clearEl.textContent = pct + '%';
    clearMeter.style.width = pct + '%';
  } else {
    timeEl.textContent = formatTime(match.timeLeft || 0);
    timeLabel.textContent = 'Time';
  }
  const tier = match.hole.tier;
  tierEl.textContent = 'Tier ' + tier;
  tierName.textContent = TIER_NAMES[tier];
  meterEl.style.width = Math.round(tierProgress(match.hole.r) * 100) + '%';
  scoreEl.textContent = formatScore(match.score);
  if (match.combo >= 2 && match.comboTimer > 0) {
    comboEl.hidden = false;
    comboEl.textContent = 'x' + match.combo;
  } else comboEl.hidden = true;
  if (match.mode !== 'zen') {
    const rows = leaderboard(match);
    const sig = rows.map((r) => r.name + Math.round(r.mass) + (r.you ? 'y' : '')).join(',');
    if (sig !== boardSig) {
      boardSig = sig;
      boardEl.replaceChildren();
      rows.forEach((r, i) => {
        const li = document.createElement('li');
        if (r.you) li.className = 'you';
        const name = document.createElement('span');
        name.textContent = (i + 1) + '  ' + r.name;
        const mass = document.createElement('b');
        mass.textContent = formatScore(r.mass);
        li.append(name, mass);
        boardEl.append(li);
      });
    }
  }
}

function drain() {
  if (!match) return;
  const events = match.events.splice(0, match.events.length);
  for (const event of events) audio.play(event);
}

function worldFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (canvas.width / rect.width);
  const py = (e.clientY - rect.top) * (canvas.height / rect.height);
  const view = Math.max(210, match.hole.displayR * 8.2);
  const scale = canvas.width / view;
  return {
    x: camX + (px - canvas.width / 2) / scale,
    y: camY + (py - canvas.height / 2) / scale
  };
}

function setPointer(e, active) {
  if (screen !== 'play' || !match || match.phase !== 'play' || match.autopilot) return;
  const p = worldFromEvent(e);
  match.pointer.x = p.x;
  match.pointer.y = p.y;
  match.pointer.active = active;
  match.control = 'pointer';
}

function syncKeys() {
  if (!match) return;
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  match.keys.x = (right ? 1 : 0) - (left ? 1 : 0);
  match.keys.y = (down ? 1 : 0) - (up ? 1 : 0);
}

function paintSound() {
  const on = store.sound !== false;
  audio.setMuted(!on);
  muteBtn.textContent = on ? 'Sound on' : 'Sound off';
  muteBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  clock += dt;
  resize();
  if (screen === 'play' && match) {
    if (!match.held) {
      driveAutopilot();
      step(match, dt || 0);
      drain();
      if (match.phase !== 'play') showEnd();
    }
    if (reduced) {
      camX = match.hole.x;
      camY = match.hole.y;
      match.shake = 0;
    } else {
      const k = 1 - Math.exp(-8 * (dt || 0.016));
      camX += (match.hole.x - camX) * k;
      camY += (match.hole.y - camY) * k;
    }
    const skin = skinById(match.skin);
    match.hole.colour = skin.rim;
    render(ctx, match, { w: canvas.width, h: canvas.height, time: clock, dpr, camX, camY });
    paintHud();
  } else if (preview) {
    const span = reduced ? 0 : Math.sin(clock * 0.18) * 90;
    const rise = reduced ? 0 : Math.cos(clock * 0.13) * 50;
    render(ctx, preview, {
      w: canvas.width, h: canvas.height, time: clock, dpr,
      viewW: 1120,
      camX: preview.hole.x + span,
      camY: preview.hole.y + 150 + rise
    });
    booted = true;
  }
  if (shot === 'mid' || shot === 'late') {
    if (match && match.held) booted = true;
  } else if (preview) booted = true;
  requestAnimationFrame(frame);
}

document.getElementById('setup').addEventListener('submit', (e) => e.preventDefault());
document.getElementById('play').addEventListener('click', () => {
  audio.unlock();
  saveStore({ mode: selected('mode'), map: selected('map'), skin: selected('skin') });
  startMatch();
});
document.getElementById('again').addEventListener('click', () => {
  audio.unlock();
  startMatch();
});
document.getElementById('menu').addEventListener('click', openMenu);
document.getElementById('end-menu').addEventListener('click', openMenu);
document.getElementById('restart').addEventListener('click', () => startMatch());
muteBtn.addEventListener('click', () => {
  const on = store.sound === false;
  saveStore({ sound: on });
  paintSound();
  if (on) audio.unlock();
});

document.querySelectorAll('input[name="mode"]').forEach((input) => {
  input.addEventListener('change', () => showBlurb(input.value));
});
document.querySelectorAll('input[name="map"]').forEach((input) => {
  input.addEventListener('change', () => { if (screen === 'menu') makePreview(); });
});
document.querySelectorAll('input[name="skin"]').forEach((input) => {
  input.addEventListener('change', () => { if (screen === 'menu') makePreview(); });
});

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  keys.delete('__touch');
  setPointer(e, true);
  match && (match._touch = e.pointerType !== 'mouse');
});
canvas.addEventListener('pointermove', (e) => {
  if (!match) return;
  if (e.pointerType === 'mouse' || e.buttons) setPointer(e, true);
});
canvas.addEventListener('pointerup', (e) => {
  if (match && match._touch) match.pointer.active = false;
});
canvas.addEventListener('pointerleave', () => {
  if (match && !match._touch && !match.autopilot) match.pointer.active = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    muteBtn.click();
    return;
  }
  if (e.code === 'Escape' && screen === 'play') {
    openMenu();
    return;
  }
  if (e.code === 'Enter' && screen === 'menu') {
    e.preventDefault();
    document.getElementById('play').click();
    return;
  }
  if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' || e.code.indexOf('Arrow') === 0) {
    if (screen === 'play' && match && !match.autopilot) {
      keys.add(e.code);
      match.control = 'keys';
      syncKeys();
      e.preventDefault();
    }
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (match) syncKeys();
});
window.addEventListener('resize', resize);

applyStoredPicks();
paintSound();
makePreview();
resize();
if (shot === 'mid') startMatch(21, 'mid');
if (shot === 'late') startMatch(21, 'late');

window.__sinkhole = {
  get state() { return match || preview; },
  get held() { return !!(match && match.held); },
  get ready() { return !!booted; },
  get screen() { return screen; }
};

requestAnimationFrame(frame);
