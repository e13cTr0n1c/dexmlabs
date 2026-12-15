import './styles.css';
import { AudioBus } from './audio';
import { advance as advanceRun, runStrategy } from './bot';
import type { Strategy } from './bot';
import { CONFIG } from './config';
import type { DifficultyId, ReactorId } from './config';
import { isReactorCell, reactorCenter } from './grid';
import { cellAt, Stage } from './render';
import type { Camera } from './render';
import {
  clearExpedition, grantAchievement, loadExpedition, loadMeta, loadSettings, saveExpedition, saveMeta, saveSettings,
} from './save';
import type { Meta, Settings } from './save';
import { MACHINES } from './defs';
import { ACHIEVEMENTS } from './defs';
import {
  buyTech, canPlace, createWorld, demolish, machineCost, pickReward, place, raiseBeacon, runTicks, step, toggleConvert, upgrade, weld,
} from './sim';
import type { MachineKind, SimEvent, World } from './types';
import { fillSummary, mount, readLiveSettings } from './ui';
import type { Screen, Sheet, Tool } from './ui';

const app = document.querySelector('#app');
if (!(app instanceof HTMLElement)) throw new Error('Missing app root');

const audio = new AudioBus();
const stage = new Stage();
const settings = loadSettings();
const loaded = loadExpedition();
let saved = loaded.world;
let meta: Meta = loadMeta();
let legacy = loaded.notice;
let screen: Screen = 'menu';
let backTo: Screen = 'menu';
let world: World | null = null;
let tool: Tool = 'select';
let sheet: Sheet = 'none';
let selected: { kind: 'none' | 'machine' | 'asteroid' | 'reactor' | 'threat'; id?: number; x?: number; y?: number } = { kind: 'none' };
const cam: Camera = { x: reactorCenter().x, y: reactorCenter().y, zoom: 46 };
const held = new Set<string>();
let acc = 0;
let last = performance.now();
let saveClock = 0;
let hitToast = 0;
const fps: number[] = [];

const ui = mount(app, {
  continue: () => { if (saved && saved.status === 'run') begin(saved); },
  last: () => { if (saved && saved.status !== 'run') showSummary(saved); },
  openNew: () => goto('new'),
  start: () => {
    const setup = ui.readSetup();
    settings.seed = setup.seed;
    settings.difficulty = setup.difficulty;
    settings.reactor = meta.reactors.includes(setup.reactor) ? setup.reactor : 'foundry';
    settings.scenario = meta.scenarios.includes(setup.scenario) ? setup.scenario : 'drift';
    settings.cosmetic = meta.cosmetics.includes(setup.cosmetic) ? setup.cosmetic : 'amber';
    saveSettings(settings);
    begin(createWorld({
      seed: setup.seed,
      difficulty: setup.difficulty,
      reactor: settings.reactor,
      scenario: settings.scenario,
      cosmetic: settings.cosmetic,
      unlocked: [...new Set<MachineKind>(['laser', 'refinery', 'solar', 'capacitor', 'lab', 'turret', ...meta.machines])],
    }));
  },
  help: () => { backTo = screen === 'play' ? 'pause' : screen; goto('help'); },
  achieve: () => { backTo = screen === 'play' ? 'pause' : screen; ui.setMeta(meta); goto('achieve'); },
  reward: (id) => {
    if (!world) return;
    const before = world.sector;
    const reason = pickReward(world, id);
    if (reason) ui.toast(reason);
    else {
      audio.play('upgrade');
      ui.toast(world.sector === 2 ? 'Drone bay, fabricator and repair are on the rack.' : 'Amplifier, converter and relay are on the rack.');
      if (before === 1) remember('gate');
      if (world.sector === 3) remember('rift');
      saveExpedition(world);
      syncMeta();
    }
  },
  convert: () => {
    if (!world || selected.kind !== 'machine' || !selected.id) return;
    const reason = toggleConvert(world, selected.id);
    if (reason) ui.toast(reason);
    else audio.play('ui');
  },
  settings: () => { backTo = screen === 'play' ? 'pause' : screen; goto('settings'); },
  back: () => goto(backTo === 'help' || backTo === 'settings' ? 'menu' : backTo),
  resume: () => { if (world) goto('play'); },
  saveExit: () => { if (world) saveExpedition(world); saved = world; goto('menu'); },
  abandonAsk: () => goto('abandon'),
  abandonYes: () => { clearExpedition(); saved = null; world = null; goto('menu'); },
  menu: () => goto('menu'),
  pause: () => { if (screen === 'play') { if (world) saveExpedition(world); goto('pause'); } },
  tool: (next) => { if (screen !== 'play') return; tool = tool === next ? 'select' : next; if (tool !== 'select') sheet = 'none'; },
  sheet: (next) => { sheet = sheet === next ? 'none' : next; },
  buy: (id) => actBuy(id),
  upgrade: () => actUpgrade(),
  remove: () => actRemove(),
  weld: () => actWeld(),
  beacon: () => actBeacon(),
  zoom: (dir) => { cam.zoom = clamp(cam.zoom * (dir > 0 ? 1.12 : 0.9), 20, 68); },
  shuffle: () => {
    settings.seed = 1 + Math.floor(Math.random() * 999998);
    ui.applySettings(settings);
  },
  settingsChange: () => {
    Object.assign(settings, readLiveSettings(document, settings));
    saveSettings(settings);
    audio.setMusic(settings.music);
    audio.setSfx(settings.sfx);
  },
});

