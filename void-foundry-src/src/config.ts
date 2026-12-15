/**
 * Every balance number for the slice lives here.
 * Machine behaviour reads this file. Do not scatter tuning values.
 * All twelve machines, sector gates and events are tuned here.
 */
export const CONFIG = {
  hz: 20,
  maxMachines: 180,
  grid: { w: 32, h: 32, rx: 15, ry: 15 },

  caps: { matter: 170, energy: 80, research: 120 },

  weld: { cost: 12, heal: 18, cd: 14 },

  refund: { early: 1, late: 0.6, earlyUntilMined: 48 },

  difficulty: {
    relaxed: { hp: 0.82, rate: 0.62, dmg: 0.68, guard: 0.78, matter: 16, energy: 12, hull: 28 },
    standard: { hp: 1, rate: 1, dmg: 1, guard: 1, matter: 0, energy: 0, hull: 0 },
    expert: { hp: 1.12, rate: 1.32, dmg: 1.18, guard: 1.2, matter: -6, energy: -4, hull: -12 },
  },

  reactors: {
    foundry: {
      matter: 42, energy: 24, hull: 124, trickle: 0.42,
      solar: 1, lab: 1, turret: 1, energyCap: 0, matterCap: 0,
    },
    solar: {
      matter: 32, energy: 40, hull: 96, trickle: 0.28,
      solar: 1.2, lab: 1.1, turret: 1, energyCap: 36, matterCap: 0,
    },
    bulwark: {
      matter: 38, energy: 18, hull: 172, trickle: 0.32,
      solar: 0.94, lab: 0.8, turret: 0.84, energyCap: 0, matterCap: 24,
    },
  },

  laser: {
    cost: 12, upgrade: 20,
    draw: 0.72, drawL2: 0.84,
    mine: 1.35, mineL2: 1.95,
    range: 2.75, rangeL2: 3.25,
  },
  refinery: {
    cost: 18, upgrade: 24,
    draw: 0.36,
    storage: 80,
    bonus: 0.58,
    bonusL2: 0.18,
    heatShare: 0.2,
    overheat: 0.16,
    refund: 0.22,
  },
  solar: {
    cost: 10, upgrade: 16,
    gen: 1.42, genL2: 1.88,
    /** Indexed by the number of open orthogonal sides, 0 through 4. */
    open: [-0.4, -0.2, -0.04, 0.14, 0.28],
    lattice: 0.1,
    latticeCap: 0.1,
  },
  capacitor: {
    cost: 14, upgrade: 22,
    storage: 48,
    storageL2: 28,
    bank: 22,
    stabilise: 0.12,
    stormCell: true,
  },
  lab: {
    cost: 20, upgrade: 26,
    draw: 0.58, matter: 0.11,
    research: 0.3, researchL2: 0.42,
    storage: 40,
    refineryResearch: 1.18,
    refineryMatter: 0.86,
    solarEnergy: 0.74,
    instituteResearch: 1.5,
    instituteMatter: 1.34,
    instituteEnergy: 0.76,
  },
  turret: {
    cost: 16, upgrade: 22,
    damage: 12, damageL2: 17,
    cooldown: 0.68,
    range: 9.4, rangeL2: 10.6,
    shot: 1.2,
    chargedCd: 0.7,
    chargedShot: 1.22,
    overwatchRange: 1.3,
    overwatchDamage: 1.12,
    battery: 1.16,
  },

  ice: { matter: 0.5, research: 0.14 },

  drone: { cost: 22, upgrade: 16, draw: 0.32, speed: 3.2, carry: 4.5, mine: 1.15 },
  fab: { cost: 20, upgrade: 16, draw: 0.72, matter: 0.42 },
  amp: { cost: 16, upgrade: 14, draw: 0.38, solar: 0.32, range: 0.5 },
  repair: { cost: 18, upgrade: 14, draw: 0.36, heal: 1.7 },
  convert: { cost: 16, upgrade: 14, draw: 0.12, rate: 0.85, ratio: 0.6, ratioRef: 0.82 },
  relay: { cost: 24, upgrade: 18, draw: 0.5, research: 1.48, energy: 1.35 },

  gate: { s1: 46, s2matter: 72, s2research: 8 },
  sectors: { s1rate: 0.72, s2rate: 1.05, s3rate: 1.22 },

  wisp: { hp: 16, speed: 2.15, damage: 4, drain: 16 },
  splitter: { hp: 36, speed: 0.86, damage: 8 },
  burster: { hp: 28, speed: 1.25, damage: 14, radius: 2.35, stun: 1.6 },
  events: { every: 78, warn: 5 },

  tech: {
    ore: { cost: 12, mine: 0.2 },
    panel: { cost: 12, solar: 0.18 },
    bore: { cost: 22, range: 0.7 },
    heat: { cost: 18, bonus: 0.14 },
    banks: { cost: 18, storage: 0.4 },
    methods: { cost: 20, research: 0.25 },
    kinetic: { cost: 20, damage: 0.25 },
    plating: { cost: 28, hull: 40 },
    beacon: { cost: 96 },
    frames: { cost: 16, carry: 0.35 },
    swarm: { cost: 22, speed: 0.2 },
    coils: { cost: 18, boost: 0.12 },
    doctrine: { cost: 18, heal: 0.3 },
    quantum: { cost: 24, research: 0.2 },
    print: { cost: 16, matter: 0.2 },
  },

  beacon: { matter: 46, energy: 30, charge: 18 },

  drifter: {
    hp: 30,
    hpRamp: 420,
    speed: 1.12,
    damage: 12,
    hit: 1.28,
    introAt: 42,
    introHp: 0.62,
    introDmg: 0.7,
    warnAt: 34,
  },
  siphon: {
    hp: 34,
    speed: 1.45,
    hull: 3.4,
    latch: 0.72,
  },
  bolt: { hp: 16, speed: 7.2, damage: 8 },
  guardian: {
    hp: 560,
    radius: 6.6,
    radiusNear: 5.2,
    spin: 0.35,
    shot: 2.7,
    shotEnrage: 1.85,
    spawn: 9,
  },
  storm: {
    first: 165,
    every: 82,
    telegraph: 6,
    reactor: 16,
    stun: 2.3,
  },
  spawns: {
    start: 40,
    bands: [
      { until: 120, every: 24 },
      { until: 210, every: 16 },
      { until: 340, every: 12 },
      { until: 520, every: 9.5 },
      { until: 1e9, every: 7.5 },
    ],
    siphonAt: 130,
    siphonChance: [0.28, 0.45, 0.55],
  },
} as const;

export type DifficultyId = keyof typeof CONFIG.difficulty;
export type ReactorId = keyof typeof CONFIG.reactors;
