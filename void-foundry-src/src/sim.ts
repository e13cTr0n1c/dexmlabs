import { CONFIG, type DifficultyId } from './config';
import { COMBOS, TECHS } from './defs';
import { generateField } from './field';
import { D4, D8, dist, inBounds, isReactorCell, reactorCenter } from './grid';
import { makeRng } from './rng';
import type { Adj, Asteroid, Machine, MachineKind, NewRun, Rates, SimEvent, Threat, World } from './types';

const DT = 1 / CONFIG.hz;
const TECH_INDEX = new Map(TECHS.map((t) => [t.id, t]));

export function emptyAdj(): Adj {
  return {
    laserMult: new Map(),
    solarMult: new Map(),
    drawMult: new Map(),
    lab: new Map(),
    turret: new Map(),
    refund: 0,
    stormMachine: new Set(),
    stormReactor: false,
    patterns: new Map(),
    active: new Set(),
  };
}

function zeros(): number[] {
  return Array.from({ length: CONFIG.hz }, () => 0);
}

function diffOf(id: DifficultyId) {
  return CONFIG.difficulty[id];
}

export function createWorld(opts: NewRun): World {
  const rc = CONFIG.reactors[opts.reactor];
  const diff = diffOf(opts.difficulty);
  const rng = makeRng((opts.seed ^ 0x9e3779b9) >>> 0);
  const hull = rc.hull + diff.hull;
  const world: World = {
    v: 1,
    seed: opts.seed >>> 0,
    difficulty: opts.difficulty,
    reactor: opts.reactor,
    tick: 0,
    time: 0,
    status: 'run',
    phase: 'play',
    endCause: '',
    resources: {
      matter: Math.max(0, rc.matter + diff.matter),
      energy: Math.max(0, rc.energy + diff.energy),
      research: 0,
    },
    caps: { matter: 0, energy: 0, research: 0 },
    hull,
    hullMax: hull,
    asteroids: generateField(opts.seed >>> 0),
    machines: [],
    threats: [],
    nextMachine: 1,
    nextThreat: 1,
    bought: [],
    discoveries: [],
    storm: { mode: 'idle', timer: 0, clock: 0 },
    spawnAcc: 0,
    charge: 0,
    weldCd: 0,
    rng: rng.state(),
    flags: { warned: false, intro: false },
    roll: { i: 0, n: 0, mIn: zeros(), mOut: zeros(), eIn: zeros(), eOut: zeros(), rIn: zeros(), rOut: zeros() },
    stats: {
      matterMined: 0, energyMade: 0, researchMade: 0, threatsDestroyed: 0, storms: 0,
      built: 0, removed: 0, welded: 0, damageTaken: 0, techs: 0, lastHit: '',
    },
    showcase: !!opts.showcase,
    powered: new Set(),
    adj: emptyAdj(),
    rates: { mIn: 0, mOut: 0, eIn: 0, eOut: 0, rIn: 0, rOut: 0 },
  };
  derive(world);
  return world;
}

export function machineCost(world: World, kind: MachineKind): number {
  const base = kind === 'laser' ? CONFIG.laser.cost
    : kind === 'refinery' ? CONFIG.refinery.cost
      : kind === 'solar' ? CONFIG.solar.cost
        : kind === 'capacitor' ? CONFIG.capacitor.cost
          : kind === 'lab' ? CONFIG.lab.cost
            : CONFIG.turret.cost;
  const mult = kind === 'turret' ? CONFIG.reactors[world.reactor].turret : 1;
  return Math.ceil(base * mult);
}

export function upgradeCost(kind: MachineKind): number {
  if (kind === 'laser') return CONFIG.laser.upgrade;
  if (kind === 'refinery') return CONFIG.refinery.upgrade;
  if (kind === 'solar') return CONFIG.solar.upgrade;
  if (kind === 'capacitor') return CONFIG.capacitor.upgrade;
  if (kind === 'lab') return CONFIG.lab.upgrade;
  return CONFIG.turret.upgrade;
}

function mapMachines(world: World): Map<string, Machine> {
  const map = new Map<string, Machine>();
  for (const m of world.machines) map.set(m.x + ',' + m.y, m);
  return map;
}

function at(map: Map<string, Machine>, x: number, y: number): Machine | undefined {
  return map.get(x + ',' + y);
}

function near(map: Map<string, Machine>, x: number, y: number, dirs: ReadonlyArray<readonly [number, number]>, kind?: MachineKind): Machine[] {
  const out: Machine[] = [];
  for (const [dx, dy] of dirs) {
    const m = at(map, x + dx, y + dy);
    if (m && (!kind || m.kind === kind)) out.push(m);
  }
  return out;
}

export function openSides(world: World, x: number, y: number): number {
  let n = 0;
  for (const [dx, dy] of D4) {
    const nx = x + dx;
    const ny = y + dy;
    if (!inBounds(nx, ny) || isReactorCell(nx, ny)) continue;
    if (world.machines.some((m) => m.x === nx && m.y === ny)) continue;
    if (world.asteroids.some((a) => a.x === nx && a.y === ny && a.ore > 0)) continue;
    n++;
  }
  return n;
}

export function laserRange(world: World, m: Machine): number {
  let range = m.level >= 2 ? CONFIG.laser.rangeL2 : CONFIG.laser.range;
  if (world.bought.includes('bore')) range += CONFIG.tech.bore.range;
  return range;
}