ui.applySettings(settings);
ui.setMeta(meta);
if (legacy) ui.toast(legacy);
audio.setMusic(settings.music);
audio.setSfx(settings.sfx);
ui.paintIcons((ctx, kind, size) => stage.icon(ctx, kind, size));
goto('menu');

const showcase = makeShowcase();
const canvas = ui.canvas;
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('Canvas is unavailable');

let pointer = { x: 0, y: 0, wx: 0, wy: 0, gx: 0, gy: 0, over: false, down: false, pan: false, moved: false };

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.max(1, Math.floor(w * dpr));
  canvas.height = Math.max(1, Math.floor(h * dpr));
  stage.resize(w, h, dpr);
  if (screen === 'play' && cam.zoom === 46) cam.zoom = clamp((h - 120) / 14, 32, 54);
}
window.addEventListener('resize', resize);
resize();

canvas.addEventListener('pointerdown', (ev) => {
  audio.unlock();
  pointer.down = true;
  pointer.pan = ev.button === 1 || ev.button === 2;
  pointer.moved = false;
  pointer.x = ev.clientX;
  pointer.y = ev.clientY;
  canvas.setPointerCapture(ev.pointerId);
});
canvas.addEventListener('pointermove', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const sx = ev.clientX - rect.left;
  const sy = ev.clientY - rect.top;
  const cell = cellAt(cam, rect.width, rect.height, sx, sy);
  pointer.wx = cell.wx;
  pointer.wy = cell.wy;
  pointer.gx = cell.x;
  pointer.gy = cell.y;
  pointer.over = true;
  if (!pointer.down) return;
  const dx = ev.clientX - pointer.x;
  const dy = ev.clientY - pointer.y;
  if (Math.hypot(ev.movementX, ev.movementY) > 0 && (pointer.pan || Math.hypot(dx, dy) > 6)) {
    pointer.pan = true;
    pointer.moved = true;
    cam.x -= ev.movementX / cam.zoom;
    cam.y -= ev.movementY / cam.zoom;
  }
});
canvas.addEventListener('pointerup', (ev) => {
  const wasPan = pointer.moved;
  pointer.down = false;
  pointer.pan = false;
  canvas.classList.remove('pan');
  if (wasPan) return;
  if (ev.button === 2) { tool = 'select'; return; }
  if (screen === 'play') clickField();
});
canvas.addEventListener('pointerleave', () => { pointer.over = false; });
canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const before = cellAt(cam, rect.width, rect.height, ev.clientX - rect.left, ev.clientY - rect.top);
  cam.zoom = clamp(cam.zoom * (ev.deltaY > 0 ? 0.9 : 1.1), 20, 68);
  const after = cellAt(cam, rect.width, rect.height, ev.clientX - rect.left, ev.clientY - rect.top);
  cam.x += before.wx - after.wx;
  cam.y += before.wy - after.wy;
}, { passive: false });

