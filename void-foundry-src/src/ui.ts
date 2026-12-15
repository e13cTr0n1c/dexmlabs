import { CONFIG } from './config';
import type { DifficultyId, ReactorId } from './config';
import { ACHIEVEMENTS, COMBOS, DIFFICULTY_COPY, MACHINES, REACTOR_COPY, REWARDS, SCENARIOS, shortName, TECHS } from './defs';
import type { Meta } from './save';
import type { Settings } from './save';
import { machineCost, objective, readout, upgradeCost } from './sim';
import type { MachineKind, World } from './types';

export type Screen = 'menu' | 'new' | 'help' | 'settings' | 'play' | 'pause' | 'abandon' | 'summary' | 'achieve';
export type Sheet = 'none' | 'inspect' | 'research' | 'journal';
export type Tool = MachineKind | 'select';

export interface Actions {
  continue: () => void;
  last: () => void;
  openNew: () => void;
  start: () => void;
  help: () => void;
  settings: () => void;
  back: () => void;
  resume: () => void;
  saveExit: () => void;
  abandonAsk: () => void;
  abandonYes: () => void;
  menu: () => void;
  pause: () => void;
  tool: (tool: Tool) => void;
  sheet: (sheet: Sheet) => void;
  buy: (id: string) => void;
  upgrade: () => void;
  remove: () => void;
  weld: () => void;
  beacon: () => void;
  reward: (id: string) => void;
  achieve: () => void;
  convert: () => void;
  zoom: (dir: number) => void;
  shuffle: () => void;
  settingsChange: () => void;
}

export interface HudState {
  world: World | null;
  tool: Tool;
  sheet: Sheet;
  selected: { kind: string; id?: number; x?: number; y?: number };
}

export interface Shell {
  canvas: HTMLCanvasElement;
  setScreen(screen: Screen): void;
  update(state: HudState, settings: Settings, flags: { resume: boolean; last: boolean }): void;
  toast(text: string): void;
  paintIcons(draw: (ctx: CanvasRenderingContext2D, kind: MachineKind, size: number) => void): void;
  setMeta(meta: Meta): void;
  readSetup(): { seed: number; difficulty: DifficultyId; reactor: ReactorId; scenario: 'drift' | 'rift' | 'storm'; cosmetic: 'amber' | 'cyan' | 'violet' };
  applySettings(settings: Settings): void;
}

