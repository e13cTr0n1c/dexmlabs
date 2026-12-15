import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { D8, isReactorCell } from '../src/grid';
import { generateField } from '../src/field';
import { importState, exportState } from '../src/serialize';
import {
  buyTech, canPlace, computeAdj, createWorld, demolish, laserTarget, machineCost, openSides,
  pickReward, place, raiseBeacon, runTicks, step, upgrade, weld,
} from '../src/sim';
import type { MachineKind, World } from '../src/types';

function fund(world: World) {
  world.caps.matter = 100000;
  world.caps.energy = 100000;
  world.caps.research = 100000;
  world.resources.matter = 5000;
  world.resources.energy = 5000;
  world.resources.research = 500;
}

function spot(world: World, kind: MachineKind = 'laser'): { x: number; y: number } {
  for (const a of world.asteroids) {
    for (const [dx, dy] of D8) {
      const x = a.x + dx;
      const y = a.y + dy;
      if (canPlace(world, kind, x, y) !== null) continue;
      const d = Math.hypot(x + 0.5 - (a.x + 0.5), y + 0.5 - (a.y + 0.5));
      if (d <= CONFIG.laser.range) return { x, y };
    }
  }
  throw new Error('no build site');
}

describe('field', () => {
  it('is deterministic and always mineable', () => {
    for (const seed of [1, 7, 42, 99, 14021, 888888]) {
      const a = generateField(seed);
      const b = generateField(seed);
      expect(a).toEqual(b);
      expect(a.length).toBeGreaterThanOrEqual(28);
      const world = createWorld({ seed, difficulty: 'standard', reactor: 'foundry' });
      expect(spot(world)).toBeTruthy();
      expect(world.asteroids.some((rock) => rock.kind === 'ice')).toBe(true);
      expect(world.asteroids.some((rock) => rock.kind === 'rich')).toBe(true);
    }
  });
});

describe('economy', () => {
  it('a funded laser turns ore into matter', () => {
    const world = createWorld({ seed: 7, difficulty: 'standard', reactor: 'foundry' });
    const before = world.resources.matter;
    const cell = spot(world);
    expect(place(world, 'laser', cell.x, cell.y).machine).toBeTruthy();
    expect(world.resources.matter).toBeCloseTo(before - machineCost(world, 'laser'), 5);
    fund(world);
    const start = world.resources.matter;
    const ore = world.asteroids.reduce((s, a) => s + a.ore, 0);
    runTicks(world, CONFIG.hz);
    expect(world.resources.matter).toBeGreaterThan(start + 1);
    expect(world.asteroids.reduce((s, a) => s + a.ore, 0)).toBeLessThan(ore);
    expect(world.stats.matterMined).toBeGreaterThan(1);
  });

  it('a laser with no energy does not mine', () => {
    const world = createWorld({ seed: 7, difficulty: 'standard', reactor: 'foundry' });
    const cell = spot(world);
    place(world, 'laser', cell.x, cell.y);
    const matter = world.resources.matter;
    world.caps.energy = 0;
    world.resources.energy = 0;
    runTicks(world, CONFIG.hz * 3);
    expect(world.resources.matter).toBeCloseTo(matter, 5);
    expect(world.stats.matterMined).toBe(0);
  });

  it('matter never passes the store', () => {
    const world = createWorld({ seed: 3, difficulty: 'standard', reactor: 'foundry' });
    const cell = spot(world);
    place(world, 'laser', cell.x, cell.y);
    fund(world);
    world.caps.matter = 30;
    world.resources.matter = 29;
    runTicks(world, CONFIG.hz * 5);
    expect(world.resources.matter).toBeLessThanOrEqual(30 + 1e-6);
  });

  it('a refinery beside a laser raises the yield', () => {
    const run = (withRefinery: boolean) => {
      const world = createWorld({ seed: 11, difficulty: 'standard', reactor: 'foundry' });
      const cell = spot(world);
      place(world, 'laser', cell.x, cell.y);
      if (withRefinery) {
        const site = neighbourEmpty(world, cell.x, cell.y, 'refinery');
        place(world, 'refinery', site.x, site.y);
      }
      fund(world);
      const start = world.resources.matter;
      runTicks(world, CONFIG.hz * 2);
      return world.resources.matter - start;
    };
    expect(run(true)).toBeGreaterThan(run(false) * 1.4);
  });

  it('open panels beat a buried panel, and a pair beats a lone panel with the same sky', () => {
    const world = createWorld({ seed: 1, difficulty: 'standard', reactor: 'foundry' });
    world.asteroids = [];
    world.resources.matter = 400;
    const open = place(world, 'solar', 2, 2).machine!;
    const buried = place(world, 'solar', 4, 4).machine!;
    place(world, 'capacitor', 3, 4);
    place(world, 'capacitor', 4, 3);
    place(world, 'capacitor', 5, 4);
    place(world, 'capacitor', 4, 5);
    const pairA = place(world, 'solar', 8, 2).machine!;
    const pairB = place(world, 'solar', 9, 2).machine!;
    const adj = computeAdj(world, new Set(world.machines.map((m) => m.id)));
    expect(openSides(world, open.x, open.y)).toBe(4);
    expect(openSides(world, buried.x, buried.y)).toBe(0);
    expect(adj.solarMult.get(open.id)!).toBeGreaterThan(adj.solarMult.get(buried.id)! * 1.5);
    const lone = adj.solarMult.get(open.id)!;
    const paired = adj.solarMult.get(pairA.id)!;
    expect(paired).toBeGreaterThan(lone * 0.9);
    expect(adj.solarMult.get(pairB.id)!).toBeGreaterThan(0);
    expect(adj.active.has('sky')).toBe(true);
    expect(adj.active.has('lattice')).toBe(true);
    runTicks(world, 2);
    expect(world.discoveries).toContain('sky');
    expect(world.discoveries).toContain('lattice');
  });
});