export function laserTarget(world: World, m: Machine): Asteroid | null {
  const range = laserRange(world, m);
  const cx = m.x + 0.5;
  const cy = m.y + 0.5;
  let best: Asteroid | null = null;
  let bestD = Infinity;
  for (const a of world.asteroids) {
    if (a.ore <= 0) continue;
    const d = dist(cx, cy, a.x + 0.5, a.y + 0.5);
    if (d > range + 1e-9) continue;
    if (!best || d < bestD - 1e-9 || (Math.abs(d - bestD) < 1e-9 && (a.x < best.x || (a.x === best.x && a.y < best.y)))) {
      best = a;
      bestD = d;
    }
  }
  return best;
}

function note(adj: Adj, id: number, label: string, combo: string) {
  const list = adj.patterns.get(id) ?? [];
  if (!list.includes(label)) list.push(label);
  adj.patterns.set(id, list);
  adj.active.add(combo);
}

/** Adjacency, tech and reactor traits. `powered` is the set of machines that ran this tick. */
export function computeAdj(world: World, powered: Set<number>): Adj {
  const adj = emptyAdj();
  const map = mapMachines(world);
  const rc = CONFIG.reactors[world.reactor];

  for (const m of world.machines) {
    if (m.kind !== 'capacitor') continue;
    for (const [dx, dy] of D8) {
      if (isReactorCell(m.x + dx, m.y + dy)) adj.stormReactor = true;
    }
  }

  for (const m of world.machines) {
    const caps = near(map, m.x, m.y, D8, 'capacitor');
    const stabilise = caps.length > 0 ? (1 - CONFIG.capacitor.stabilise) : 1;
    adj.drawMult.set(m.id, stabilise);
    if (m.kind === 'capacitor' || caps.length > 0) adj.stormMachine.add(m.id);

    if (m.kind === 'laser') {
      let bonus = 0;
      for (const ref of near(map, m.x, m.y, D8, 'refinery')) {
        if (!powered.has(ref.id)) continue;
        let b = CONFIG.refinery.bonus + (ref.level >= 2 ? CONFIG.refinery.bonusL2 : 0);
        if (world.bought.includes('heat')) b += CONFIG.tech.heat.bonus;
        const others = near(map, ref.x, ref.y, D8, 'refinery');
        const cooled = near(map, ref.x, ref.y, D8, 'capacitor').length > 0;
        const over = others.length >= 2 && !cooled;
        if (others.length >= 1 && !over) b += CONFIG.refinery.heatShare;
        if (over) b = CONFIG.refinery.overheat;
        if (b > bonus) bonus = b;
      }
      let mult = 1 + bonus;
      if (world.bought.includes('ore')) mult *= 1 + CONFIG.tech.ore.mine;
      adj.laserMult.set(m.id, mult);
      if (bonus > 0) note(adj, m.id, 'Bore link', 'bore');
    }

    if (m.kind === 'refinery') {
      const others = near(map, m.x, m.y, D8, 'refinery');
      const cooled = caps.length > 0;
      const over = others.length >= 2 && !cooled;
      if (others.length >= 1 && !over) note(adj, m.id, 'Heat share', 'heat');
      if (over) note(adj, m.id, 'Overheat', 'overheat');
      if (cooled) {
        note(adj, m.id, 'Heat recycler', 'recycler');
        if (powered.has(m.id)) adj.refund += CONFIG.refinery.refund;
      }
    }

    if (m.kind === 'solar') {
      const open = openSides(world, m.x, m.y);
      const mates = near(map, m.x, m.y, D4, 'solar').length;
      const lattice = Math.min(CONFIG.solar.latticeCap, mates * CONFIG.solar.lattice);
      const base = m.level >= 2 ? CONFIG.solar.genL2 : CONFIG.solar.gen;
      let mult = rc.solar * (1 + CONFIG.solar.open[open] + lattice);
      if (world.bought.includes('panel')) mult *= 1 + CONFIG.tech.panel.solar;
      adj.solarMult.set(m.id, base * mult);
      if (open >= 3) note(adj, m.id, 'Open sky', 'sky');
      if (mates >= 1) note(adj, m.id, 'Solar lattice', 'lattice');
    }

    if (m.kind === 'capacitor' && near(map, m.x, m.y, D8, 'capacitor').length > 0) {
      note(adj, m.id, 'Capacitor bank', 'bank');
    }

    if (m.kind === 'lab') {
      const refs = near(map, m.x, m.y, D8, 'refinery').filter((r) => powered.has(r.id));
      const sols = near(map, m.x, m.y, D8, 'solar');
      let research = (m.level >= 2 ? CONFIG.lab.researchL2 : CONFIG.lab.research) * rc.lab;
      if (world.bought.includes('methods')) research *= 1 + CONFIG.tech.methods.research;
      let energy = stabilise;
      let matter = CONFIG.lab.matter;
      if (refs.length && sols.length) {
        research *= CONFIG.lab.instituteResearch;
        matter *= CONFIG.lab.instituteMatter;
        energy *= CONFIG.lab.instituteEnergy;
        note(adj, m.id, 'Field institute', 'institute');
      } else if (refs.length) {
        research *= CONFIG.lab.refineryResearch;
        matter *= CONFIG.lab.refineryMatter;
      } else if (sols.length) {
        energy *= CONFIG.lab.solarEnergy;
      }
      adj.lab.set(m.id, { r: research, e: energy, m: matter });
    }

    if (m.kind === 'turret') {
      let damage = m.level >= 2 ? CONFIG.turret.damageL2 : CONFIG.turret.damage;
      if (world.bought.includes('kinetic')) damage *= 1 + CONFIG.tech.kinetic.damage;
      let cd = CONFIG.turret.cooldown;
      let range = m.level >= 2 ? CONFIG.turret.rangeL2 : CONFIG.turret.range;
      let shot = CONFIG.turret.shot * stabilise;
      if (caps.length) {
        cd *= CONFIG.turret.chargedCd;
        shot *= CONFIG.turret.chargedShot;
        note(adj, m.id, 'Charged barrel', 'barrel');
      }
      let besideCore = false;
      for (const [dx, dy] of D8) if (isReactorCell(m.x + dx, m.y + dy)) besideCore = true;
      if (besideCore) {
        range += CONFIG.turret.overwatchRange;
        damage *= CONFIG.turret.overwatchDamage;
        note(adj, m.id, 'Overwatch', 'overwatch');
      }
      if (near(map, m.x, m.y, D8, 'turret').length) {
        damage *= CONFIG.turret.battery;
        note(adj, m.id, 'Battery fire', 'battery');
      }
      adj.turret.set(m.id, { damage, cd, range, shot });
    }
  }
  return adj;
}