export function mount(root: HTMLElement, act: Actions): Shell {
  root.innerHTML = '';
  const canvas = document.createElement('canvas');
  canvas.id = 'view';
  canvas.setAttribute('aria-label', 'Expedition field');
  const hud = document.createElement('div');
  hud.id = 'hud';
  hud.hidden = true;
  const overlay = document.createElement('div');
  overlay.id = 'overlay';
  const live = document.createElement('div');
  live.id = 'live';
  live.className = 'sr';
  live.setAttribute('aria-live', 'polite');
  root.append(canvas, hud, overlay, live);

  const matterN = text();
  const matterR = text();
  const energyN = text();
  const energyR = text();
  const researchN = text();
  const researchR = text();
  const hull = document.createElement('span');
  const clock = text();
  const seedLine = text();
  const goal = text();
  const toast = document.createElement('div');
  toast.id = 'toast';

  const beacon = button('Raise beacon', 'beacon');
  beacon.classList.add('ready');
  beacon.hidden = true;

  hud.append(
    el('header', { class: 'topbar' }, [
      res('matter', 'Matter', matterN, matterR),
      res('energy', 'Energy', energyN, energyR),
      res('research', 'Research', researchN, researchR),
      el('div', { class: 'objective', id: 'objective' }, [goal]),
      el('div', { class: 'meta' }, [
        el('div', { class: 'hull', title: 'Hull' }, [hull]),
        el('div', { class: 'clock' }, [seedLine, document.createTextNode('  '), clock]),
        beacon,
        button('Research', 'sheet', 'research'),
        button('Journal', 'sheet', 'journal'),
        button('In', 'zoom', '1'),
        button('Out', 'zoom', '-1'),
        button('Pause', 'pause'),
      ]),
    ]),
    el('div', {}),
    toolbar(),
    sheet(),
    el('div', { id: 'reward', hidden: 'true' }),
    toast,
  );

  overlay.append(menuScreen(), newScreen(), helpScreen(), settingsScreen(), pauseScreen(), abandonScreen(), summaryScreen(), achieveScreen());

  root.addEventListener('click', (ev) => {
    const node = (ev.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!node) return;
    const name = node.dataset.act || '';
    if (name === 'continue') act.continue();
    else if (name === 'last') act.last();
    else if (name === 'new') act.openNew();
    else if (name === 'start') act.start();
    else if (name === 'help') act.help();
    else if (name === 'settings') act.settings();
    else if (name === 'back') act.back();
    else if (name === 'resume') act.resume();
    else if (name === 'save') act.saveExit();
    else if (name === 'abandon') act.abandonAsk();
    else if (name === 'abandon-yes') act.abandonYes();
    else if (name === 'menu') act.menu();
    else if (name === 'pause') act.pause();
    else if (name === 'tool') act.tool((node.dataset.kind as Tool) || 'select');
    else if (name === 'sheet') act.sheet((node.dataset.sheet as Sheet) || 'none');
    else if (name === 'close') act.sheet('none');
    else if (name === 'buy') act.buy(node.dataset.id || '');
    else if (name === 'upgrade') act.upgrade();
    else if (name === 'remove') act.remove();
    else if (name === 'weld') act.weld();
    else if (name === 'beacon') act.beacon();
    else if (name === 'reward') act.reward(node.dataset.id || '');
    else if (name === 'achieve') act.achieve();
    else if (name === 'convert') act.convert();
    else if (name === 'zoom') act.zoom(Number(node.dataset.dir || '1'));
    else if (name === 'shuffle') act.shuffle();
    else if (name === 'pick-reactor') setPressed(overlay, 'pick-reactor', node.dataset.id || '');
    else if (name === 'pick-scenario') setPressed(overlay, 'pick-scenario', node.dataset.id || '');
    else if (name === 'pick-cosmetic') setPressed(overlay, 'pick-cosmetic', node.dataset.id || '');
    else if (name === 'pick-diff') setPressed(overlay, 'pick-diff', node.dataset.id || '');
    else if (name === 'vfx') setPressed(overlay, 'vfx', node.dataset.id || 'full');
    else if (name === 'motion') setPressed(overlay, 'motion', node.dataset.id || 'full');
    if (name === 'pick-reactor' || name === 'pick-scenario' || name === 'pick-cosmetic' || name === 'pick-diff' || name === 'vfx' || name === 'motion') act.settingsChange();
  });

  overlay.querySelector('#music')?.addEventListener('input', () => act.settingsChange());
  overlay.querySelector('#sfx')?.addEventListener('input', () => act.settingsChange());

  let toastTimer = 0;
  let builtIcons = false;
  let inspectKey = '';
  let researchKey = '';
  let journalKey = '';

  function show(screen: Screen) {
    for (const section of overlay.querySelectorAll<HTMLElement>('[data-screen]')) {
      section.hidden = section.dataset.screen !== screen;
    }
    overlay.hidden = screen === 'play';
    hud.hidden = screen === 'menu' || screen === 'new' || screen === 'help' || screen === 'settings' || screen === 'summary' || screen === 'achieve';
    if (screen !== 'play') canvas.classList.remove('place');
  }

  function update(state: HudState, _settings: Settings, flags: { resume: boolean; last: boolean }) {
    const cont = overlay.querySelector<HTMLButtonElement>('[data-act="continue"]');
    const last = overlay.querySelector<HTMLButtonElement>('[data-act="last"]');
    if (cont) cont.hidden = !flags.resume;
    if (last) last.hidden = !flags.last;
    const world = state.world;
    if (!world || hud.hidden) return;
    matterN.textContent = fmt(world.resources.matter);
    energyN.textContent = fmt(world.resources.energy);
    researchN.textContent = fmt(world.resources.research);
    matterR.textContent = rate(world.rates.mIn, world.rates.mOut, world.caps.matter);
    energyR.textContent = rate(world.rates.eIn, world.rates.eOut, world.caps.energy);
    researchR.textContent = rate(world.rates.rIn, world.rates.rOut, world.caps.research);
    const ratio = world.hullMax > 0 ? Math.max(0, world.hull / world.hullMax) : 0;
    hull.style.width = (ratio * 100).toFixed(1) + '%';
    clock.textContent = clockOf(world.time);
    seedLine.textContent = 'Seed ' + world.seed;
    const line = objective(world);
    if (goal.textContent !== line) {
      goal.textContent = line;
      live.textContent = line;
    }
    const ready = world.status === 'run' && world.phase === 'play' && world.sector === 3 && world.bought.includes('beacon');
    beacon.hidden = !ready;
    for (const btn of hud.querySelectorAll<HTMLButtonElement>('.tool')) {
      const kind = btn.dataset.kind as MachineKind;
      btn.setAttribute('aria-pressed', state.tool === kind ? 'true' : 'false');
      const cost = machineCost(world, kind);
      const em = btn.querySelector('em');
      if (em) em.textContent = String(cost);
      btn.disabled = world.status !== 'run';
    }
    canvas.classList.toggle('place', state.tool !== 'select');
    const sheetEl = hud.querySelector<HTMLElement>('#sheet')!;
    const want = state.sheet !== 'none' || state.selected.kind !== 'none' || state.tool !== 'select';
    const rewardEl = hud.querySelector<HTMLElement>('#reward')!;
    const offerKey = (world.offers || []).join(',');
    if (world.offers && world.offers.length) {
      rewardEl.hidden = false;
      if (rewardEl.dataset.key !== offerKey) {
        rewardEl.dataset.key = offerKey;
        rewardEl.replaceChildren(
          el('p', { class: 'sub', text: 'Choose one' }),
          ...world.offers.map((id) => el('button', { class: 'nav', type: 'button', 'data-act': 'reward', 'data-id': id, text: (REWARDS[id]?.name || id) + '. ' + (REWARDS[id]?.text || '') })),
        );
      }
    } else rewardEl.hidden = true;
    for (const btn of hud.querySelectorAll<HTMLButtonElement>('.tool')) {
      btn.hidden = !world.unlocked.includes(btn.dataset.kind as MachineKind);
    }
    sheetEl.hidden = !want;
    if (!want) return;
    const body = sheetEl.querySelector<HTMLElement>('#sheet-body')!;
    const mode = state.sheet === 'research' || state.sheet === 'journal' ? state.sheet : 'inspect';
    sheetEl.classList.toggle('tree-open', mode === 'research');
    if (mode === 'research') {
      const key = world.bought.join(',') + ':' + Math.floor(world.resources.research);
      if (key !== researchKey) {
        researchKey = key;
        body.replaceChildren(renderResearch(world));
      }
    } else if (mode === 'journal') {
      const key = world.discoveries.join(',');
      if (key !== journalKey) {
        journalKey = key;
        body.replaceChildren(renderJournal(world));
      }
    } else {
      const key = inspectSignature(world, state);
      if (key !== inspectKey) {
        inspectKey = key;
        body.replaceChildren(renderInspect(world, state));
      }
    }
  }

  return {
    canvas,
    setScreen: show,
    update,
    toast(text) {
      toast.textContent = text;
      live.textContent = text;
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => { toast.textContent = ''; }, 2600);
    },
    paintIcons(draw) {
      if (builtIcons) return;
      builtIcons = true;
      for (const canvasIcon of hud.querySelectorAll<HTMLCanvasElement>('canvas[data-kind]')) {
        const kind = canvasIcon.dataset.kind as MachineKind;
        const ctx = canvasIcon.getContext('2d');
        if (ctx) draw(ctx, kind, canvasIcon.width);
      }
    },
    readSetup() {
      const seed = Number((overlay.querySelector('#seed') as HTMLInputElement).value);
      const reactor = pressed(overlay, 'pick-reactor') as ReactorId;
      const difficulty = pressed(overlay, 'pick-diff') as DifficultyId;
      return {
        seed: Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : 1,
        reactor: reactor === 'solar' || reactor === 'bulwark' ? reactor : 'foundry',
        difficulty: difficulty === 'relaxed' || difficulty === 'expert' ? difficulty : 'standard',
        scenario: (pressed(overlay, 'pick-scenario') === 'rift' || pressed(overlay, 'pick-scenario') === 'storm') ? pressed(overlay, 'pick-scenario') as 'rift' | 'storm' : 'drift' as const,
        cosmetic: (pressed(overlay, 'pick-cosmetic') === 'cyan' || pressed(overlay, 'pick-cosmetic') === 'violet') ? pressed(overlay, 'pick-cosmetic') as 'cyan' | 'violet' : 'amber' as const,
      };
    },
    setMeta(next) {
      for (const btn of overlay.querySelectorAll<HTMLButtonElement>('[data-act="pick-reactor"]')) {
        btn.hidden = !next.reactors.includes(btn.dataset.id as ReactorId);
      }
      for (const btn of overlay.querySelectorAll<HTMLButtonElement>('[data-act="pick-scenario"]')) {
        btn.hidden = !next.scenarios.includes((btn.dataset.id || 'drift') as 'drift');
      }
      for (const btn of overlay.querySelectorAll<HTMLButtonElement>('[data-act="pick-cosmetic"]')) {
        btn.hidden = !next.cosmetics.includes((btn.dataset.id || 'amber') as 'amber');
      }
      const list = overlay.querySelector('#achievements');
      if (list) {
        list.replaceChildren(...ACHIEVEMENTS.map((a) => el('li', {}, [
          el('span', { text: next.achievements.includes(a.id) ? a.name : 'Hidden' }),
          el('span', { text: next.achievements.includes(a.id) ? a.text : 'Not yet' }),
        ])));
      }
      const unlocks = overlay.querySelector('#unlocks');
      if (unlocks) {
        const reactors = next.reactors.map((id) => REACTOR_COPY[id]?.name || id).join(', ');
        const fields = next.scenarios.map((id) => SCENARIOS[id]?.name || id).join(', ');
        const colours = next.cosmetics.map((id) => id === 'cyan' ? 'Cyan' : id === 'violet' ? 'Violet' : 'Amber').join(', ');
        const machines = next.machines.length ? next.machines.map((id) => shortName(id)).join(', ') : 'None yet';
        unlocks.replaceChildren(
          el('li', {}, [el('span', { text: 'Wins' }), el('span', { text: String(next.wins) })]),
          el('li', {}, [el('span', { text: 'Reactors' }), el('span', { text: reactors })]),
          el('li', {}, [el('span', { text: 'Fields' }), el('span', { text: fields })]),
          el('li', {}, [el('span', { text: 'Core colours' }), el('span', { text: colours })]),
          el('li', {}, [el('span', { text: 'Machines' }), el('span', { text: machines })]),
        );
      }
    },
    applySettings(settings) {
      (overlay.querySelector('#music') as HTMLInputElement).value = String(settings.music);
      (overlay.querySelector('#sfx') as HTMLInputElement).value = String(settings.sfx);
      (overlay.querySelector('#seed') as HTMLInputElement).value = String(settings.seed);
      setPressed(overlay, 'pick-reactor', settings.reactor);
      setPressed(overlay, 'pick-scenario', settings.scenario || 'drift');
      setPressed(overlay, 'pick-cosmetic', settings.cosmetic || 'amber');
      setPressed(overlay, 'pick-diff', settings.difficulty);
      setPressed(overlay, 'vfx', settings.vfx);
      setPressed(overlay, 'motion', settings.motion);
    },
  };
}