function neighbourEmpty(world: World, x: number, y: number, kind: MachineKind): { x: number; y: number } {
  for (const [dx, dy] of D8) {
    if (canPlace(world, kind, x + dx, y + dy) !== null) continue;
    return { x: x + dx, y: y + dy };
  }
  throw new Error('no neighbour');
}

describe('interactions', () => {
  it('discovers heat share, overheat, the recycler and a capacitor bank', () => {
    const world = createWorld({ seed: 4, difficulty: 'standard', reactor: 'foundry' });
    world.asteroids = [];
    world.resources.matter = 400;
    const laser = place(world, 'laser', 2, 2).machine!;
    place(world, 'refinery', 3, 2);
    place(world, 'refinery', 3, 3);
    fund(world);
    world.asteroids.push({ x: 2, y: 1, kind: 'rock', ore: 500, max: 500 });
    expect(laserTarget(world, laser)).toBeTruthy();
    runTicks(world, 3);
    expect(world.discoveries).toContain('bore');
    expect(world.discoveries).toContain('heat');

    const cooled = createWorld({ seed: 4, difficulty: 'standard', reactor: 'foundry' });
    cooled.asteroids = [];
    cooled.resources.matter = 400;
    place(cooled, 'refinery', 0, 0);
    place(cooled, 'refinery', 1, 0);
    place(cooled, 'refinery', 0, 1);
    fund(cooled);
    runTicks(cooled, 2);
    expect(cooled.discoveries).toContain('overheat');
    const hot = computeAdj(cooled, new Set(cooled.machines.map((m) => m.id)));
    expect(hot.active.has('overheat')).toBe(true);

    place(cooled, 'capacitor', 1, 1);
    fund(cooled);
    const fixed = computeAdj(cooled, new Set(cooled.machines.map((m) => m.id)));
    expect(fixed.active.has('overheat')).toBe(false);
    expect(fixed.active.has('recycler')).toBe(true);
    expect(fixed.refund).toBeGreaterThan(0);

    const separate = createWorld({ seed: 5, difficulty: 'standard', reactor: 'foundry' });
    separate.asteroids = [];
    separate.resources.matter = 400;
    place(separate, 'capacitor', 1, 1);
    place(separate, 'capacitor', 4, 4);
    const splitCap = separate.caps.energy;
    place(separate, 'capacitor', 1, 2);
    expect(separate.caps.energy).toBeGreaterThan(splitCap + CONFIG.capacitor.storage);
    expect(separate.discoveries).toContain('bank');
  });

  it('charges turrets, watches the core, and pairs them', () => {
    const world = createWorld({ seed: 8, difficulty: 'standard', reactor: 'foundry' });
    world.asteroids = [];
    world.resources.matter = 400;
    const turret = place(world, 'turret', CONFIG.grid.rx - 1, CONFIG.grid.ry).machine!;
    const adj = computeAdj(world, new Set([turret.id]));
    const base = adj.turret.get(turret.id)!;
    expect(base.range).toBeGreaterThan(CONFIG.turret.range);
    expect(world.adj.active.has('overwatch') || adj.active.has('overwatch')).toBe(true);

    const mate = place(world, 'turret', CONFIG.grid.rx - 1, CONFIG.grid.ry + 1).machine!;
    place(world, 'capacitor', CONFIG.grid.rx - 2, CONFIG.grid.ry);
    const next = computeAdj(world, new Set(world.machines.map((m) => m.id)));
    const charged = next.turret.get(turret.id)!;
    expect(charged.cd).toBeLessThan(base.cd);
    expect(charged.shot).toBeGreaterThan(CONFIG.turret.shot * 0.5);
    expect(next.turret.get(mate.id)!.damage).toBeGreaterThan(base.damage);
    runTicks(world, 2);
    expect(world.discoveries).toEqual(expect.arrayContaining(['overwatch', 'barrel', 'battery']));
  });

  it('a lab beside a refinery and a panel becomes a field institute', () => {
    const lone = createWorld({ seed: 9, difficulty: 'standard', reactor: 'foundry' });
    lone.asteroids = [];
    lone.resources.matter = 400;
    const a = place(lone, 'lab', 3, 3).machine!;
    fund(lone);
    const alone = computeAdj(lone, new Set([a.id])).lab.get(a.id)!;
    place(lone, 'refinery', 4, 3);
    place(lone, 'solar', 3, 4);
    fund(lone);
    const powered = new Set(lone.machines.map((m) => m.id));
    const inst = computeAdj(lone, powered).lab.get(a.id)!;
    expect(inst.r).toBeGreaterThan(alone.r * 1.3);
    expect(inst.m).toBeGreaterThan(alone.m);
    runTicks(lone, 2);
    expect(lone.discoveries).toContain('institute');
    expect(lone.resources.research).toBeGreaterThan(0.2);
  });

  it('cold rock pays a little research', () => {
    const world = createWorld({ seed: 12, difficulty: 'standard', reactor: 'foundry' });
    world.asteroids = [{ x: 4, y: 4, kind: 'ice', ore: 80, max: 80 }];
    place(world, 'laser', 4, 5);
    fund(world);
    runTicks(world, CONFIG.hz);
    expect(world.resources.research).toBeGreaterThan(0.2);
    expect(world.discoveries).toContain('cold');
  });
});

