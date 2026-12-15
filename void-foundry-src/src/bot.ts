import { CONFIG } from './config';
import type { DifficultyId, ReactorId } from './config';
import { D8, dist, reactorCenter } from './grid';
import {
  buyTech, canPlace, laserRange, machineCost, openSides, pickReward, place, raiseBeacon, step, upgrade, upgradeCost, weld,
} from './sim';
import type { MachineKind, World } from './types';

export type Strategy = 'balanced' | 'greedy' | 'turtle' | 'energy';

export interface Report {
  strategy: Strategy;
  seed: number;
  reactor: ReactorId;
  difficulty: DifficultyId;
  status: string;
  cause: string;
  seconds: number;
  hull: number;
  mined: number;
  research: number;
  machines: Record<string, number>;
  techs: string[];
  discoveries: string[];
  threats: number;
}

const PLANS: Record<Strategy, { solar: number; laser: number; refinery: number; capacitor: number; turret: number; lab: number; raise: number }> = {
  balanced: { solar: 4, laser: 4, refinery: 2, capacitor: 2, turret: 3, lab: 1, raise: 2 },
  greedy: { solar: 6, laser: 6, refinery: 3, capacitor: 0, turret: 0, lab: 2, raise: 0 },
  turtle: { solar: 3, laser: 3, refinery: 1, capacitor: 3, turret: 4, lab: 1, raise: 3 },
  energy: { solar: 6, laser: 3, refinery: 1, capacitor: 2, turret: 2, lab: 1, raise: 2 },
};

const TECH_ORDER = ['panel', 'ore', 'kinetic', 'banks', 'methods', 'heat', 'plating', 'bore', 'beacon'];

function count(world: World, kind: MachineKind): number {
  return world.machines.filter((m) => m.kind === kind).length;
}

function bestCell(world: World, kind: MachineKind, score: (x: number, y: number) => number): { x: number; y: number } | null {
  let pick: { x: number; y: number } | null = null;
  let best = -1e12;
  for (let y = 0; y < CONFIG.grid.h; y++) {
    for (let x = 0; x < CONFIG.grid.w; x++) {
      if (canPlace(world, kind, x, y) === null) {
        const s = score(x, y);
        if (s > best) {
          best = s;
          pick = { x, y };
        }
      }
    }
  }
  return best > -1e8 ? pick : null;
}

function oreScore(world: World, x: number, y: number, range: number): number {
  const core = reactorCenter();
  let ore = 0;
  for (const a of world.asteroids) {
    if (a.ore <= 0) continue;
    const d = dist(x + 0.5, y + 0.5, a.x + 0.5, a.y + 0.5);
    if (d <= range) ore += a.ore / (d + 0.35);
  }
  if (ore <= 0) return -1e9;
  return ore - dist(x + 0.5, y + 0.5, core.x, core.y) * 0.45;
}

function beside(world: World, x: number, y: number, kind: MachineKind): number {
  let n = 0;
  for (const m of world.machines) {
    if (m.kind === kind && Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= 1) n++;
  }
  return n;
}

function besideCore(x: number, y: number): boolean {
  for (const [dx, dy] of D8) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= CONFIG.grid.rx && nx < CONFIG.grid.rx + 2 && ny >= CONFIG.grid.ry && ny < CONFIG.grid.ry + 2) return true;
  }
  return false;
}

function tryPlace(world: World, kind: MachineKind, score: (x: number, y: number) => number): boolean {
  if (world.resources.matter + 1e-6 < machineCost(world, kind)) return false;
  const cell = bestCell(world, kind, score);
  if (!cell) return false;
  return place(world, kind, cell.x, cell.y).machine !== null;
}