export function readLiveSettings(root: ParentNode, base: Settings): Settings {
  const music = Number((root.querySelector('#music') as HTMLInputElement | null)?.value ?? base.music);
  const sfx = Number((root.querySelector('#sfx') as HTMLInputElement | null)?.value ?? base.sfx);
  const vfx = pressed(root, 'vfx');
  const motion = pressed(root, 'motion');
  const difficulty = pressed(root, 'pick-diff');
  const reactor = pressed(root, 'pick-reactor');
  const seed = Number((root.querySelector('#seed') as HTMLInputElement | null)?.value ?? base.seed);
  return {
    music: Number.isFinite(music) ? music : base.music,
    sfx: Number.isFinite(sfx) ? sfx : base.sfx,
    vfx: vfx === 'low' || vfx === 'off' ? vfx : 'full',
    motion: motion === 'reduced' ? 'reduced' : 'full',
    difficulty: difficulty === 'relaxed' || difficulty === 'expert' ? difficulty : base.difficulty,
    reactor: reactor === 'solar' || reactor === 'bulwark' ? reactor : base.reactor,
    seed: Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : base.seed,
    scenario: (pressed(root, 'pick-scenario') === 'rift' || pressed(root, 'pick-scenario') === 'storm') ? pressed(root, 'pick-scenario') as 'rift' | 'storm' : base.scenario,
    cosmetic: (pressed(root, 'pick-cosmetic') === 'cyan' || pressed(root, 'pick-cosmetic') === 'violet') ? pressed(root, 'pick-cosmetic') as 'cyan' | 'violet' : base.cosmetic,
  };
}