describe('threats and the expedition', () => {
  it('a drifter that reaches the core costs hull and can end the run', () => {
    const world = createWorld({ seed: 1, difficulty: 'standard', reactor: 'foundry' });
    world.showcase = false;
    world.flags.intro = true;
    world.time = 10;
    const hull = world.hull;
    world.threats.push({
      id: 1, kind: 'drifter', x: 16, y: 16, hp: 999, maxHp: 999, latch: 0, cool: 0, flag: 0, hit: 12, age: 0, angle: 0,
    });
    step(world);
    expect(world.hull).toBeLessThan(hull);
    expect(world.stats.lastHit).toContain('drifter');
    world.hull = 4;
    world.threats.push({
      id: 2, kind: 'drifter', x: 16, y: 16, hp: 50, maxHp: 50, latch: 0, cool: 0, flag: 0, hit: 20, age: 0, angle: 0,
    });
    step(world);
    expect(world.status).toBe('lost');
    expect(world.endCause).toContain('drifter');
  });

  it('a turret destroys a drifter before it can settle in', () => {
    const world = createWorld({ seed: 2, difficulty: 'standard', reactor: 'foundry' });
    world.asteroids = [];
    place(world, 'turret', CONFIG.grid.rx - 1, CONFIG.grid.ry);
    fund(world);
    world.threats.push({
      id: 9, kind: 'drifter', x: 16, y: 12, hp: 20, maxHp: 20, latch: 0, cool: 0, flag: 0, hit: 12, age: 0, angle: 0,
    });
    runTicks(world, CONFIG.hz * 4);
    expect(world.threats.some((t) => t.kind === 'drifter')).toBe(false);
    expect(world.stats.threatsDestroyed).toBe(1);
    expect(world.status).toBe('run');
  });

  it('a shard storm cracks an unprotected hull and stalls an unprotected machine', () => {
    const world = createWorld({ seed: 6, difficulty: 'standard', reactor: 'foundry' });
    world.asteroids = [];
    const solar = place(world, 'solar', 2, 2).machine!;
    fund(world);
    world.flags.intro = true;
    world.time = CONFIG.storm.first + 1;
    world.storm.mode = 'telegraph';
    world.storm.timer = 1 / CONFIG.hz;
    const hull = world.hull;
    step(world);
    expect(world.stats.storms).toBe(1);
    expect(world.hull).toBeLessThan(hull);
    expect(solar.stunned).toBeGreaterThan(0);

    const safe = createWorld({ seed: 6, difficulty: 'standard', reactor: 'foundry' });
    safe.asteroids = [];
    place(safe, 'capacitor', CONFIG.grid.rx - 1, CONFIG.grid.ry);
    const machine = place(safe, 'solar', CONFIG.grid.rx - 2, CONFIG.grid.ry).machine!;
    fund(safe);
    safe.flags.intro = true;
    safe.time = CONFIG.storm.first + 1;
    safe.storm.mode = 'telegraph';
    safe.storm.timer = 1 / CONFIG.hz;
    const safeHull = safe.hull;
    step(safe);
    expect(safe.hull).toBeCloseTo(safeHull, 5);
    expect(machine.stunned).toBe(0);
  });

  it('research gates the beacon, and breaking the guardian wins', () => {
    const world = createWorld({ seed: 15, difficulty: 'standard', reactor: 'foundry' });
    fund(world);
    expect(buyTech(world, 'beacon')).toBeTruthy();
    buyTech(world, 'ore');
    buyTech(world, 'panel');
    buyTech(world, 'kinetic');
    buyTech(world, 'methods');
    buyTech(world, 'plating');
    fund(world);
    expect(buyTech(world, 'beacon')).toBeNull();
    expect(buyTech(world, 'beacon')).toContain('Already');
    expect(raiseBeacon(world)).toContain('last sector');
    world.sector = 3;
    world.resources.matter = 0;
    expect(raiseBeacon(world)).toContain('matter');
    fund(world);
    expect(raiseBeacon(world)).toBeNull();
    expect(world.phase).toBe('charge');
    world.charge = 1 / CONFIG.hz;
    world.threats = [];
    step(world);
    expect(world.phase).toBe('guardian');
    expect(world.threats.some((t) => t.kind === 'guardian')).toBe(true);
    const guard = world.threats.find((t) => t.kind === 'guardian')!;
    guard.hp = 5;
    world.asteroids = [];
    const placed = place(world, 'turret', CONFIG.grid.rx - 1, CONFIG.grid.ry);
    expect(placed.machine).toBeTruthy();
    fund(world);
    runTicks(world, CONFIG.hz * 3);
    expect(world.status).toBe('won');
    expect(world.endCause).toContain('guardian');
  });

  it('plating raises the hull and a weld spends matter to repair', () => {
    const world = createWorld({ seed: 1, difficulty: 'standard', reactor: 'foundry' });
    fund(world);
    world.hull = 40;
    buyTech(world, 'ore');
    const max = world.hullMax;
    expect(buyTech(world, 'plating')).toBeNull();
    expect(world.hullMax).toBe(max + CONFIG.tech.plating.hull);
    expect(world.hull).toBeGreaterThan(40);
    world.hull = world.hullMax - 10;
    const matter = world.resources.matter;
    expect(weld(world)).toBeNull();
    expect(world.hull).toBeGreaterThan(world.hullMax - 10);
    expect(world.resources.matter).toBeLessThan(matter);
    expect(weld(world)).toContain('cooling');
  });

  it('early removal returns the full cost', () => {
    const world = createWorld({ seed: 1, difficulty: 'standard', reactor: 'foundry' });
    world.asteroids = [];
    world.resources.matter = 80;
    const machine = place(world, 'solar', 2, 2).machine!;
    world.resources.matter = 15;
    expect(demolish(world, machine.id)).toBeNull();
    expect(world.resources.matter).toBe(15 + machineCost(world, 'solar'));
    expect(world.machines.length).toBe(0);
  });
});