function decide(world: World, strategy: Strategy) {
  if (world.offers?.length) {
    pickReward(world, world.offers[0]);
    return;
  }
  const plan = PLANS[strategy];
  const core = reactorCenter();
  if (world.hull < world.hullMax * 0.62) weld(world);

  const energyShort = world.rates.eIn + 0.05 < world.rates.eOut + (world.threats.length ? 1.4 : 0.35);
  if ((count(world, 'solar') === 0 || energyShort) && count(world, 'solar') < plan.solar) {
    const minOpen = count(world, 'solar') === 0 ? 2 : 3;
    if (tryPlace(world, 'solar', (x, y) => {
      const open = openSides(world, x, y);
      if (open < minOpen) return -1e9;
      return open * 12 + beside(world, x, y, 'solar') * 4 - dist(x, y, core.x, core.y) * 0.4;
    })) return;
  }

  if (count(world, 'laser') < 1 || (count(world, 'laser') < plan.laser && world.resources.matter > 28)) {
    const probe = world.machines.find((m) => m.kind === 'laser') ?? { level: 1, kind: 'laser' as const, id: 0, x: 0, y: 0, stunned: 0, worked: false, born: 0, cool: 0, targetX: -1, targetY: -1, angle: 0, latch: 0 };
    const range = laserRange(world, probe);
    if (tryPlace(world, 'laser', (x, y) => oreScore(world, x, y, range))) return;
  }

  const wantTurret = strategy !== 'greedy' && (world.time > 26 || world.threats.length > 0 || world.phase !== 'play');
  if (wantTurret && count(world, 'turret') < plan.turret) {
    if (tryPlace(world, 'turret', (x, y) => {
      let s = 0;
      if (besideCore(x, y)) s += 18;
      s += beside(world, x, y, 'capacitor') * 14;
      s += beside(world, x, y, 'turret') * 6;
      s -= dist(x, y, core.x, core.y) * 0.8;
      return s;
    })) return;
  }

  if (count(world, 'laser') >= 2 && count(world, 'refinery') < plan.refinery) {
    if (tryPlace(world, 'refinery', (x, y) => {
      const n = beside(world, x, y, 'laser');
      if (!n) return -1e9;
      return n * 20 + beside(world, x, y, 'refinery') * 8 + beside(world, x, y, 'capacitor') * 5 - dist(x, y, core.x, core.y) * 0.2;
    })) return;
  }

  if (plan.capacitor > 0 && count(world, 'capacitor') < plan.capacitor && (count(world, 'turret') > 0 || count(world, 'refinery') > 0)) {
    if (tryPlace(world, 'capacitor', (x, y) => {
      let s = besideCore(x, y) ? 16 : 0;
      s += beside(world, x, y, 'turret') * 12;
      s += beside(world, x, y, 'refinery') * 10;
      s += beside(world, x, y, 'capacitor') * 6;
      s -= dist(x, y, core.x, core.y) * 0.3;
      return s;
    })) return;
  }

  if (count(world, 'solar') < plan.solar && world.resources.matter > 16) {
    if (tryPlace(world, 'solar', (x, y) => {
      const open = openSides(world, x, y);
      if (open < 3) return -1e9;
      return open * 10 + beside(world, x, y, 'solar') * 5 - dist(x, y, core.x, core.y) * 0.35;
    })) return;
  }

  if (world.sector >= 2 && world.unlocked.includes('bay') && count(world, 'bay') < 1) {
    const probe = { level: 1, kind: 'laser' as const, id: 0, x: 0, y: 0, stunned: 0, worked: false, born: 0, cool: 0, targetX: -1, targetY: -1, angle: 0, latch: 0 };
    const range = laserRange(world, probe);
    if (tryPlace(world, 'bay', (x, y) => oreScore(world, x, y, range) - dist(x, y, core.x, core.y))) return;
  }
  if (world.sector >= 2 && world.unlocked.includes('fab') && count(world, 'bay') > 0 && count(world, 'fab') < 1) {
    const bay = world.machines.find((m) => m.kind === 'bay');
    if (bay && tryPlace(world, 'fab', (x, y) => (Math.max(Math.abs(x - bay.x), Math.abs(y - bay.y)) === 1 ? 30 : -1e9))) return;
  }
  if (world.sector >= 3 && world.unlocked.includes('repair') && count(world, 'repair') < 1 && strategy !== 'greedy') {
    if (tryPlace(world, 'repair', (x, y) => (besideCore(x, y) ? 12 : 0) - dist(x, y, core.x, core.y))) return;
  }

  const surplus = world.rates.eIn > world.rates.eOut + 0.45 || world.time > 70;
  if (plan.lab > 0 && count(world, 'lab') < plan.lab && surplus && world.resources.matter > 24) {
    if (tryPlace(world, 'lab', (x, y) => {
      const refinery = beside(world, x, y, 'refinery');
      const solar = beside(world, x, y, 'solar');
      if (!refinery && !solar && count(world, 'refinery') + count(world, 'solar') > 0) return -1e9;
      return refinery * 20 + solar * 20 + (refinery && solar ? 15 : 0) - dist(x, y, core.x, core.y) * 0.2;
    })) return;
  }

  if (world.resources.matter > 36) {
    const order: MachineKind[] = strategy === 'greedy'
      ? ['laser', 'solar', 'refinery', 'lab']
      : ['turret', 'laser', 'solar', 'lab', 'refinery', 'capacitor'];
    for (const kind of order) {
      const m = world.machines.find((mm) => mm.kind === kind && mm.level < 2);
      if (m && world.resources.matter >= upgradeCost(kind) + 8) {
        upgrade(world, m.id);
        return;
      }
    }
  }

  for (const id of TECH_ORDER) {
    if (id === 'beacon' && world.bought.filter((t) => t !== 'beacon').length < 4) continue;
    const before = world.bought.length;
    buyTech(world, id);
    if (world.bought.length !== before) return;
  }

  const ready = world.phase === 'play' && world.sector === 3 && world.bought.includes('beacon')
    && count(world, 'turret') >= plan.raise
    && world.hull > world.hullMax * (strategy === 'greedy' ? 0.2 : 0.5)
    && world.resources.matter >= CONFIG.beacon.matter
    && world.resources.energy >= CONFIG.beacon.energy
    && (strategy === 'greedy' || world.time > 150);
  if (ready) raiseBeacon(world);
}