export function recomputeCaps(world: World): void {
  const rc = CONFIG.reactors[world.reactor];
  let energy = CONFIG.caps.energy + rc.energyCap;
  let matter = CONFIG.caps.matter + rc.matterCap;
  let research = CONFIG.caps.research;
  const map = mapMachines(world);
  for (const m of world.machines) {
    if (m.kind === 'capacitor') {
      let store = CONFIG.capacitor.storage + (m.level >= 2 ? CONFIG.capacitor.storageL2 : 0);
      if (world.bought.includes('banks')) store *= 1 + CONFIG.tech.banks.storage;
      if (near(map, m.x, m.y, D8, 'capacitor').length) store += CONFIG.capacitor.bank;
      energy += store;
    } else if (m.kind === 'refinery') matter += CONFIG.refinery.storage;
    else if (m.kind === 'lab') research += CONFIG.lab.storage;
  }
  world.caps = { matter, energy, research };
  world.resources.matter = Math.min(world.resources.matter, matter);
  world.resources.energy = Math.min(world.resources.energy, energy);
  world.resources.research = Math.min(world.resources.research, research);
}

function ratesFrom(world: World): Rates {
  const scale = world.roll.n > 0 ? CONFIG.hz / world.roll.n : 0;
  const sum = (arr: number[]) => {
    let s = 0;
    for (const n of arr) s += n;
    return s * scale;
  };
  return {
    mIn: sum(world.roll.mIn), mOut: sum(world.roll.mOut),
    eIn: sum(world.roll.eIn), eOut: sum(world.roll.eOut),
    rIn: sum(world.roll.rIn), rOut: sum(world.roll.rOut),
  };
}

function recordDiscoveries(world: World, ev?: SimEvent[]) {
  for (const id of world.adj.active) {
    if (world.discoveries.includes(id)) continue;
    world.discoveries.push(id);
    const combo = COMBOS.find((c) => c.id === id);
    ev?.push({ type: 'discover', x: reactorCenter().x, y: reactorCenter().y, text: combo?.name ?? id });
  }
}

export function derive(world: World): void {
  recomputeCaps(world);
  const powered = new Set<number>();
  for (const m of world.machines) {
    if (m.kind === 'solar' || m.kind === 'capacitor' || m.worked) powered.add(m.id);
  }
  world.powered = powered;
  world.adj = computeAdj(world, powered);
  world.rates = ratesFrom(world);
  recordDiscoveries(world);
}

export function canPlace(world: World, kind: MachineKind, x: number, y: number): string | null {
  if (world.status !== 'run') return 'The expedition is over';
  if (!inBounds(x, y)) return 'Outside the field';
  if (isReactorCell(x, y)) return 'That is the reactor';
  if (world.asteroids.some((a) => a.x === x && a.y === y && a.ore > 0)) return 'Rock in the way';
  if (world.machines.some((m) => m.x === x && m.y === y)) return 'Occupied';
  if (world.machines.length >= CONFIG.maxMachines) return 'The field is full';
  const cost = machineCost(world, kind);
  if (world.resources.matter + 1e-6 < cost) return 'Need ' + cost + ' matter';
  return null;
}

export function place(world: World, kind: MachineKind, x: number, y: number): { machine: Machine | null; reason: string | null; events: SimEvent[] } {
  const reason = canPlace(world, kind, x, y);
  if (reason) return { machine: null, reason, events: [] };
  const cost = machineCost(world, kind);
  world.resources.matter -= cost;
  const machine: Machine = {
    id: world.nextMachine++,
    kind, x, y, level: 1, stunned: 0, worked: false, born: world.time,
    cool: 0, targetX: -1, targetY: -1, angle: 0, latch: 0,
  };
  world.machines.push(machine);
  world.stats.built++;
  derive(world);
  return { machine, reason: null, events: [{ type: 'place', x, y, text: kind }] };
}

