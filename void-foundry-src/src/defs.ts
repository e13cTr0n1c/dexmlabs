import { CONFIG } from './config';
import type { MachineKind } from './types';

export interface MachineDef {
  kind: MachineKind;
  name: string;
  hotkey: string;
  blurb: string;
}

/** Toolbar order. Locked machines stay off the rack until a sector or a milestone opens them. */
export const MACHINES: readonly MachineDef[] = [
  { kind: 'laser', name: 'Mining Laser', hotkey: '1', blurb: 'Cuts a nearby asteroid into matter. An idle laser draws no energy.' },
  { kind: 'refinery', name: 'Refinery', hotkey: '2', blurb: 'Beside a laser, raises the matter yielded from rock.' },
  { kind: 'solar', name: 'Solar Collector', hotkey: '3', blurb: 'Makes energy. Open ground around the panel raises the yield.' },
  { kind: 'capacitor', name: 'Energy Capacitor', hotkey: '4', blurb: 'Holds energy and steadies every machine beside it.' },
  { kind: 'lab', name: 'Research Laboratory', hotkey: '5', blurb: 'Spends matter and energy to make research.' },
  { kind: 'turret', name: 'Defensive Turret', hotkey: '6', blurb: 'Fires on drifters, siphons, bolts and the guardian.' },
  { kind: 'bay', name: 'Drone Bay', hotkey: '7', blurb: 'Sends drones out to cut rock and carry matter home.' },
  { kind: 'fab', name: 'Fabricator', hotkey: '8', blurb: 'Prints a little matter from energy. Beside a drone bay it grows the fleet.' },
  { kind: 'repair', name: 'Repair Station', hotkey: '9', blurb: 'Restores hull while it has power. Faster beside the reactor.' },
  { kind: 'amp', name: 'Signal Amplifier', hotkey: '0', blurb: 'Boosts machines beside it. Solar panels gain energy and lose open ground.' },
  { kind: 'convert', name: 'Matter Converter', hotkey: 'Q', blurb: 'Turns spare matter into energy, or energy back into matter.' },
  { kind: 'relay', name: 'Quantum Relay', hotkey: 'E', blurb: 'Beside a lab, shifts research into a deeper and hungrier speciality.' },
];

export const STARTER: readonly MachineKind[] = ['laser', 'refinery', 'solar', 'capacitor', 'lab', 'turret'];
export const SECTOR_TWO_RACK: readonly MachineKind[] = ['bay', 'fab', 'repair'];
export const SECTOR_THREE_RACK: readonly MachineKind[] = ['amp', 'convert', 'relay'];

export const MACHINE_BY_KIND = Object.fromEntries(MACHINES.map((m) => [m.kind, m])) as Record<MachineKind, MachineDef>;

export function shortName(kind: MachineKind): string {
  if (kind === 'laser') return 'Laser';
  if (kind === 'refinery') return 'Refinery';
  if (kind === 'solar') return 'Solar';
  if (kind === 'capacitor') return 'Capacitor';
  if (kind === 'lab') return 'Lab';
  if (kind === 'turret') return 'Turret';
  if (kind === 'bay') return 'Drones';
  if (kind === 'fab') return 'Fabricator';
  if (kind === 'repair') return 'Repair';
  if (kind === 'amp') return 'Amplifier';
  if (kind === 'convert') return 'Converter';
  return 'Relay';
}

export interface TechDef {
  id: string;
  name: string;
  cost: number;
  text: string;
  branch: 'automation' | 'drones' | 'energy' | 'defence' | 'research' | 'hybrid';
  requires: (bought: readonly string[]) => boolean;
  need: string;
}

const has = (bought: readonly string[], id: string) => bought.includes(id);