export function advance(world: World, strategy: Strategy, seconds: number): { kinds: string[]; notes: string[] } {
  const kinds = new Set<string>();
  const notes = new Set<string>();
  const ticks = Math.max(1, Math.round(seconds * CONFIG.hz));
  for (let i = 0; i < ticks && world.status === 'run' && !world.offers; i++) {
    if (world.tick % 20 === 0) decide(world, strategy);
    const ev = step(world);
    for (const t of world.threats) kinds.add(t.kind);
    for (const e of ev) {
      if (e.type === 'warn' || e.type === 'storm' || e.type === 'depleted' || e.type === 'sector') {
        if (e.text) notes.add(e.text);
      }
    }
  }
  return { kinds: [...kinds], notes: [...notes] };
}

export function runStrategy(world: World, strategy: Strategy, limitSeconds = 22 * 60): Report {
  const limit = Math.round(limitSeconds * CONFIG.hz);
  while (world.status === 'run' && world.tick < limit) {
    if (world.tick % 20 === 0) decide(world, strategy);
    step(world);
  }
  const machines: Record<string, number> = {};
  for (const m of world.machines) machines[m.kind] = (machines[m.kind] ?? 0) + 1;
  return {
    strategy,
    seed: world.seed,
    reactor: world.reactor,
    difficulty: world.difficulty,
    status: world.tick >= limit && world.status === 'run' ? 'timeout' : world.status,
    cause: world.endCause,
    seconds: world.time,
    hull: world.hull,
    mined: world.stats.matterMined,
    research: world.stats.researchMade,
    machines,
    techs: world.bought.slice(),
    discoveries: world.discoveries.slice(),
    threats: world.stats.threatsDestroyed,
  };
}
