import type { DifficultyId, ReactorId } from './config';

export type MachineKind = 'laser' | 'refinery' | 'solar' | 'capacitor' | 'lab' | 'turret' | 'bay' | 'fab' | 'amp' | 'repair' | 'convert' | 'relay';
export type AsteroidKind = 'rock' | 'rich' | 'ice';
export type ThreatKind = 'drifter' | 'siphon' | 'guardian' | 'bolt' | 'splitter' | 'wisp' | 'burster';
export type Phase = 'play' | 'charge' | 'guardian';
export type Status = 'run' | 'won' | 'lost';
export type ScenarioId = 'drift' | 'rift' | 'storm';
export type CosmeticId = 'amber' | 'cyan' | 'violet';

export interface Asteroid {
  x: number;
  y: number;
  kind: AsteroidKind;
  ore: number;
  max: number;
  ox?: number;
  oy?: number;
  vx?: number;
  vy?: number;
  split?: boolean;
}

export interface Drone {
  id: number;
  bay: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  carry: number;
  state: 'seek' | 'back';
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
  /** 0 sends matter to energy. 1 sends energy to matter. */
  mode?: number;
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
  v: 2;
  seed: number;
  difficulty: DifficultyId;
  reactor: ReactorId;
  scenario: ScenarioId;
  cosmetic: CosmeticId;
  sector: 1 | 2 | 3;
  sectorTime: number;
  sectorMined: number;
  sectorResearch: number;
  offers: string[] | null;
  unlocked: MachineKind[];
  drones: Drone[];
  nextDrone: number;
  bonusMine: number;
  bonusEnergyCap: number;
  bonusDrones: number;
  brownout: number;
  surge: number;
  eventAcc: number;
  event: { id: string; timer: number } | null;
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
  type: 'mine' | 'shot' | 'hit' | 'storm' | 'warn' | 'discover' | 'place' | 'research' | 'upgrade' | 'win' | 'lose' | 'beacon' | 'depleted' | 'sector' | 'reward';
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
  scenario?: ScenarioId;
  cosmetic?: CosmeticId;
  unlocked?: MachineKind[];
}