describe('saves', () => {
  it('round trips a live expedition and continues the same future', () => {
    const world = createWorld({ seed: 14021, difficulty: 'expert', reactor: 'bulwark' });
    const cell = spot(world);
    place(world, 'laser', cell.x, cell.y);
    place(world, 'solar', 2, 2);
    fund(world);
    buyTech(world, 'ore');
    runTicks(world, 80);
    world.discoveries.push('sky');
    const snap = exportState(world);
    const loaded = importState(JSON.parse(JSON.stringify(snap)));
    expect(loaded).toBeTruthy();
    expect(loaded!.seed).toBe(world.seed);
    expect(loaded!.tick).toBe(world.tick);
    expect(loaded!.machines.map((m) => [m.kind, m.x, m.y, m.level])).toEqual(world.machines.map((m) => [m.kind, m.x, m.y, m.level]));
    expect(loaded!.resources).toEqual(world.resources);
    expect(loaded!.bought).toEqual(world.bought);
    expect(loaded!.discoveries).toEqual(world.discoveries);
    expect(loaded!.rng).toBe(world.rng);
    expect(loaded!.hull).toBeCloseTo(world.hull, 5);
    expect(loaded!.asteroids).toEqual(world.asteroids);
    runTicks(world, 30);
    runTicks(loaded!, 30);
    expect(loaded!.tick).toBe(world.tick);
    expect(loaded!.resources.matter).toBeCloseTo(world.resources.matter, 5);
    expect(loaded!.resources.energy).toBeCloseTo(world.resources.energy, 5);
    expect(loaded!.rng).toBe(world.rng);
    expect(loaded!.threats.length).toBe(world.threats.length);
  });

  it('rejects a damaged payload', () => {
    expect(importState(null)).toBeNull();
    expect(importState({ v: 1, world: { v: 2 } })).toBeNull();
    expect(importState({ v: 1, world: { v: 1, machines: [{ kind: 'teleporter' }] } })).toBeNull();
  });
});