export function demolish(world: World, id: number): string | null {
  const index = world.machines.findIndex((m) => m.id === id);
  if (index < 0) return 'Nothing to remove';
  const m = world.machines[index];
  let paid = machineCost(world, m.kind);
  if (m.level >= 2) paid += upgradeCost(m.kind);
  const rate = world.stats.matterMined < CONFIG.refund.earlyUntilMined ? CONFIG.refund.early : CONFIG.refund.late;
  world.resources.matter += Math.floor(paid * rate);
  world.machines.splice(index, 1);
  for (const t of world.threats) if (t.latch === id) t.latch = 0;
  world.stats.removed++;
  derive(world);
  return null;
}

export function upgrade(world: World, id: number): string | null {
  const m = world.machines.find((mm) => mm.id === id);
  if (!m) return 'Nothing selected';
  if (m.level >= 2) return 'Already improved';
  const cost = upgradeCost(m.kind);
  if (world.resources.matter + 1e-6 < cost) return 'Need ' + cost + ' matter';
  world.resources.matter -= cost;
  m.level = 2;
  derive(world);
  return null;
}

export function buyTech(world: World, id: string): string | null {
  const found = TECH_INDEX.get(id);
  if (!found) return 'Unknown technology';
  if (world.bought.includes(id)) return 'Already researched';
  if (!found.requires(world.bought)) return found.need || 'Locked';
  if (world.resources.research + 1e-6 < found.cost) return 'Need ' + found.cost + ' research';
  if (world.status !== 'run') return 'The expedition is over';
  world.resources.research -= found.cost;
  world.bought.push(id);
  world.stats.techs++;
  if (id === 'plating') {
    world.hullMax += CONFIG.tech.plating.hull;
    world.hull = Math.min(world.hullMax, world.hull + CONFIG.tech.plating.hull);
  }
  derive(world);
  return null;
}

export function weld(world: World): string | null {
  if (world.status !== 'run') return 'The expedition is over';
  if (world.weldCd > 0) return 'Weld is cooling';
  if (world.hull >= world.hullMax - 0.05) return 'Hull is intact';
  if (world.resources.matter + 1e-6 < CONFIG.weld.cost) return 'Need ' + CONFIG.weld.cost + ' matter';
  world.resources.matter -= CONFIG.weld.cost;
  world.hull = Math.min(world.hullMax, world.hull + CONFIG.weld.heal);
  world.weldCd = CONFIG.weld.cd;
  world.stats.welded++;
  return null;
}

export function raiseBeacon(world: World): string | null {
  if (world.status !== 'run') return 'The expedition is over';
  if (world.phase !== 'play') return 'The beacon is already up';
  if (!world.bought.includes('beacon')) return 'Research the sector beacon first';
  if (world.resources.matter + 1e-6 < CONFIG.beacon.matter) return 'Need ' + CONFIG.beacon.matter + ' matter';
  if (world.resources.energy + 1e-6 < CONFIG.beacon.energy) return 'Need ' + CONFIG.beacon.energy + ' energy';
  world.resources.matter -= CONFIG.beacon.matter;
  world.resources.energy -= CONFIG.beacon.energy;
  world.phase = 'charge';
  world.charge = CONFIG.beacon.charge;
  spawnDrifter(world, false);
  spawnDrifter(world, false);
  return null;
}

export function objective(world: World): string {
  if (world.status === 'won') return 'The field is yours';
  if (world.status === 'lost') return 'The core has failed';
  if (world.phase === 'guardian') return 'Break the guardian';
  if (world.phase === 'charge') return 'Hold while the beacon rises';
  if (world.bought.includes('beacon')) return 'Raise the beacon when you can hold the guardian';
  if (!world.machines.some((m) => m.kind === 'laser')) return 'Place a mining laser beside an asteroid';
  if (!world.machines.some((m) => m.kind === 'solar')) return 'Place a solar collector on open ground';
  if (world.time < 90 && !world.machines.some((m) => m.kind === 'turret')) return 'Place a turret before the field answers';
  if (world.bought.filter((id) => id !== 'beacon').length < 4) return 'Research four technologies, then the beacon';
  return 'Finish the sector beacon research';
}

function rollPush(world: World, mIn: number, mOut: number, eIn: number, eOut: number, rIn: number, rOut: number) {
  const r = world.roll;
  r.mIn[r.i] = mIn;
  r.mOut[r.i] = mOut;
  r.eIn[r.i] = eIn;
  r.eOut[r.i] = eOut;
  r.rIn[r.i] = rIn;
  r.rOut[r.i] = rOut;
  r.i = (r.i + 1) % CONFIG.hz;
  r.n = Math.min(CONFIG.hz, r.n + 1);
}

function rngOf(world: World) {
  const rng = makeRng(1);
  rng.set(world.rng);
  return rng;
}

function spawnAtEdge(world: World): { x: number; y: number } {
  const rng = rngOf(world);
  const side = Math.floor(rng.next() * 4);
  const t = rng.next();
  const W = CONFIG.grid.w;
  const H = CONFIG.grid.h;
  world.rng = rng.state();
  if (side === 0) return { x: 0.7, y: 1 + t * (H - 2) };
  if (side === 1) return { x: W - 1.3, y: 1 + t * (H - 2) };
  if (side === 2) return { x: 1 + t * (W - 2), y: 0.7 };
  return { x: 1 + t * (W - 2), y: H - 1.3 };
}