function renderResearch(world: World): HTMLElement {
  const box = el('div', { class: 'tree-wrap' }, [
    el('h2', { text: 'Research' }),
    el('p', { class: 'dim', text: 'Five studies, including a defence study, open the beacon in the last sector.' }),
  ]);
  const branches = ['automation', 'drones', 'energy', 'defence', 'research', 'hybrid'] as const;
  const labels: Record<string, string> = {
    automation: 'Automation', drones: 'Drones', energy: 'Energy', defence: 'Defence', research: 'Research', hybrid: 'Hybrid',
  };
  const grid = el('div', { class: 'tree' });
  for (const branch of branches) {
    const col = el('section', { class: 'branch b-' + branch }, [el('h3', { text: labels[branch] })]);
    for (const tech of TECHS.filter((t) => t.branch === branch)) {
      const owned = world.bought.includes(tech.id);
      const open = !owned && tech.requires(world.bought);
      const row = el('div', { class: 'node' + (owned ? ' owned' : open ? ' open' : ' locked') }, [
        el('strong', { text: tech.name }),
        el('div', { class: 'dim', text: owned ? tech.text : open ? tech.text + '  ' + tech.cost + ' research' : tech.need }),
      ]);
      if (open) row.append(button('Research', 'buy', tech.id));
      col.append(row);
    }
    grid.append(col);
  }
  box.append(grid);
  return box;
}

