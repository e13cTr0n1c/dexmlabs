import { CONFIG } from './config';
import type { MachineKind } from './types';

export interface MachineDef {
  kind: MachineKind;
  name: string;
  hotkey: string;
  blurb: string;
}

/**
 * Registry for the slice. Toolbar and sim iterate this list.
 * Pass 2 adds a module per remaining machine and a draw hook.
 * Do not list machines that are not playable.
 */
export const MACHINES: readonly MachineDef[] = [
  { kind: 'laser', name: 'Mining Laser', hotkey: '1', blurb: 'Cuts a nearby asteroid into matter. An idle laser draws no energy.' },
  { kind: 'refinery', name: 'Refinery', hotkey: '2', blurb: 'Beside a laser, raises the matter yielded from rock.' },
  { kind: 'solar', name: 'Solar Collector', hotkey: '3', blurb: 'Makes energy. Open ground around the panel raises the yield.' },
  { kind: 'capacitor', name: 'Energy Capacitor', hotkey: '4', blurb: 'Holds energy and steadies every machine beside it.' },
  { kind: 'lab', name: 'Research Laboratory', hotkey: '5', blurb: 'Spends matter and energy to make research.' },
  { kind: 'turret', name: 'Defensive Turret', hotkey: '6', blurb: 'Fires on drifters, siphons, bolts and the guardian.' },
];

export const MACHINE_BY_KIND: Record<MachineKind, MachineDef> = {
  laser: MACHINES[0],
  refinery: MACHINES[1],
  solar: MACHINES[2],
  capacitor: MACHINES[3],
  lab: MACHINES[4],
  turret: MACHINES[5],
};

export interface TechDef {
  id: string;
  name: string;
  cost: number;
  text: string;
  requires: (bought: readonly string[]) => boolean;
  need: string;
}

const has = (bought: readonly string[], id: string) => bought.includes(id);

export const TECHS: readonly TechDef[] = [
  { id: 'ore', name: 'Ore calibration', cost: CONFIG.tech.ore.cost, text: 'Lasers cut 20 percent faster.', requires: () => true, need: '' },
  { id: 'panel', name: 'Panel tuning', cost: CONFIG.tech.panel.cost, text: 'Solar collectors make 18 percent more energy.', requires: () => true, need: '' },
  { id: 'bore', name: 'Deep bore', cost: CONFIG.tech.bore.cost, text: 'Lasers reach further into the field.', requires: (b) => has(b, 'ore'), need: 'Needs ore calibration.' },
  { id: 'heat', name: 'Heat exchange', cost: CONFIG.tech.heat.cost, text: 'Refineries pull more matter from each laser.', requires: (b) => has(b, 'ore'), need: 'Needs ore calibration.' },
  { id: 'banks', name: 'Charge banks', cost: CONFIG.tech.banks.cost, text: 'Capacitors hold much more energy.', requires: (b) => has(b, 'panel'), need: 'Needs panel tuning.' },
  { id: 'methods', name: 'Lab methods', cost: CONFIG.tech.methods.cost, text: 'Laboratories make research faster.', requires: () => true, need: '' },
  { id: 'kinetic', name: 'Kinetic loads', cost: CONFIG.tech.kinetic.cost, text: 'Turrets hit harder.', requires: () => true, need: '' },
  { id: 'plating', name: 'Reactor plating', cost: CONFIG.tech.plating.cost, text: 'Raises hull and repairs a large share of it.', requires: (b) => b.length >= 1, need: 'Research any other technology first.' },
  { id: 'beacon', name: 'Sector beacon', cost: CONFIG.tech.beacon.cost, text: 'Lets you call the sector guardian and end the expedition.', requires: (b) => b.filter((id) => id !== 'beacon').length >= 4, need: 'Research any four other technologies first.' },
];

export interface ComboDef {
  id: string;
  name: string;
  text: string;
}

export const COMBOS: readonly ComboDef[] = [
  { id: 'bore', name: 'Bore link', text: 'A mining laser beside a powered refinery yields more matter. The rock is refined as it is cut.' },
  { id: 'heat', name: 'Heat share', text: 'Two refineries beside each other run hotter and pull more matter from nearby lasers.' },
  { id: 'overheat', name: 'Overheat', text: 'Three refineries in a cluster waste heat. The yield drops until a capacitor sits beside that cluster.' },
  { id: 'recycler', name: 'Heat recycler', text: 'A capacitor beside a refinery catches waste heat and returns a little energy. That refinery also stops overheating.' },
  { id: 'sky', name: 'Open sky', text: 'A solar collector with clear sides makes more energy. Machines or rock against the panel cut the yield.' },
  { id: 'lattice', name: 'Solar lattice', text: 'Solar collectors beside each other link their buses and make a little more energy. They still want open ground.' },
  { id: 'barrel', name: 'Charged barrel', text: 'A capacitor beside a turret feeds the barrels. The turret fires faster and spends more energy to do it.' },
  { id: 'overwatch', name: 'Overwatch', text: 'A turret beside the reactor watches further and hits harder.' },
  { id: 'institute', name: 'Field institute', text: 'A lab beside both a refinery and a solar collector turns industrial data and clean power into faster research. It spends more matter.' },
  { id: 'bank', name: 'Capacitor bank', text: 'Two capacitors beside each other hold more energy. Machines beside the bank are steadier in a shard storm.' },
  { id: 'battery', name: 'Battery fire', text: 'Two turrets beside each other coordinate and hit harder.' },
  { id: 'cold', name: 'Cold seam', text: 'Some asteroids are cold. They give less matter and a little research when a laser cuts them.' },
];

export const COMBO_BY_ID: Record<string, ComboDef> = Object.fromEntries(COMBOS.map((c) => [c.id, c]));

export const REACTOR_COPY: Record<string, { name: string; line: string }> = {
  foundry: { name: 'Foundry Core', line: 'Balanced hull, power and stores. A sound first field.' },
  solar: { name: 'Solar Heart', line: 'Stronger collectors and a larger energy store. Thinner hull.' },
  bulwark: { name: 'Bulwark', line: 'Thick hull and cheaper turrets. Research comes slower.' },
};

export const DIFFICULTY_COPY: Record<string, { name: string; line: string }> = {
  relaxed: { name: 'Relaxed', line: 'Fewer threats, softer hits, a little more to start with.' },
  standard: { name: 'Standard', line: 'The intended field.' },
  expert: { name: 'Expert', line: 'Threats come faster and hit harder.' },
};
