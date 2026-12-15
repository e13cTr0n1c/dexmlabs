import type { DifficultyId, ReactorId } from './config';
import { importState, exportState } from './serialize';
import type { MachineKind, World } from './types';

export const SAVE_KEY = 'voidfoundry:expedition';
export const SETTINGS_KEY = 'voidfoundry:settings';
export const META_KEY = 'voidfoundry:meta';

export const LEGACY_NOTICE = 'Your earlier expedition used an older field. It has been cleared.';

export interface Settings {
  music: number;
  sfx: number;
  vfx: 'full' | 'low' | 'off';
  motion: 'full' | 'reduced';
  difficulty: DifficultyId;
  reactor: ReactorId;
  seed: number;
  scenario: 'drift' | 'rift' | 'storm';
  cosmetic: 'amber' | 'cyan' | 'violet';
}

export function defaultSettings(): Settings {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    music: 0.55,
    sfx: 0.7,
    vfx: 'full',
    motion: reduce ? 'reduced' : 'full',
    difficulty: 'standard',
    reactor: 'foundry',
    seed: 1 + Math.floor(Math.random() * 999998),
    scenario: 'drift',
    cosmetic: 'amber',
  };
}

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private mode still plays */ }
}

export function loadSettings(): Settings {
  const base = defaultSettings();
  const raw = read(SETTINGS_KEY);
  if (!raw) return base;
  try {
    const data = JSON.parse(raw) as Partial<Settings>;
    return {
      music: clamp01(data.music, base.music),
      sfx: clamp01(data.sfx, base.sfx),
      vfx: data.vfx === 'low' || data.vfx === 'off' ? data.vfx : 'full',
      motion: data.motion === 'reduced' ? 'reduced' : data.motion === 'full' ? 'full' : base.motion,
      difficulty: data.difficulty === 'relaxed' || data.difficulty === 'expert' ? data.difficulty : 'standard',
      reactor: data.reactor === 'solar' || data.reactor === 'bulwark' ? data.reactor : 'foundry',
      seed: Number.isFinite(data.seed) ? Math.max(1, Math.floor(data.seed as number)) : base.seed,
      scenario: data.scenario === 'rift' || data.scenario === 'storm' ? data.scenario : 'drift',
      cosmetic: data.cosmetic === 'cyan' || data.cosmetic === 'violet' ? data.cosmetic : 'amber',
    };
  } catch {
    return base;
  }
}

function clamp01(n: unknown, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

export function saveSettings(settings: Settings) {
  write(SETTINGS_KEY, JSON.stringify(settings));
}

export function saveExpedition(world: World) {
  write(SAVE_KEY, JSON.stringify(exportState(world)));
}

export function loadExpedition(): { world: World | null; notice: string } {
  const raw = read(SAVE_KEY);
  if (!raw) return { world: null, notice: '' };
  try {
    const data = JSON.parse(raw) as { v?: number; world?: { v?: number } };
    if (data?.v === 1 || data?.world?.v === 1) {
      clearExpedition();
      return { world: null, notice: LEGACY_NOTICE };
    }
    return { world: importState(data), notice: '' };
  } catch {
    return { world: null, notice: '' };
  }
}

export function clearExpedition() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

export function hasExpedition(): boolean {
  return !!read(SAVE_KEY);
}

export interface Meta {
  v: 1;
  reactors: ReactorId[];
  machines: MachineKind[];
  scenarios: Array<'drift' | 'rift' | 'storm'>;
  cosmetics: Array<'amber' | 'cyan' | 'violet'>;
  achievements: string[];
  wins: number;
}

export function defaultMeta(): Meta {
  return { v: 1, reactors: ['foundry'], machines: [], scenarios: ['drift'], cosmetics: ['amber'], achievements: [], wins: 0 };
}

export function loadMeta(): Meta {
  const base = defaultMeta();
  const raw = read(META_KEY);
  if (!raw) return base;
  try {
    const data = JSON.parse(raw) as Partial<Meta>;
    return {
      v: 1,
      reactors: Array.isArray(data.reactors) && data.reactors.length ? data.reactors.filter((id) => id === 'foundry' || id === 'solar' || id === 'bulwark') : base.reactors,
      machines: Array.isArray(data.machines) ? data.machines : [],
      scenarios: Array.isArray(data.scenarios) ? data.scenarios.filter((id) => id === 'drift' || id === 'rift' || id === 'storm') : base.scenarios,
      cosmetics: Array.isArray(data.cosmetics) ? data.cosmetics.filter((id) => id === 'amber' || id === 'cyan' || id === 'violet') : base.cosmetics,
      achievements: Array.isArray(data.achievements) ? data.achievements.filter((id) => typeof id === 'string') : [],
      wins: typeof data.wins === 'number' ? data.wins : 0,
    };
  } catch {
    return base;
  }
}

export function saveMeta(meta: Meta) {
  write(META_KEY, JSON.stringify(meta));
}

export function grantAchievement(meta: Meta, id: string): boolean {
  if (meta.achievements.includes(id)) return false;
  meta.achievements.push(id);
  saveMeta(meta);
  return true;
}