function renderJournal(world: World): HTMLElement {
  const found = world.discoveries.length;
  const box = el('div', {}, [
    el('h2', { text: 'Journal' }),
    el('p', { class: 'dim', text: 'Patterns found ' + found + ' of ' + COMBOS.length + '.' }),
  ]);
  if (!found) box.append(el('p', { text: 'Place machines beside each other. The field will teach you what that does.' }));
  for (const id of world.discoveries) {
    const combo = COMBOS.find((c) => c.id === id);
    if (!combo) continue;
    box.append(el('h3', { class: 'lab', text: combo.name }), el('p', { text: combo.text }));
  }
  if (found < COMBOS.length) box.append(el('p', { class: 'dim', text: 'More patterns are still hidden.' }));
  return box;
}

function renderInspect(world: World, state: HudState): HTMLElement {
  const box = el('div', {});
  const sel = state.selected;
  if (state.tool !== 'select' && sel.kind === 'none') {
    const def = MACHINES.find((m) => m.kind === state.tool);
    box.append(
      el('h2', { text: def?.name || 'Machine' }),
      el('p', { text: def?.blurb || '' }),
      el('p', { class: 'dim', text: 'Costs ' + machineCost(world, state.tool) + ' matter. Press the number key or click the field.' }),
    );
    return box;
  }
  if (sel.kind === 'machine' && sel.id) {
    const m = world.machines.find((mm) => mm.id === sel.id);
    if (!m) return el('div', {}, [el('p', { text: 'That machine is gone.' })]);
    const def = MACHINES.find((d) => d.kind === m.kind)!;
    const info = readout(world, m);
    box.append(el('h2', { text: def.name }), el('p', { class: 'dim', text: def.blurb }));
    for (const line of info.lines) box.append(el('p', { text: line }));
    if (info.patterns.length) box.append(el('p', { class: 'dim', text: 'Active: ' + info.patterns.join(', ') }));
    const actions = el('div', { class: 'rowbtns' });
    if (m.level < 3) actions.append(button('Improve  ' + upgradeCost(m.kind, m.level), 'upgrade'));
    if (m.kind === 'convert') actions.append(button('Switch flow', 'convert'));
    actions.append(button('Remove', 'remove'));
    box.append(actions);
    return box;
  }
  if (sel.kind === 'reactor') {
    box.append(
      el('h2', { text: REACTOR_COPY[world.reactor].name }),
      el('p', { text: REACTOR_COPY[world.reactor].line }),
      el('p', { text: 'Hull ' + Math.ceil(world.hull) + ' of ' + Math.ceil(world.hullMax) }),
      el('p', { class: 'dim', text: world.stats.lastHit ? 'Last hit: ' + world.stats.lastHit : 'Nothing has struck the core.' }),
    );
    const actions = el('div', { class: 'rowbtns' });
    actions.append(button('Weld  ' + CONFIG.weld.cost + ' matter', 'weld'));
    if (world.bought.includes('beacon') && world.phase === 'play') {
      actions.append(button('Raise beacon', 'beacon'));
    }
    box.append(actions);
    if (world.phase === 'charge') box.append(el('p', { text: 'Beacon rising. ' + Math.ceil(world.charge) + 's' }));
    return box;
  }
  if (sel.kind === 'asteroid' && sel.x !== undefined && sel.y !== undefined) {
    const rock = world.asteroids.find((a) => a.x === sel.x && a.y === sel.y);
    if (!rock) return el('div', {}, [el('p', { text: 'The rock is gone.' })]);
    const name = rock.kind === 'ice' ? 'Cold seam' : rock.kind === 'rich' ? 'Rich rock' : 'Asteroid';
    box.append(
      el('h2', { text: name }),
      el('p', { text: Math.ceil(rock.ore) + ' ore left of ' + Math.ceil(rock.max) }),
      el('p', { class: 'dim', text: 'A mining laser in range will cut this on its own.' }),
    );
    return box;
  }
  if (sel.kind === 'threat' && sel.id) {
    const t = world.threats.find((th) => th.id === sel.id);
    if (!t) return el('div', {}, [el('p', { text: 'It is gone.' })]);
    const name = t.kind === 'drifter' ? 'Drifter' : t.kind === 'siphon' ? 'Siphon' : t.kind === 'bolt' ? 'Guardian bolt' : 'Sector guardian';
    const about = t.kind === 'drifter' ? 'Drifts into the core and cracks the hull.'
      : t.kind === 'siphon' ? 'Latches onto a machine and bleeds the core until a turret clears it.'
        : t.kind === 'bolt' ? 'A shot from the guardian. It breaks hull if it lands.'
          : 'The end of the expedition. Turrets can break it.';
    box.append(el('h2', { text: name }), el('p', { text: 'Hull ' + Math.ceil(t.hp) + ' of ' + Math.ceil(t.maxHp) }), el('p', { class: 'dim', text: about }));
    return box;
  }
  box.append(el('h2', { text: 'Field' }), el('p', { text: 'Select a machine, or pick one from the rack.' }));
  return box;
}

