import { derive } from './sim';
import type { Asteroid, Machine, MachineKind, Threat, ThreatKind, World } from './types';

const KINDS = new Set<MachineKind>(['laser', 'refinery', 'solar', 'capacitor', 'lab', 'turret']);
const THREATS = new Set<ThreatKind>(['drifter', 'siphon', 'guardian', 'bolt']);
const DIFF = new Set(['relaxed', 'standard', 'expert']);
const REACTORS = new Set(['foundry', 'solar', 'bulwark']);

export interface SaveFile {
  v: 1;
  world: Record<string, unknown>;
}

function num(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function copyRoll(raw: unknown): World['roll'] | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const arr = (key: string) => {
    const a = r[key];
    if (!Array.isArray(a) || a.length !== 20 || a.some((n) => typeof n !== 'number' || !Number.isFinite(n))) return null;
    return a.slice() as number[];
  };
  const mIn = arr('mIn');
  const mOut = arr('mOut');
  const eIn = arr('eIn');
  const eOut = arr('eOut');
  const rIn = arr('rIn');
  const rOut = arr('rOut');
  if (!mIn || !mOut || !eIn || !eOut || !rIn || !rOut) return null;
  return { i: num(r.i) % 20, n: Math.min(20, num(r.n)), mIn, mOut, eIn, eOut, rIn, rOut };
}

/** Full expedition state, derived fields excluded. Returns null if the payload is damaged. */
export function exportState(world: World): SaveFile {
  const { powered: _p, adj: _a, rates: _r, ...rest } = world;
  void _p; void _a; void _r;
  return { v: 1, world: structuredClone(rest) as Record<string, unknown> };
}

export function importState(data: unknown): World | null {
  if (!data || typeof data !== 'object') return null;
  const file = data as Partial<SaveFile>;
  if (file.v !== 1 || !file.world || typeof file.world !== 'object') return null;
  const raw = file.world;
  if (raw.v !== 1) return null;
  if (!DIFF.has(String(raw.difficulty)) || !REACTORS.has(String(raw.reactor))) return null;
  if (!Array.isArray(raw.machines) || !Array.isArray(raw.asteroids) || !Array.isArray(raw.threats)) return null;
  if (!Array.isArray(raw.bought) || !Array.isArray(raw.discoveries)) return null;
  const roll = copyRoll(raw.roll);
  if (!roll) return null;

  const machines: Machine[] = [];
  const seen = new Set<string>();
  for (const item of raw.machines) {
    if (!item || typeof item !== 'object') return null;
    const m = item as Machine;
    if (!KINDS.has(m.kind)) return null;
    if (!Number.isInteger(m.x) || !Number.isInteger(m.y)) return null;
    const key = m.x + ',' + m.y;
    if (seen.has(key)) return null;
    seen.add(key);
    machines.push({
      id: num(m.id), kind: m.kind, x: m.x, y: m.y, level: m.level >= 2 ? 2 : 1,
      stunned: Math.max(0, num(m.stunned)), worked: !!m.worked, born: num(m.born),
      cool: Math.max(0, num(m.cool)), targetX: num(m.targetX, -1), targetY: num(m.targetY, -1),
      angle: num(m.angle), latch: num(m.latch),
    });
  }

  const asteroids: Asteroid[] = [];
  for (const item of raw.asteroids) {
    if (!item || typeof item !== 'object') return null;
    const a = item as Asteroid;
    if (a.kind !== 'rock' && a.kind !== 'rich' && a.kind !== 'ice') return null;
    asteroids.push({ x: num(a.x), y: num(a.y), kind: a.kind, ore: Math.max(0, num(a.ore)), max: Math.max(1, num(a.max, 1)) });
  }

  const threats: Threat[] = [];
  for (const item of raw.threats) {
    if (!item || typeof item !== 'object') return null;
    const t = item as Threat;
    if (!THREATS.has(t.kind)) return null;
    threats.push({
      id: num(t.id), kind: t.kind, x: num(t.x), y: num(t.y), hp: num(t.hp), maxHp: Math.max(1, num(t.maxHp, 1)),
      latch: num(t.latch), cool: num(t.cool), flag: num(t.flag), hit: num(t.hit), age: num(t.age), angle: num(t.angle),
    });
  }

  const res = (raw.resources ?? {}) as Record<string, unknown>;
  const flags = (raw.flags ?? {}) as Record<string, unknown>;
  const storm = (raw.storm ?? {}) as Record<string, unknown>;
  const stats = (raw.stats ?? {}) as Record<string, unknown>;
  const status = raw.status === 'won' || raw.status === 'lost' ? raw.status : 'run';
  const phase = raw.phase === 'charge' || raw.phase === 'guardian' ? raw.phase : 'play';

  const world = {
    v: 1 as const,
    seed: num(raw.seed) >>> 0,
    difficulty: raw.difficulty as World['difficulty'],
    reactor: raw.reactor as World['reactor'],
    tick: num(raw.tick),
    time: num(raw.time),
    status,
    phase,
    endCause: typeof raw.endCause === 'string' ? raw.endCause : '',
    resources: { matter: num(res.matter), energy: num(res.energy), research: num(res.research) },
    caps: { matter: 0, energy: 0, research: 0 },
    hull: num(raw.hull),
    hullMax: Math.max(1, num(raw.hullMax, 1)),
    asteroids,
    machines,
    threats,
    nextMachine: Math.max(1, num(raw.nextMachine, 1)),
    nextThreat: Math.max(1, num(raw.nextThreat, 1)),
    bought: raw.bought.filter((id) => typeof id === 'string'),
    discoveries: raw.discoveries.filter((id) => typeof id === 'string'),
    storm: {
      mode: storm.mode === 'telegraph' ? 'telegraph' as const : 'idle' as const,
      timer: num(storm.timer),
      clock: num(storm.clock),
    },
    spawnAcc: num(raw.spawnAcc),
    charge: num(raw.charge),
    weldCd: num(raw.weldCd),
    rng: num(raw.rng) >>> 0,
    flags: { warned: !!flags.warned, intro: !!flags.intro },
    roll,
    stats: {
      matterMined: num(stats.matterMined),
      energyMade: num(stats.energyMade),
      researchMade: num(stats.researchMade),
      threatsDestroyed: num(stats.threatsDestroyed),
      storms: num(stats.storms),
      built: num(stats.built),
      removed: num(stats.removed),
      welded: num(stats.welded),
      damageTaken: num(stats.damageTaken),
      techs: num(stats.techs),
      lastHit: typeof stats.lastHit === 'string' ? stats.lastHit : '',
    },
    showcase: !!raw.showcase,
    powered: new Set<number>(),
    adj: {
      laserMult: new Map(), solarMult: new Map(), drawMult: new Map(), lab: new Map(), turret: new Map(),
      refund: 0, stormMachine: new Set<number>(), stormReactor: false, patterns: new Map(), active: new Set<string>(),
    },
    rates: { mIn: 0, mOut: 0, eIn: 0, eOut: 0, rIn: 0, rOut: 0 },
  } satisfies World;

  if (world.rng === 0) world.rng = 1;
  derive(world);
  return world;
}