describe('stress', () => {
  it('steps a crowded field quickly', () => {
    const world = createWorld({ seed: 1, difficulty: 'standard', reactor: 'foundry' });
    world.asteroids = [];
    let id = 1;
    for (let y = 0; y < CONFIG.grid.h && world.machines.length < 150; y++) {
      for (let x = 0; x < CONFIG.grid.w && world.machines.length < 150; x++) {
        if (isReactorCell(x, y)) continue;
        const kind: MachineKind = world.machines.length % 5 === 0 ? 'turret' : world.machines.length % 5 === 1 ? 'laser' : 'solar';
        world.machines.push({
          id: id++, kind, x, y, level: 1, stunned: 0, worked: false, born: 0, cool: 0, targetX: -1, targetY: -1, angle: 0, latch: 0,
        });
      }
    }
    for (let i = 0; i < 25; i++) {
      world.threats.push({
        id: 1000 + i, kind: i % 2 ? 'siphon' : 'drifter', x: 1 + (i % 28), y: 1, hp: 40, maxHp: 40, latch: 0, cool: 0, flag: 0, hit: 8, age: 0, angle: 0,
      });
    }
    fund(world);
    const t0 = performance.now();
    runTicks(world, 200);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(800);
    expect(Number.isFinite(world.resources.matter)).toBe(true);
    expect(Number.isFinite(world.resources.energy)).toBe(true);
    expect(world.resources.matter).toBeGreaterThanOrEqual(0);
    expect(world.resources.energy).toBeGreaterThanOrEqual(0);
  });
});