function inspectSignature(world: World, state: HudState): string {
  const sel = state.selected;
  const m = sel.kind === 'machine' ? world.machines.find((mm) => mm.id === sel.id) : undefined;
  return [
    state.tool, sel.kind, sel.id ?? '', sel.x ?? '', sel.y ?? '',
    m ? m.level + ':' + m.stunned.toFixed(1) + ':' + (m.latch || 0) + ':' + (world.adj.patterns.get(m.id)?.join('|') || '') : '',
    Math.ceil(world.hull), world.phase, world.bought.includes('beacon') ? 1 : 0, Math.ceil(world.charge),
  ].join('/');
}

function menuScreen(): HTMLElement {
  return el('section', { class: 'panel', 'data-screen': 'menu' }, [
    el('p', { class: 'mark', text: 'VOID FOUNDRY' }),
    el('p', { class: 'sub', text: 'Build a reactor. Hold the field.' }),
    hide(button('Continue', 'continue', '', 'nav')),
    hide(button('Last expedition', 'last', '', 'nav')),
    button('New expedition', 'new', '', 'nav'),
    button('How to play', 'help', '', 'nav'),
    button('Achievements', 'achieve', '', 'nav'),
    button('Settings', 'settings', '', 'nav'),
    el('a', { class: 'home', href: 'https://dexmlabs.app/', text: 'dexmlabs.app' }),
  ]);
}

function newScreen(): HTMLElement {
  const reactors = el('div', {});
  for (const id of ['foundry', 'solar', 'bulwark'] as const) {
    const b = el('button', { class: 'choice', 'data-act': 'pick-reactor', 'data-id': id, type: 'button' }, [
      el('b', { text: REACTOR_COPY[id].name }),
      el('small', { text: REACTOR_COPY[id].line }),
    ]) as HTMLButtonElement;
    reactors.append(b);
  }
  const diffs = el('div', { class: 'seg' });
  for (const id of ['relaxed', 'standard', 'expert'] as const) {
    diffs.append(el('button', { class: 'choice', 'data-act': 'pick-diff', 'data-id': id, type: 'button' }, [
      el('b', { text: DIFFICULTY_COPY[id].name }),
      el('small', { text: DIFFICULTY_COPY[id].line }),
    ]));
  }
  return el('section', { class: 'panel', 'data-screen': 'new', hidden: 'true' }, [
    el('p', { class: 'sub', text: 'New expedition' }),
    el('h3', { class: 'lab', text: 'Reactor' }),
    reactors,
    el('h3', { class: 'lab', text: 'Field' }),
    el('div', {}, [
      scenarioButton('drift'),
      scenarioButton('rift'),
      scenarioButton('storm'),
    ]),
    el('h3', { class: 'lab', text: 'Core colour' }),
    el('div', { class: 'seg' }, [
      cosmeticButton('amber', 'Amber'),
      cosmeticButton('cyan', 'Cyan'),
      cosmeticButton('violet', 'Violet'),
    ]),
    el('h3', { class: 'lab', text: 'Difficulty' }),
    diffs,
    el('label', { class: 'seed', text: 'Seed' }, [
      el('input', { id: 'seed', type: 'number', min: '1', value: '1' }),
    ]),
    button('Shuffle seed', 'shuffle', '', 'nav'),
    button('Start expedition', 'start', '', 'nav'),
    button('Back', 'back', '', 'nav'),
  ]);
}

function scenarioButton(id: 'drift' | 'rift' | 'storm'): HTMLElement {
  return el('button', { class: 'choice', 'data-act': 'pick-scenario', 'data-id': id, type: 'button' }, [
    el('b', { text: SCENARIOS[id].name }),
    el('small', { text: SCENARIOS[id].line }),
  ]);
}

function cosmeticButton(id: string, name: string): HTMLElement {
  return el('button', { class: 'choice', 'data-act': 'pick-cosmetic', 'data-id': id, type: 'button' }, [
    el('b', { text: name }),
  ]);
}

function achieveScreen(): HTMLElement {
  return el('section', { class: 'panel', 'data-screen': 'achieve', hidden: 'true' }, [
    el('p', { class: 'sub', text: 'Achievements' }),
    el('h3', { class: 'lab', text: 'Unlocks' }),
    el('ul', { class: 'keys', id: 'unlocks' }),
    el('h3', { class: 'lab', text: 'Record' }),
    el('ul', { class: 'keys', id: 'achievements' }),
    button('Back', 'back', '', 'nav'),
  ]);
}