window.addEventListener('keydown', (ev) => {
  if (ev.target instanceof HTMLInputElement) return;
  audio.unlock();
  const key = ev.key.toLowerCase();
  held.add(key);
  if (ev.key === ' ') {
    ev.preventDefault();
    if (screen === 'play') { if (world) saveExpedition(world); goto('pause'); }
    else if (screen === 'pause') goto('play');
  } else if (ev.key === 'Escape') {
    if (sheet !== 'none') sheet = 'none';
    else if (tool !== 'select') tool = 'select';
    else if (screen === 'play') goto('pause');
    else if (screen === 'pause' || screen === 'help' || screen === 'settings' || screen === 'abandon') goto(screen === 'pause' ? 'play' : backTo);
  } else if (screen === 'play' && world && '1234567890qe'.includes(key)) {
    const live = world;
    const rack = MACHINES.filter((m) => live.unlocked.includes(m.kind));
    const index = '1234567890qe'.indexOf(key);
    const next = rack[index];
    if (next) tool = tool === next.kind ? 'select' : next.kind;
  } else if (screen === 'play' && key === 'x') actRemove();
  else if (screen === 'play' && key === 't') sheet = sheet === 'research' ? 'none' : 'research';
  else if (screen === 'play' && key === 'j') sheet = sheet === 'journal' ? 'none' : 'journal';
});
window.addEventListener('keyup', (ev) => held.delete(ev.key.toLowerCase()));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play' && world) {
    saveExpedition(world);
    goto('pause');
  }
});
window.addEventListener('beforeunload', () => { if (world && screen !== 'menu') saveExpedition(world); });

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fps.push(dt);
  if (fps.length > 60) fps.shift();
  const active = screen === 'play' || screen === 'menu' || screen === 'new' || screen === 'help' || screen === 'settings';
  const simWorld = screen === 'play' || screen === 'pause' || screen === 'summary' || screen === 'abandon' ? world : showcase;
  if (active && simWorld && (screen !== 'play' || simWorld.status === 'run')) {
    acc += dt;
    let guard = 0;
    const events: SimEvent[] = [];
    while (acc >= 1 / CONFIG.hz && guard++ < 5) {
      if (screen === 'play' && world) events.push(...step(world));
      else if (simWorld === showcase) step(showcase);
      acc -= 1 / CONFIG.hz;
    }
    if (guard >= 5) acc = 0;
    if (events.length && world) handleEvents(events);
    stage.absorb(events, settings.vfx, settings.motion);
  }
  if (held.size && screen === 'play') {
    const pan = 14 * dt;
    if (held.has('w') || held.has('arrowup')) cam.y -= pan;
    if (held.has('s') || held.has('arrowdown')) cam.y += pan;
    if (held.has('a') || held.has('arrowleft')) cam.x -= pan;
    if (held.has('d') || held.has('arrowright')) cam.x += pan;
  }
  if ((screen === 'menu' || screen === 'new') && settings.motion !== 'reduced') {
    cam.x = reactorCenter().x + Math.sin(now * 0.00012) * 1.4;
    cam.y = reactorCenter().y + Math.cos(now * 0.0001) * 0.7;
  }
  if (screen === 'play') {
    saveClock += dt;
    if (saveClock > 4 && world && world.status === 'run') {
      saveClock = 0;
      saveExpedition(world);
      saved = world;
    }
  }
  stage.stepFx(dt, settings.motion);
  audio.tick();
  audio.tension = world && (world.phase === 'guardian' || world.hull < world.hullMax * 0.35) ? 1 : 0;
  const view = simWorld ?? showcase;
  const placeOk = !!(world && tool !== 'select' && screen === 'play' && canPlace(world, tool, pointer.gx, pointer.gy) === null);
  stage.paint(ctx!, view, cam, {
    tool: screen === 'play' ? tool : 'select',
    hoverX: pointer.gx, hoverY: pointer.gy, hover: pointer.over && screen === 'play',
    selected: screen === 'play' ? selected : { kind: 'none' },
    vfx: settings.vfx, motion: settings.motion, placeOk, time: now,
  });
  canvas.classList.toggle('pan', pointer.down && pointer.pan);
  ui.update({ world: screen === 'play' || screen === 'pause' || screen === 'abandon' ? world : null, tool, sheet, selected }, settings, {
    resume: !!saved && saved.status === 'run',
    last: !!saved && saved.status !== 'run',
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function begin(next: World) {
  world = next;
  saved = next;
  tool = 'select';
  sheet = 'none';
  selected = window.innerWidth < 860 ? { kind: 'none' } : { kind: 'reactor' };
  const core = reactorCenter();
  cam.x = core.x;
  cam.y = core.y;
  cam.zoom = clamp((window.innerHeight - 120) / 14, 32, 54);
  saveExpedition(next);
  goto('play');
  if (next.time > 1) ui.toast('Expedition restored.');
}

function showSummary(done: World) {
  world = done;
  fillSummary(document, done);
  goto('summary');
}

function goto(next: Screen) {
  if ((next === 'play' || next === 'pause') && !world) next = 'menu';
  screen = next;
  ui.setScreen(next);
  if (next === 'menu' || next === 'new' || next === 'help' || next === 'settings') {
    cam.x = reactorCenter().x;
    cam.y = reactorCenter().y;
  }
}

function clickField() {
  if (!world || world.status !== 'run') return;
  const x = pointer.gx;
  const y = pointer.gy;
  if (tool !== 'select') {
    const result = place(world, tool, x, y);
    if (result.reason) ui.toast(result.reason);
    else {
      audio.play('build');
      stage.absorb(result.events, settings.vfx, settings.motion);
      if (result.machine!.kind === 'laser') remember('cut');
      selected = { kind: 'machine', id: result.machine!.id };
      sheet = 'none';
      saveExpedition(world);
    }
    return;
  }
  const machine = world.machines.find((m) => m.x === x && m.y === y);
  if (machine) { selected = { kind: 'machine', id: machine.id }; sheet = 'none'; return; }
  const rock = world.asteroids.find((a) => a.x === x && a.y === y && a.ore > 0);
  if (rock) { selected = { kind: 'asteroid', x, y }; sheet = 'none'; return; }
  if (isReactorCell(x, y)) { selected = { kind: 'reactor' }; sheet = 'none'; return; }
  const threat = world.threats.find((t) => Math.hypot(t.x - (x + 0.5), t.y - (y + 0.5)) < 0.9);
  if (threat) { selected = { kind: 'threat', id: threat.id }; sheet = 'none'; return; }
  selected = { kind: 'none' };
}

function actBuy(id: string) {
  if (!world) return;
  const before = world.resources.research;
  const reason = buyTech(world, id);
  if (reason) ui.toast(reason);
  else {
    audio.play(id === 'beacon' ? 'upgrade' : 'research');
    ui.toast('Researched.');
    if (before !== world.resources.research) saveExpedition(world);
  }
}

function actUpgrade() {
  if (!world || selected.kind !== 'machine' || !selected.id) return;
  const machine = world.machines.find((m) => m.id === selected.id);
  const reason = upgrade(world, selected.id);
  if (reason) ui.toast(reason);
  else {
    audio.play('upgrade');
    ui.toast('Improved.');
    if (machine) stage.absorb([{ type: 'upgrade', x: machine.x + 0.5, y: machine.y + 0.5 }], settings.vfx, settings.motion);
    saveExpedition(world);
  }
}

function actRemove() {
  if (!world || selected.kind !== 'machine' || !selected.id) return;
  const id = selected.id;
  const machine = world.machines.find((m) => m.id === id);
  const cost = machine ? machineCost(world, machine.kind) + (machine.level >= 2 ? 0 : 0) : 0;
  void cost;
  const reason = demolish(world, id);
  if (reason) ui.toast(reason);
  else { selected = { kind: 'none' }; audio.play('ui'); ui.toast('Removed.'); saveExpedition(world); }
}

function actWeld() {
  if (!world) return;
  const reason = weld(world);
  if (reason) ui.toast(reason);
  else { audio.play('build'); ui.toast('Hull welded.'); }
}

function actBeacon() {
  if (!world) return;
  const reason = raiseBeacon(world);
  if (reason) ui.toast(reason);
  else { audio.play('warn'); ui.toast('The beacon is rising.'); saveExpedition(world); }
}

function handleEvents(events: SimEvent[]) {
  if (!world) return;
  let ended = false;
  for (const e of events) {
    if ((e.type === 'warn' || e.type === 'beacon' || e.type === 'discover') && e.text) {
      ui.toast(e.type === 'discover' ? 'Pattern found: ' + e.text : e.text);
      if (e.type === 'discover') remember('pattern');
      audio.play(e.type === 'discover' ? 'discover' : 'warn');
    } else if (e.type === 'storm' && e.text) {
      ui.toast(e.text === 'Shard storm' ? 'Shard storm.' : e.text);
      audio.play(e.text === 'Shard storm' ? 'storm' : 'warn');
    } else if (e.type === 'mine') audio.play('mine');
    else if (e.type === 'shot') audio.play('shot');
    else if (e.type === 'hit' && e.text && performance.now() > hitToast) {
      hitToast = performance.now() + 1400;
      ui.toast(e.text);
    } else if (e.type === 'win' || e.type === 'lose') ended = true;
  }
  if (ended && world.status !== 'run') {
    audio.play(world.status === 'won' ? 'win' : 'lose');
    if (world.status === 'won') {
      remember('win');
      if (!meta.reactors.includes('solar')) meta.reactors.push('solar');
      if (world.machines.filter((m) => m.kind === 'turret').length >= 2 && !meta.reactors.includes('bulwark')) meta.reactors.push('bulwark');
      if (!meta.scenarios.includes('storm')) meta.scenarios.push('storm');
      if (!meta.scenarios.includes('rift')) meta.scenarios.push('rift');
      if (!meta.cosmetics.includes('cyan')) meta.cosmetics.push('cyan');
      meta.wins += 1;
      saveMeta(meta);
      ui.setMeta(meta);
    } else remember('lesson');
    saveExpedition(world);
    saved = world;
    showSummary(world);
  }
}

function makeShowcase(): World {
  const field = createWorld({ seed: 404, difficulty: 'relaxed', reactor: 'foundry', showcase: true });
  field.resources.matter = 900;
  const rocks = field.asteroids.filter((a) => {
    const d = Math.hypot(a.x + 0.5 - 16, a.y + 0.5 - 16);
    return d > 5 && d < 9.5;
  }).slice(0, 5);
  field.asteroids = rocks.length ? rocks : field.asteroids.slice(0, 5);
  for (const rock of field.asteroids.slice(0, 3)) {
    const spots: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1]];
    for (const [dx, dy] of spots) {
      if (place(field, 'laser', rock.x + dx, rock.y + dy).machine) break;
    }
  }
  place(field, 'solar', 8, 8);
  place(field, 'solar', 9, 8);
  place(field, 'refinery', 12, 18);
  place(field, 'capacitor', 14, 15);
  place(field, 'turret', 14, 16);
  place(field, 'lab', 10, 12);
  field.caps.energy = 600;
  field.resources.energy = 240;
  field.resources.matter = 120;
  return field;
}