export const TECHS: readonly TechDef[] = [
  { id: 'ore', name: 'Ore calibration', cost: CONFIG.tech.ore.cost, text: 'Lasers cut 20 percent faster.', requires: () => true, need: '', branch: 'automation' },
  { id: 'panel', name: 'Panel tuning', cost: CONFIG.tech.panel.cost, text: 'Solar collectors make 18 percent more energy.', requires: () => true, need: '', branch: 'energy' },
  { id: 'bore', name: 'Deep bore', cost: CONFIG.tech.bore.cost, text: 'Lasers reach further into the field.', requires: (b) => has(b, 'ore'), need: 'Needs ore calibration.', branch: 'automation' },
  { id: 'heat', name: 'Heat exchange', cost: CONFIG.tech.heat.cost, text: 'Refineries pull more matter from each laser.', requires: (b) => has(b, 'ore'), need: 'Needs ore calibration.', branch: 'automation' },
  { id: 'banks', name: 'Charge banks', cost: CONFIG.tech.banks.cost, text: 'Capacitors hold much more energy.', requires: (b) => has(b, 'panel'), need: 'Needs panel tuning.', branch: 'energy' },
  { id: 'methods', name: 'Lab methods', cost: CONFIG.tech.methods.cost, text: 'Laboratories make research faster.', requires: () => true, need: '', branch: 'research' },
  { id: 'kinetic', name: 'Kinetic loads', cost: CONFIG.tech.kinetic.cost, text: 'Turrets hit harder.', requires: () => true, need: '', branch: 'defence' },
  { id: 'plating', name: 'Reactor plating', cost: CONFIG.tech.plating.cost, text: 'Raises hull and repairs a large share of it.', requires: (b) => b.length >= 1, need: 'Research any other technology first.', branch: 'defence' },
  { id: 'frames', name: 'Drone frames', cost: CONFIG.tech.frames.cost, text: 'Drones carry more matter home.', requires: () => true, need: '', branch: 'drones' },
  { id: 'swarm', name: 'Swarm logic', cost: CONFIG.tech.swarm.cost, text: 'Drones fly faster.', requires: (b) => has(b, 'frames'), need: 'Needs drone frames.', branch: 'drones' },
  { id: 'print', name: 'Print patterns', cost: CONFIG.tech.print.cost, text: 'Fabricators print matter faster.', requires: () => true, need: '', branch: 'automation' },
  { id: 'coils', name: 'Amplifier coils', cost: CONFIG.tech.coils.cost, text: 'Signal amplifiers boost neighbours further.', requires: (b) => has(b, 'panel'), need: 'Needs panel tuning.', branch: 'energy' },
  { id: 'doctrine', name: 'Repair doctrine', cost: CONFIG.tech.doctrine.cost, text: 'Repair stations restore hull faster.', requires: (b) => has(b, 'kinetic'), need: 'Needs kinetic loads.', branch: 'defence' },
  { id: 'quantum', name: 'Quantum theory', cost: CONFIG.tech.quantum.cost, text: 'Labs and relays make research faster.', requires: (b) => has(b, 'methods'), need: 'Needs lab methods.', branch: 'research' },
  { id: 'beacon', name: 'Sector beacon', cost: CONFIG.tech.beacon.cost, text: 'Lets you call the guardian in the last sector.', requires: (b) => b.filter((id) => id !== 'beacon').length >= 5 && (has(b, 'kinetic') || has(b, 'plating')), need: 'Research five technologies, including kinetic loads or reactor plating.', branch: 'hybrid' },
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
  { id: 'fleet', name: 'Fleet yard', text: 'A fabricator beside a drone bay prints a slower trickle and launches an extra drone.' },
  { id: 'signal', name: 'Solar bus', text: 'A signal amplifier beside a solar collector raises its energy. The panel loses open ground to make room.' },
  { id: 'yard', name: 'Core yard', text: 'A repair station beside the reactor restores hull faster.' },
  { id: 'quantum', name: 'Quantum lab', text: 'A relay beside a lab specialises research. Output rises and the lab draws more energy.' },
  { id: 'crucible', name: 'Crucible', text: 'A converter beside a refinery trades matter and energy at a better rate.' },
];

export const REWARDS: Record<string, { name: string; text: string }> = {
  patch: { name: 'Hull patch', text: 'Restore hull and take a little matter.' },
  stores: { name: 'Extra stores', text: 'Raise the energy store for the rest of the expedition.' },
  grant: { name: 'Research grant', text: 'Take a lump of research.' },
  drills: { name: 'Sharper drills', text: 'Lasers and drones cut faster for the rest of the expedition.' },
  plates: { name: 'Plate stock', text: 'Raise maximum hull.' },
  swarm: { name: 'Spare drone', text: 'Every drone bay can field one more drone.' },
};

export const ACHIEVEMENTS: readonly { id: string; name: string; text: string }[] = [
  { id: 'cut', name: 'First cut', text: 'Place a mining laser.' },
  { id: 'pattern', name: 'Pattern', text: 'Discover a machine pattern.' },
  { id: 'gate', name: 'Gate open', text: 'Leave the first sector.' },
  { id: 'rift', name: 'Into the rift', text: 'Reach the last sector.' },
  { id: 'win', name: 'Field held', text: 'Break the sector guardian.' },
  { id: 'lesson', name: 'Field lesson', text: 'Lose an expedition and see why.' },
  { id: 'fleet', name: 'Small fleet', text: 'Have two drones in the air.' },
  { id: 'scholar', name: 'Five studies', text: 'Research five technologies in one expedition.' },
];

export const SCENARIOS: Record<string, { name: string; line: string }> = {
  drift: { name: 'Drift', line: 'Three sectors. A quiet opening, then a rift, then the guardian.' },
  rift: { name: 'Rift belt', line: 'Richer rock and dimmer panels from the first sector.' },
  storm: { name: 'Storm lane', line: 'Shard storms arrive sooner. The hull starts thicker.' },
};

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