function helpScreen(): HTMLElement {
  return el('section', { class: 'panel help', 'data-screen': 'help', hidden: 'true' }, [
    el('p', { class: 'sub', text: 'How to play' }),
    el('p', { text: 'You are a reactor in an asteroid field. Hold the field, research a beacon, and break the sector guardian.' }),
    el('p', { text: 'Mining lasers cut rock into matter. Solar collectors make energy. Refineries beside lasers raise the yield. Labs spend matter and energy to make research. Capacitors store energy and steady what they touch. Turrets keep drifters and siphons off the core.' }),
    el('p', { text: 'Machines run on their own. What you place beside them changes how they run. Found patterns are kept in the journal.' }),
    el('p', { text: 'Drifters crack the hull. Siphons latch on and bleed the core until a turret clears them. Shard storms stall anything that is not beside a capacitor, and they crack the hull unless a capacitor sits beside the reactor.' }),
    el('p', { text: 'The expedition has three sectors. Fill the gate, choose one reward, and the next field opens. New machines join the rack as you go. In the last sector, research the beacon and break the guardian.' }),
    el('ul', { class: 'keys' }, [
      key('Left click', 'Select or place'),
      key('Drag', 'Pan the field'),
      key('Scroll', 'Zoom'),
      key('Number keys', 'Choose a machine on the rack'),
      key('X', 'Remove the selected machine'),
      key('Space', 'Pause'),
      key('T', 'Research'),
      key('J', 'Journal'),
      key('Esc', 'Cancel'),
      key('WASD', 'Pan'),
    ]),
    button('Back', 'back', '', 'nav'),
  ]);
}

function settingsScreen(): HTMLElement {
  return el('section', { class: 'panel', 'data-screen': 'settings', hidden: 'true' }, [
    el('p', { class: 'sub', text: 'Settings' }),
    el('label', { class: 'slider', text: 'Music' }, [el('input', { id: 'music', type: 'range', min: '0', max: '1', step: '0.01' })]),
    el('label', { class: 'slider', text: 'Effects' }, [el('input', { id: 'sfx', type: 'range', min: '0', max: '1', step: '0.01' })]),
    el('h3', { class: 'lab', text: 'Visuals' }),
    el('div', { class: 'seg' }, [
      el('button', { class: 'choice', 'data-act': 'vfx', 'data-id': 'full', type: 'button' }, [el('b', { text: 'Full' })]),
      el('button', { class: 'choice', 'data-act': 'vfx', 'data-id': 'low', type: 'button' }, [el('b', { text: 'Low' })]),
      el('button', { class: 'choice', 'data-act': 'vfx', 'data-id': 'off', type: 'button' }, [el('b', { text: 'Off' })]),
    ]),
    el('h3', { class: 'lab', text: 'Motion' }),
    el('div', { class: 'seg' }, [
      el('button', { class: 'choice', 'data-act': 'motion', 'data-id': 'full', type: 'button' }, [el('b', { text: 'Full' })]),
      el('button', { class: 'choice', 'data-act': 'motion', 'data-id': 'reduced', type: 'button' }, [el('b', { text: 'Reduced' })]),
    ]),
    button('Back', 'back', '', 'nav'),
  ]);
}

function pauseScreen(): HTMLElement {
  return el('section', { class: 'panel', 'data-screen': 'pause', hidden: 'true' }, [
    el('p', { class: 'mark', text: 'PAUSED' }),
    el('p', { class: 'sub', text: 'The field is holding.' }),
    button('Resume', 'resume', '', 'nav'),
    button('How to play', 'help', '', 'nav'),
    button('Settings', 'settings', '', 'nav'),
    button('Save and exit', 'save', '', 'nav'),
    button('Abandon expedition', 'abandon', '', 'nav'),
  ]);
}

function abandonScreen(): HTMLElement {
  return el('section', { class: 'panel', 'data-screen': 'abandon', hidden: 'true' }, [
    el('p', { class: 'sub', text: 'Abandon this expedition?' }),
    el('p', { text: 'The saved field on this device will be cleared.' }),
    button('Keep playing', 'resume', '', 'nav'),
    button('Abandon', 'abandon-yes', '', 'nav'),
  ]);
}

function summaryScreen(): HTMLElement {
  return el('section', { class: 'panel', 'data-screen': 'summary', hidden: 'true' }, [
    el('p', { class: 'mark', id: 'sum-title', text: '' }),
    el('p', { class: 'sub', id: 'sum-cause', text: '' }),
    el('div', { class: 'stats', id: 'sum-stats' }),
    button('New expedition', 'new', '', 'nav'),
    button('Main menu', 'menu', '', 'nav'),
  ]);
}