function pushThreat(world: World, partial: Omit<Threat, 'id' | 'age' | 'angle'>): Threat {
  const t: Threat = { ...partial, id: world.nextThreat++, age: 0, angle: 0 };
  world.threats.push(t);
  return t;
}

function spawnDrifter(world: World, intro: boolean): Threat {
  const diff = diffOf(world.difficulty);
  const pos = spawnAtEdge(world);
  const scale = 1 + Math.max(0, world.time - 50) / CONFIG.drifter.hpRamp;
  const hp = CONFIG.drifter.hp * scale * diff.hp * (intro ? CONFIG.drifter.introHp : 1);
  const hit = CONFIG.drifter.damage * diff.dmg * (intro ? CONFIG.drifter.introDmg : 1);
  return pushThreat(world, {
    kind: 'drifter', x: pos.x, y: pos.y, hp, maxHp: hp, latch: 0, cool: 0, flag: intro ? 1 : 0, hit,
  });
}

function spawnSiphon(world: World): Threat {
  const diff = diffOf(world.difficulty);
  const pos = spawnAtEdge(world);
  const scale = 1 + Math.max(0, world.time - 80) / (CONFIG.drifter.hpRamp + 80);
  const hp = CONFIG.siphon.hp * scale * diff.hp;
  return pushThreat(world, {
    kind: 'siphon', x: pos.x, y: pos.y, hp, maxHp: hp, latch: 0, cool: 0, flag: 0, hit: CONFIG.siphon.hull * diff.dmg,
  });
}

function spawnBolt(world: World, x: number, y: number): Threat {
  const diff = diffOf(world.difficulty);
  return pushThreat(world, {
    kind: 'bolt', x, y, hp: CONFIG.bolt.hp, maxHp: CONFIG.bolt.hp, latch: 0, cool: 0, flag: 0,
    hit: CONFIG.bolt.damage * diff.dmg,
  });
}

function spawnGuardian(world: World): Threat {
  const diff = diffOf(world.difficulty);
  const c = reactorCenter();
  const hp = CONFIG.guardian.hp * diff.guard;
  return pushThreat(world, {
    kind: 'guardian', x: c.x + CONFIG.guardian.radius, y: c.y, hp, maxHp: hp, latch: 0,
    cool: 1.2, flag: 0, hit: 0,
  });
}

function hurt(world: World, amount: number, cause: string, ev: SimEvent[], x: number, y: number) {
  if (world.showcase || world.status !== 'run' || amount <= 0) return;
  world.hull -= amount;
  world.stats.damageTaken += amount;
  world.stats.lastHit = cause;
  ev.push({ type: 'hit', x, y, text: cause });
  if (world.hull <= 0) {
    world.hull = 0;
    world.status = 'lost';
    world.endCause = cause;
    ev.push({ type: 'lose', x, y, text: cause });
  }
}