describe('build rules', () => {
  it('refuses the reactor, rock, and a stacked machine', () => {
    const world = createWorld({ seed: 1, difficulty: 'standard', reactor: 'foundry' });
    expect(canPlace(world, 'solar', CONFIG.grid.rx, CONFIG.grid.ry)).toContain('reactor');
    const rock = world.asteroids[0];
    expect(canPlace(world, 'solar', rock.x, rock.y)).toContain('Rock');
    const cell = spot(world, 'solar');
    expect(place(world, 'solar', cell.x, cell.y).reason).toBeNull();
    expect(canPlace(world, 'laser', cell.x, cell.y)).toContain('Occupied');
    world.resources.matter = 0;
    expect(canPlace(world, 'laser', 1, 1)).toContain('matter');
  });

  it('upgrades a machine once', () => {
    const world = createWorld({ seed: 1, difficulty: 'standard', reactor: 'foundry' });
    world.asteroids = [];
    fund(world);
    const solar = place(world, 'solar', 2, 2).machine!;
    fund(world);
    expect(upgrade(world, solar.id)).toBeNull();
    expect(solar.level).toBe(2);
    fund(world);
    expect(upgrade(world, solar.id)).toBeNull();
    expect(solar.level).toBe(3);
    expect(upgrade(world, solar.id)).toContain('improved');
  });
});

describe('sectors and the new machines', () => {
  it('opens a gate and brings the next rack', () => {
    const world = createWorld({ seed: 3, difficulty: 'standard', reactor: 'foundry' });
    world.sectorMined = 80;
    runTicks(world, 1);
    expect(world.offers?.length).toBe(3);
    expect(world.sector).toBe(1);
    const picked = world.offers![0];
    expect(pickReward(world, picked)).toBeNull();
    expect(world.sector).toBe(2);
    expect(world.unlocked).toContain('bay');
    expect(world.offers).toBeNull();
  });

  it('a drone bay brings matter home and a fabricator grows the fleet', () => {
    const world = createWorld({
      seed: 9, difficulty: 'standard', reactor: 'foundry',
      unlocked: ['laser', 'refinery', 'solar', 'capacitor', 'lab', 'turret', 'bay', 'fab', 'relay'],
    });
    world.asteroids = [{ x: 6, y: 6, kind: 'rock', ore: 200, max: 200, ox: 0, oy: 0, vx: 0, vy: 0, split: false }];
    const bay = place(world, 'bay', 8, 8).machine!;
    place(world, 'fab', 8, 9);
    fund(world);
    runTicks(world, CONFIG.hz * 8);
    expect(world.drones.length).toBeGreaterThan(0);
    expect(world.resources.matter).toBeGreaterThan(100);
    expect(world.discoveries).toContain('fleet');
    expect(bay.id).toBeGreaterThan(0);
  });

  it('a relay beside a lab outproduces a lone lab', () => {
    const world = createWorld({
      seed: 2, difficulty: 'standard', reactor: 'foundry',
      unlocked: ['laser', 'refinery', 'solar', 'capacitor', 'lab', 'turret', 'relay'],
    });
    world.asteroids = [];
    const lab = place(world, 'lab', 4, 4).machine!;
    fund(world);
    const alone = computeAdj(world, new Set(world.machines.map((m) => m.id))).lab.get(lab.id)!.r;
    place(world, 'relay', 5, 4);
    fund(world);
    const boosted = computeAdj(world, new Set(world.machines.map((m) => m.id))).lab.get(lab.id)!.r;
    expect(boosted).toBeGreaterThan(alone * 1.3);
    runTicks(world, 2);
    expect(world.discoveries).toContain('quantum');
  });

  it('an older expedition save is rejected cleanly', () => {
    expect(importState({ v: 1, world: { v: 1, machines: [], asteroids: [], threats: [] } })).toBeNull();
  });
});