function remember(id: string) {
  if (grantAchievement(meta, id)) {
    const found = ACHIEVEMENTS.find((a) => a.id === id);
    ui.toast(found ? 'Achievement: ' + found.name : 'Achievement');
    ui.setMeta(meta);
  }
}

function syncMeta() {
  if (!world) return;
  let changed = false;
  for (const kind of world.unlocked) {
    if (['laser', 'refinery', 'solar', 'capacitor', 'lab', 'turret'].includes(kind)) continue;
    if (!meta.machines.includes(kind)) {
      meta.machines.push(kind);
      changed = true;
    }
  }
  if (world.discoveries.length >= 8 && !meta.cosmetics.includes('violet')) {
    meta.cosmetics.push('violet');
    changed = true;
  }
  if (changed) {
    saveMeta(meta);
    ui.setMeta(meta);
  }
}

function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, n));
}

const foundryApi = {
  get screen() { return screen; },
  get world() { return world; },
  get fps() {
    if (!fps.length) return 0;
    const avg = fps.reduce((s, n) => s + n, 0) / fps.length;
    return avg > 0 ? 1 / avg : 0;
  },
  step(n: number) {
    if (!world) return;
    runTicks(world, n);
    if (world.status !== 'run') {
      saveExpedition(world);
      saved = world;
      showSummary(world);
    }
  },
  aim(x: number, y: number) {
    return { sx: stage.w / 2 + (x - cam.x) * cam.zoom, sy: stage.h / 2 + (y - cam.y) * cam.zoom };
  },
  advance(strategy: Strategy, seconds: number) {
    if (!world) return null;
    return advanceRun(world, strategy, seconds);
  },
  autoplay(strategy: Strategy) {
    if (!world) return null;
    const report = runStrategy(world, strategy);
    if (world.status !== 'run') {
      saveExpedition(world);
      saved = world;
      showSummary(world);
    }
    return report;
  },
  settings(): Settings { return settings; },
  setDifficulty(id: DifficultyId) { settings.difficulty = id; },
  setReactor(id: ReactorId) { settings.reactor = id; },
};
(window as unknown as { __foundry: typeof foundryApi }).__foundry = foundryApi;