export function fillSummary(root: ParentNode, world: World) {
  const title = root.querySelector('#sum-title');
  const cause = root.querySelector('#sum-cause');
  const stats = root.querySelector('#sum-stats');
  if (title) title.textContent = world.status === 'won' ? 'THE FIELD IS YOURS' : 'THE CORE HAS FAILED';
  if (cause) cause.textContent = world.endCause || (world.status === 'won' ? 'The sector guardian is broken.' : 'The core failed.');
  if (!stats) return;
  const counts: Record<string, number> = {};
  for (const m of world.machines) counts[m.kind] = (counts[m.kind] ?? 0) + 1;
  const rows: [string, string][] = [
    ['Time', clockOf(world.time)],
    ['Seed', String(world.seed)],
    ['Reactor', REACTOR_COPY[world.reactor].name],
    ['Difficulty', DIFFICULTY_COPY[world.difficulty].name],
    ['Matter mined', String(Math.floor(world.stats.matterMined))],
    ['Research made', String(Math.floor(world.stats.researchMade))],
    ['Threats broken', String(world.stats.threatsDestroyed)],
    ['Storms weathered', String(world.stats.storms)],
    ['Patterns', String(world.discoveries.length)],
    ['Technologies', String(world.bought.length)],
    ['Machines', String(world.machines.length)],
    ['Hull left', String(Math.ceil(world.hull))],
  ];
  stats.replaceChildren(...rows.map(([k, v]) => el('div', {}, [el('span', { text: k }), document.createTextNode(v)])));
  void counts;
}

function toolbar(): HTMLElement {
  const bar = el('div', { id: 'toolbar' });
  MACHINES.forEach((m) => {
    const icon = document.createElement('canvas');
    icon.width = 88;
    icon.height = 88;
    icon.dataset.kind = m.kind;
    const btn = el('button', { class: 'tool', 'data-act': 'tool', 'data-kind': m.kind, type: 'button', 'aria-label': m.name + ', key ' + m.hotkey }, [
      icon,
      el('span', { text: m.hotkey + ' ' + shortName(m.kind) }),
      el('em', { text: '' }),
    ]);
    bar.append(btn);
  });
  return bar;
}

function sheet(): HTMLElement {
  return el('aside', { id: 'sheet', hidden: 'true' }, [
    button('Close', 'close'),
    el('div', { id: 'sheet-body' }),
  ]);
}

function res(kind: string, name: string, value: Text, rateText: Text): HTMLElement {
  return el('div', { class: 'res ' + kind }, [
    el('b', { text: name }),
    el('strong', {}, [value]),
    el('small', {}, [rateText]),
  ]);
}

function key(k: string, v: string): HTMLElement {
  return el('li', {}, [el('span', { text: k }), el('span', { text: v })]);
}

function hide(node: HTMLButtonElement): HTMLButtonElement {
  node.hidden = true;
  return node;
}

function button(label: string, act: string, extra = '', className = 'textbtn'): HTMLButtonElement {
  const attrs: Record<string, string> = { type: 'button', 'data-act': act, text: label };
  if (className) attrs.class = className;
  if (act === 'buy') attrs['data-id'] = extra;
  if (act === 'sheet') attrs['data-sheet'] = extra;
  if (act === 'zoom') attrs['data-dir'] = extra;
  if (act === 'tool') attrs['data-kind'] = extra;
  return el('button', attrs) as HTMLButtonElement;
}

function el(tag: string, attrs: Record<string, string> = {}, kids: (Node | string)[] = []): HTMLElement {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') node.textContent = v;
    else if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const kid of kids) node.append(kid);
  return node;
}

function text(): Text { return document.createTextNode(''); }

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const v = Math.max(0, n);
  if (v >= 100) return String(Math.floor(v));
  return (Math.floor(v * 10) / 10).toFixed(1);
}

function rate(inn: number, out: number, cap: number): string {
  return fmt(inn) + ' in   ' + fmt(out) + ' out   ' + fmt(cap) + ' store';
}

function clockOf(time: number): string {
  const s = Math.max(0, Math.floor(time));
  const m = Math.floor(s / 60);
  return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function setPressed(root: ParentNode, act: string, id: string) {
  for (const btn of root.querySelectorAll<HTMLButtonElement>(`[data-act="${act}"]`)) {
    btn.setAttribute('aria-pressed', btn.dataset.id === id ? 'true' : 'false');
  }
}

function pressed(root: ParentNode, act: string): string {
  const btn = root.querySelector<HTMLButtonElement>(`[data-act="${act}"][aria-pressed="true"]`);
  return btn?.dataset.id || '';
}