function pickTarget(world: World, m: Machine, range: number): Threat | null {
  const stuck = world.threats.find((t) => t.kind === 'siphon' && t.latch === m.id && t.hp > 0);
  if (stuck) return stuck;
  const core = reactorCenter();
  let best: Threat | null = null;
  let bestScore = -1e9;
  for (const t of world.threats) {
    if (t.hp <= 0) continue;
    if (dist(m.x + 0.5, m.y + 0.5, t.x, t.y) > range) continue;
    const toCore = dist(t.x, t.y, core.x, core.y);
    let score = 200 - toCore;
    if (t.kind === 'siphon' && t.latch !== 0) score = 1000 - toCore;
    else if ((t.kind === 'drifter' || t.kind === 'bolt') && toCore < 2.6) score = 820 - toCore;
    else if (t.kind === 'guardian') score = 560;
    else if (t.kind === 'siphon') score = 440 - toCore;
    else if (t.kind === 'drifter') score = 320 - toCore;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

function running(world: World): boolean {
  return world.status === 'run';
}

function killThreat(world: World, t: Threat): boolean {
  t.hp = 0;
  if (t.kind !== 'bolt') world.stats.threatsDestroyed++;
  if (t.kind === 'guardian' && running(world)) {
    world.status = 'won';
    world.endCause = 'The sector guardian is broken.';
    return true;
  }
  return false;
}

function bandEvery(time: number): number {
  for (const band of CONFIG.spawns.bands) {
    if (time < band.until) return band.every;
  }
  return 7.5;
}

function moveTowards(t: Threat, x: number, y: number, speed: number) {
  const d = dist(t.x, t.y, x, y);
  if (d < 1e-6) return;
  const step = Math.min(d, speed * DT);
  t.x += ((x - t.x) / d) * step;
  t.y += ((y - t.y) / d) * step;
  t.angle = Math.atan2(y - t.y, x - t.x);
}

export function step(world: World): SimEvent[] {
  if (world.status !== 'run') return [];
  const ev: SimEvent[] = [];
  world.tick++;
  world.time += DT;
  const diff = diffOf(world.difficulty);
  const rc = CONFIG.reactors[world.reactor];

  for (const m of world.machines) {
    m.stunned = Math.max(0, m.stunned - DT);
    m.worked = false;
    m.latch = 0;
    m.cool = Math.max(0, m.cool - DT);
  }
  for (const t of world.threats) {
    if (t.kind !== 'siphon' || t.latch <= 0) continue;
    const host = world.machines.find((m) => m.id === t.latch);
    if (host) host.latch = t.id;
    else t.latch = 0;
  }
  world.weldCd = Math.max(0, world.weldCd - DT);

  // Structural forecast, then revise once we know who received power.
  let energy = world.resources.energy;
  const preview = computeAdj(world, new Set(world.machines.filter((m) => m.kind !== 'laser').map((m) => m.id)));
  let eIn = rc.trickle * DT;
  for (const m of world.machines) {
    if (m.kind === 'solar' && m.stunned <= 0) eIn += (preview.solarMult.get(m.id) ?? 0) * DT;
  }
  energy = Math.min(world.caps.energy, energy + eIn);
  let eOut = 0;

  if (!world.showcase && world.threats.some((t) => t.hp > 0)) {
    for (const m of world.machines) {
      if (m.kind !== 'turret' || m.stunned > 0) continue;
      const spec = preview.turret.get(m.id);
      if (!spec || m.cool > 0) continue;
      const target = pickTarget(world, m, spec.range);
      if (!target) continue;
      if (energy + 1e-9 < spec.shot) continue;
      energy -= spec.shot;
      eOut += spec.shot;
      m.cool = spec.cd;
      m.worked = true;
      m.angle = Math.atan2(target.y - (m.y + 0.5), target.x - (m.x + 0.5));
      target.hp -= spec.damage;
      ev.push({ type: 'shot', x: m.x + 0.5, y: m.y + 0.5, x2: target.x, y2: target.y });
      if (target.hp <= 0 && killThreat(world, target)) {
        ev.push({ type: 'win', x: target.x, y: target.y, text: world.endCause });
      }
    }
  }
  world.threats = world.threats.filter((t) => t.hp > 0);

  const willing = world.machines.filter((m) => {
    if (m.stunned > 0) return false;
    if (m.latch && m.kind !== 'turret') return false;
    if (m.kind === 'laser') return !!laserTarget(world, m);
    if (m.kind === 'refinery') return true;
    return false;
  });
  const order: MachineKind[] = ['laser', 'refinery'];
  willing.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.id - b.id);
  const powered = new Set<number>();
  for (const m of world.machines) {
    if (m.kind === 'solar' || m.kind === 'capacitor') powered.add(m.id);
    if (m.worked) powered.add(m.id);
  }
  for (const m of willing) {
    if (!running(world)) break;
    let cost = 0;
    if (m.kind === 'laser') cost = (m.level >= 2 ? CONFIG.laser.drawL2 : CONFIG.laser.draw) * (preview.drawMult.get(m.id) ?? 1) * DT;
    else if (m.kind === 'refinery') cost = CONFIG.refinery.draw * (preview.drawMult.get(m.id) ?? 1) * DT;
    if (energy + 1e-9 < cost) continue;
    energy -= cost;
    eOut += cost;
    powered.add(m.id);
    m.worked = true;
  }

  const adj = computeAdj(world, powered);
  let mIn = 0;
  let mOut = 0;
  let rIn = 0;
  const rOut = 0;
  const gone: Asteroid[] = [];
  for (const m of world.machines) {
    if (m.kind !== 'laser' || !powered.has(m.id)) {
      if (m.kind === 'laser') {
        const ghost = laserTarget(world, m);
        m.targetX = ghost ? ghost.x + 0.5 : -1;
        m.targetY = ghost ? ghost.y + 0.5 : -1;
      }
      continue;
    }
    const rock = laserTarget(world, m);
    if (!rock) continue;
    m.targetX = rock.x + 0.5;
    m.targetY = rock.y + 0.5;
    const rate = (m.level >= 2 ? CONFIG.laser.mineL2 : CONFIG.laser.mine) * (adj.laserMult.get(m.id) ?? 1);
    let take = Math.min(rock.ore, rate * DT);
    rock.ore -= take;
    if (rock.ore <= 0.0008) {
      take += rock.ore;
      rock.ore = 0;
      gone.push(rock);
    }
    const matter = take * (rock.kind === 'ice' ? CONFIG.ice.matter : 1);
    const research = rock.kind === 'ice' ? take * CONFIG.ice.research : 0;
    mIn += matter;
    rIn += research;
    world.stats.matterMined += matter;
    if (rock.kind === 'ice' && !world.discoveries.includes('cold')) {
      world.discoveries.push('cold');
      ev.push({ type: 'discover', x: rock.x, y: rock.y, text: 'Cold seam' });
    }
    if (ev.length < 36) ev.push({ type: 'mine', x: m.x + 0.5, y: m.y + 0.5, x2: rock.x + 0.5, y2: rock.y + 0.5 });
  }
  if (gone.length) {
    const dead = new Set(gone);
    world.asteroids = world.asteroids.filter((a) => !dead.has(a) && a.ore > 0);
    for (const a of gone) ev.push({ type: 'depleted', x: a.x, y: a.y });
  }

  let matterPool = world.resources.matter + mIn;
  for (const m of world.machines) {
    if (m.kind !== 'lab' || m.stunned > 0 || m.latch) continue;
    const lab = adj.lab.get(m.id);
    if (!lab) continue;
    const cost = CONFIG.lab.draw * lab.e * DT;
    const matterNeed = lab.m * DT;
    if (matterPool + 1e-9 < matterNeed || energy + 1e-9 < cost) continue;
    matterPool -= matterNeed;
    energy -= cost;
    eOut += cost;
    mOut += matterNeed;
    rIn += lab.r * DT;
    world.stats.researchMade += lab.r * DT;
    m.worked = true;
    powered.add(m.id);
  }

  eIn += adj.refund * DT;
  energy = Math.min(world.caps.energy, energy + adj.refund * DT);
  world.stats.energyMade += eIn;

  world.resources.matter = Math.min(world.caps.matter, matterPool);
  world.resources.energy = Math.min(world.caps.energy, energy);
  world.resources.research = Math.min(world.caps.research, world.resources.research + rIn);
  world.adj = adj;

  if (!world.showcase && running(world)) {
    const core = reactorCenter();
    for (const t of world.threats) {
      if (!running(world) || t.hp <= 0) continue;
      t.age += DT;
      if (t.kind === 'drifter' || t.kind === 'bolt') {
        const d = dist(t.x, t.y, core.x, core.y);
        if (d <= CONFIG.drifter.hit) {
          const cause = t.kind === 'bolt' ? 'The guardian bolt broke the hull.' : 'A drifter reached the core.';
          hurt(world, t.hit, cause, ev, core.x, core.y);
          t.hp = 0;
          continue;
        }
        moveTowards(t, core.x, core.y, t.kind === 'bolt' ? CONFIG.bolt.speed : CONFIG.drifter.speed);
      } else if (t.kind === 'siphon') {
        stepSiphon(world, t, ev);
      } else if (t.kind === 'guardian') {
        stepGuardian(world, t, ev);
      }
    }
    world.threats = world.threats.filter((t) => t.hp > 0);
    if (running(world)) {
      stepSpawns(world, ev, diff.rate);
      stepStorm(world, ev, diff.dmg);
    }
  }

  if (running(world)) recordDiscoveries(world, ev);

  rollPush(world, mIn, mOut, eIn, eOut, rIn, rOut);
  world.powered = powered;
  world.adj = adj;
  world.rates = ratesFrom(world);
  return ev;
}

function coreX() { return reactorCenter().x; }
function coreY() { return reactorCenter().y; }

function stepSiphon(world: World, t: Threat, ev: SimEvent[]) {
  if (t.latch !== 0) {
    const host = t.latch === -1 ? null : world.machines.find((m) => m.id === t.latch);
    if (t.latch !== -1 && !host) t.latch = 0;
    else {
      if (host) {
        t.x = host.x + 0.5;
        t.y = host.y + 0.5;
        host.latch = t.id;
        if (host.kind !== 'turret') host.worked = false;
      } else {
        const c = reactorCenter();
        t.x = c.x;
        t.y = c.y;
      }
      hurt(world, t.hit * DT, 'A siphon bled the core.', ev, t.x, t.y);
      return;
    }
  }
  const economy = world.machines.filter((m) => m.kind !== 'turret');
  const pool = economy.length ? economy : world.machines;
  if (!pool.length) {
    const c = reactorCenter();
    if (dist(t.x, t.y, c.x, c.y) <= 1.35) {
      t.latch = -1;
      return;
    }
    moveTowards(t, c.x, c.y, CONFIG.siphon.speed);
    return;
  }
  let best = pool[0];
  let bestD = Infinity;
  for (const m of pool) {
    const d = dist(t.x, t.y, m.x + 0.5, m.y + 0.5);
    if (d < bestD - 1e-9 || (Math.abs(d - bestD) < 1e-9 && m.id < best.id)) {
      best = m;
      bestD = d;
    }
  }
  if (bestD <= CONFIG.siphon.latch) {
    t.latch = best.id;
    t.x = best.x + 0.5;
    t.y = best.y + 0.5;
    best.latch = t.id;
    ev.push({ type: 'warn', x: t.x, y: t.y, text: 'A siphon has latched on.' });
    return;
  }
  moveTowards(t, best.x + 0.5, best.y + 0.5, CONFIG.siphon.speed);
}

function stepGuardian(world: World, t: Threat, ev: SimEvent[]) {
  const c = reactorCenter();
  const enraged = t.hp < t.maxHp * 0.5;
  if (t.flag === 0 && enraged) {
    t.flag = 1;
    spawnSiphon(world);
    ev.push({ type: 'warn', x: t.x, y: t.y, text: 'The guardian surges closer.' });
  }
  const radius = enraged ? CONFIG.guardian.radiusNear : CONFIG.guardian.radius;
  t.angle += CONFIG.guardian.spin * DT;
  t.x = c.x + Math.cos(t.angle) * radius;
  t.y = c.y + Math.sin(t.angle) * radius;
  t.cool -= DT;
  if (t.cool <= 0) {
    t.cool = enraged ? CONFIG.guardian.shotEnrage : CONFIG.guardian.shot;
    spawnBolt(world, t.x, t.y);
  }
  const mark = Math.floor(t.age / CONFIG.guardian.spawn);
  const prev = Math.floor((t.age - DT) / CONFIG.guardian.spawn);
  if (mark !== prev && t.age > DT) spawnDrifter(world, false);
}

function stepSpawns(world: World, ev: SimEvent[], rate: number) {
  if (world.phase === 'charge') {
    world.charge -= DT;
    if (world.charge <= 0) {
      world.phase = 'guardian';
      world.charge = 0;
      const g = spawnGuardian(world);
      ev.push({ type: 'beacon', x: g.x, y: g.y, text: 'The sector guardian has arrived.' });
    }
  }
  if (!world.flags.warned && world.time >= CONFIG.drifter.warnAt) {
    world.flags.warned = true;
    ev.push({ type: 'warn', x: coreX(), y: coreY(), text: 'A drifter is closing in.' });
  }
  if (!world.flags.intro && world.time >= CONFIG.drifter.introAt) {
    world.flags.intro = true;
    world.spawnAcc = 0;
    spawnDrifter(world, true);
    return;
  }
  if (!world.flags.intro || world.phase === 'guardian') return;
  world.spawnAcc += DT;
  let every = bandEvery(world.time) / Math.max(0.2, rate);
  if (world.phase === 'charge') every *= 0.72;
  if (world.spawnAcc < every) return;
  world.spawnAcc = 0;
  const rng = rngOf(world);
  const roll = rng.next();
  world.rng = rng.state();
  if (world.time >= CONFIG.spawns.siphonAt) {
    const p = world.time < 230 ? CONFIG.spawns.siphonChance[0] : world.time < 380 ? CONFIG.spawns.siphonChance[1] : CONFIG.spawns.siphonChance[2];
    if (roll < p) spawnSiphon(world);
    else spawnDrifter(world, false);
  } else spawnDrifter(world, false);
}

function stepStormClock(world: World, ev: SimEvent[]) {
  if (world.time < CONFIG.storm.first) return;
  if (world.storm.mode === 'telegraph') return;
  world.storm.clock += DT;
  if (world.storm.clock >= CONFIG.storm.every) {
    world.storm.clock = 0;
    world.storm.mode = 'telegraph';
    world.storm.timer = CONFIG.storm.telegraph;
    ev.push({ type: 'storm', x: coreX(), y: coreY(), text: 'Shard storm inbound.' });
  }
}

function stepStorm(world: World, ev: SimEvent[], dmg: number) {
  if (world.storm.mode === 'idle') {
    stepStormClock(world, ev);
    return;
  }
  world.storm.timer -= DT;
  if (world.storm.timer > 0) return;
  world.storm.mode = 'idle';
  world.storm.timer = 0;
  world.stats.storms++;
  const core = reactorCenter();
  if (!world.adj.stormReactor) hurt(world, CONFIG.storm.reactor * dmg, 'A shard storm broke the hull.', ev, core.x, core.y);
  for (const m of world.machines) {
    if (m.kind === 'capacitor') continue;
    if (!world.adj.stormMachine.has(m.id)) m.stunned = Math.max(m.stunned, CONFIG.storm.stun);
  }
  ev.push({ type: 'storm', x: core.x, y: core.y, text: 'Shard storm' });
}

export function runTicks(world: World, n: number): SimEvent[] {
  const ev: SimEvent[] = [];
  for (let i = 0; i < n && world.status === 'run'; i++) ev.push(...step(world));
  return ev;
}

export function objectiveReady(world: World): boolean {
  return world.status === 'run' && world.phase === 'play' && world.bought.includes('beacon');
}

export function techList() {
  return TECHS;
}

export function readout(world: World, m: Machine): { lines: string[]; patterns: string[] } {
  const lines: string[] = [];
  const patterns = world.adj.patterns.get(m.id) ?? [];
  if (m.stunned > 0) lines.push('Stalled by the storm for ' + m.stunned.toFixed(1) + 's');
  else if (m.latch && m.kind !== 'turret') lines.push('A siphon has shut this down');
  else if (!m.worked && m.kind !== 'solar' && m.kind !== 'capacitor') {
    if (m.kind === 'laser' && !laserTarget(world, m)) lines.push('No rock in range');
    else if (m.kind === 'lab' && world.resources.matter < 0.2) lines.push('Waiting for matter');
    else lines.push('Waiting for energy');
  } else lines.push('Running');
  if (m.kind === 'laser') {
    const rate = (m.level >= 2 ? CONFIG.laser.mineL2 : CONFIG.laser.mine) * (world.adj.laserMult.get(m.id) ?? 1);
    lines.push('Cuts about ' + rate.toFixed(1) + ' ore a second');
    lines.push('Range ' + laserRange(world, m).toFixed(1));
  } else if (m.kind === 'solar') {
    lines.push('Makes about ' + (world.adj.solarMult.get(m.id) ?? 0).toFixed(1) + ' energy a second');
    lines.push(openSides(world, m.x, m.y) + ' open sides');
  } else if (m.kind === 'refinery') {
    lines.push('Draws ' + (CONFIG.refinery.draw * (world.adj.drawMult.get(m.id) ?? 1)).toFixed(2) + ' energy');
  } else if (m.kind === 'capacitor') {
    lines.push('Steadies machines beside it');
  } else if (m.kind === 'lab') {
    const lab = world.adj.lab.get(m.id);
    lines.push('Makes about ' + (lab?.r ?? 0).toFixed(2) + ' research a second');
  } else if (m.kind === 'turret') {
    const spec = world.adj.turret.get(m.id);
    if (spec) {
      lines.push('Damage ' + spec.damage.toFixed(1) + ' every ' + spec.cd.toFixed(2) + 's');
      lines.push('Range ' + spec.range.toFixed(1));
    }
  }
  if (m.level < 2) lines.push('Improve for ' + upgradeCost(m.kind) + ' matter');
  else lines.push('Improved');
  return { lines, patterns };
}
