import type { DifficultyId, ReactorId } from './config';

export type MachineKind = 'laser' | 'refinery' | 'solar' | 'capacitor' | 'lab' | 'turret';
export type AsteroidKind = 'rock' | 'rich' | 'ice';
export type ThreatKind = 'drifter' | 'siphon' | 'guardian' | 'bolt';
export type Phase = 'play' | 'charge' | 'guardian';
export type Status = 'run' | 'won' | 'lost';

export interface Asteroid {
  x: number;
  y: number;
  kind: AsteroidKind;
  ore: number;
  max: number;
}

export interface Machine {
  id: number;
  kind: MachineKind;
  x: number;
  y: number;
  level: number;
  stunned: number;
  worked: boolean;
  born: number;
  cool: number;
  targetX: number;
  targetY: number;
  angle: number;
  latch: number;
}

export interface Threat {
  id: number;
  kind: ThreatKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  latch: number;
  cool: number;
  flag: number;
  hit: number;
  age: number;
  angle: number;
}

export interface Stats {
  matterMined: number;
  energyMade: number;
  researchMade: number;
  threatsDestroyed: number;
  storms: number;
  built: number;
  removed: number;
  welded: number;
  damageTaken: number;
  techs: number;
  lastHit: string;
}

export interface Roll {
  i: number;
  n: number;
  mIn: number[];
  mOut: number[];
  eIn: number[];
  eOut: number[];
  rIn: number[];
  rOut: number[];
}

export interface Rates {
  mIn: number;
  mOut: number;
  eIn: number;
  eOut: number;
  rIn: number;
  rOut: number;
}

/** Derived each step. Not saved. */
export interface Adj {
  laserMult: Map<number, number>;
  solarMult: Map<number, number>;
  drawMult: Map<number, number>;
  lab: Map<number, { r: number; e: number; m: number }>;
  turret: Map<number, { damage: number; cd: number; range: number; shot: number }>;
  refund: number;
  stormMachine: Set<number>;
  stormReactor: boolean;
  patterns: Map<number, string[]>;
  active: Set<string>;
}

export interface World {
  v: 1;
  seed: number;
  difficulty: DifficultyId;
  reactor: ReactorId;
  tick: number;
  time: number;
  status: Status;
  phase: Phase;
  endCause: string;
  resources: { matter: number; energy: number; research: number };
  caps: { matter: number; energy: number; research: number };
  hull: number;
  hullMax: number;
  asteroids: Asteroid[];
  machines: Machine[];
  threats: Threat[];
  nextMachine: number;
  nextThreat: number;
  bought: string[];
  discoveries: string[];
  storm: { mode: 'idle' | 'telegraph'; timer: number; clock: number };
  spawnAcc: number;
  charge: number;
  weldCd: number;
  rng: number;
  flags: { warned: boolean; intro: boolean };
  roll: Roll;
  stats: Stats;
  showcase: boolean;
  powered: Set<number>;
  adj: Adj;
  rates: Rates;
}

export interface SimEvent {
  type: 'mine' | 'shot' | 'hit' | 'storm' | 'warn' | 'discover' | 'place' | 'research' | 'upgrade' | 'win' | 'lose' | 'beacon' | 'depleted';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  text?: string;
}

export interface NewRun {
  seed: number;
  difficulty: DifficultyId;
  reactor: ReactorId;
  showcase?: boolean;
}
